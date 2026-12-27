import { NextResponse } from "next/server";
import { UUID_RE, forbidden, invalidBody, jsonError, readJson } from "@/lib/api";
import { hasAdminPermission, type AdminSession } from "@/lib/auth/admin";
import { attachEntryAuditNames, inFolder, loadFolderIds, scopeEntries, sortEntries, type EntryKind } from "@/lib/entries";
import { NO_FOLDER, readFolder } from "@/lib/folder-name";
import { createDatabaseClient, recordAuditLog, type MongoRow } from "@/lib/mongodb";

type Context = { params: Promise<{ id: string }> };

/** The folder's entries that this person may see, newest first. */
async function folderEntries(folderId: string, folderIds: string[], session: AdminSession, kind: EntryKind) {
  if (!session.permissions.includes(`${kind}.view`)) return [];
  const query = scopeEntries(inFolder(createDatabaseClient().from(kind), folderId, folderIds), session, kind);
  const { data } = await sortEntries(query, kind);
  return attachEntryAuditNames(data ?? []);
}

const sumOf = (entries: MongoRow[]) => entries.reduce((sum, entry) => sum + (Number(entry.amount) || 0), 0);

export async function GET(_request: Request, context: Context) {
  const session = await hasAdminPermission("dashboard.view");
  if (!session) return forbidden();

  const { id } = await context.params;
  const isGeneral = id === NO_FOLDER;
  if (!isGeneral && !UUID_RE.test(id)) return jsonError("Invalid id.", 400);

  const folderIds = await loadFolderIds(id);
  if (!folderIds) return jsonError("Failed to load folder.", 500);
  const [folderRes, donations, expenses] = await Promise.all([
    isGeneral ? { data: null, error: null } : createDatabaseClient().from("folders").select("*").eq("id", id).maybeSingle(),
    folderEntries(id, folderIds, session, "donations"),
    folderEntries(id, folderIds, session, "expenses"),
  ]);
  if (folderRes.error) return jsonError("Failed to load folder.", 500);
  if (!isGeneral && !folderRes.data) return jsonError("Folder not found.", 404);

  const totalIncome = sumOf(donations);
  const totalExpense = sumOf(expenses);
  return NextResponse.json({
    folder: folderRes.data,
    donations,
    expenses,
    summary: {
      totalIncome,
      totalExpense,
      netBalance: totalIncome - totalExpense,
      incomeCount: donations.length,
      expenseCount: expenses.length,
    },
  });
}

export async function PATCH(request: Request, context: Context) {
  const session = await hasAdminPermission("folders.manage");
  if (!session) return forbidden();

  const { id } = await context.params;
  if (!UUID_RE.test(id)) return jsonError("Invalid id.", 400);

  const body = await readJson(request);
  if (!body) return invalidBody();
  const fields = readFolder(body);
  if (!fields) return jsonError("Enter at least one folder name.", 400);

  const { data, error } = await createDatabaseClient().from("folders").update(fields).eq("id", id).select().single();
  if (error) return jsonError("Failed to update folder.", 500);

  await recordAuditLog({ actorId: session.userId, action: "folder.updated", details: { id: data.id, name: data.name } });
  return NextResponse.json({ ok: true, folder: data });
}

export async function DELETE(_request: Request, context: Context) {
  const session = await hasAdminPermission("folders.manage");
  if (!session) return forbidden();

  const { id } = await context.params;
  if (!UUID_RE.test(id)) return jsonError("Invalid id.", 400);

  const admin = createDatabaseClient();
  const { error } = await admin.from("folders").delete().eq("id", id);
  if (error) return jsonError("Failed to delete folder.", 500);
  // The entries stay; they just no longer belong to a folder.
  await Promise.all([
    admin.from("donations").update({ folder_id: null }).eq("folder_id", id),
    admin.from("expenses").update({ folder_id: null }).eq("folder_id", id),
  ]);

  await recordAuditLog({ actorId: session.userId, action: "folder.deleted", details: { id } });
  return NextResponse.json({ ok: true });
}
