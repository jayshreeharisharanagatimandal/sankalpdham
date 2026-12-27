import { NextResponse } from "next/server";
import { forbidden, invalidBody, jsonError, readJson } from "@/lib/api";
import { hasAdminPermission, type AdminSession } from "@/lib/auth/admin";
import { scopeEntries, type EntryKind } from "@/lib/entries";
import { readFolder } from "@/lib/folder-name";
import { createDatabaseClient, recordAuditLog, type AmountTotal, type MongoRow } from "@/lib/mongodb";

/** Total and count per folder, limited to what this person may see. */
async function totalsByFolder(session: AdminSession, kind: EntryKind) {
  if (!session.permissions.includes(`${kind}.view`)) return new Map<string | null, AmountTotal>();
  const { data } = await scopeEntries(createDatabaseClient().from(kind).notNull("folder_id"), session, kind).sumAmounts("folder_id");
  return new Map(data.map((row) => [row.key, row]));
}

export async function GET() {
  const session = await hasAdminPermission("dashboard.view");
  if (!session) return forbidden();

  const [foldersRes, income, expense] = await Promise.all([
    createDatabaseClient().from("folders").select("*").order("created_at", { ascending: false }),
    totalsByFolder(session, "donations"),
    totalsByFolder(session, "expenses"),
  ]);
  if (foldersRes.error) return jsonError("Failed to load folders.", 500);

  const folders = foldersRes.data.map((folder: MongoRow) => {
    const totalIncome = income.get(folder.id)?.total ?? 0;
    const totalExpense = expense.get(folder.id)?.total ?? 0;
    return {
      ...folder,
      totalIncome,
      incomeCount: income.get(folder.id)?.count ?? 0,
      totalExpense,
      expenseCount: expense.get(folder.id)?.count ?? 0,
      netBalance: totalIncome - totalExpense,
    };
  });

  return NextResponse.json({ folders });
}

export async function POST(request: Request) {
  const session = await hasAdminPermission("folders.manage");
  if (!session) return forbidden();

  const body = await readJson(request);
  if (!body) return invalidBody();
  const fields = readFolder(body);
  if (!fields) return jsonError("Enter at least one folder name.", 400);

  const { data, error } = await createDatabaseClient()
    .from("folders")
    .insert({ ...fields, created_by: session.userId })
    .select()
    .single();
  if (error) return jsonError("Failed to create folder.", 500);

  await recordAuditLog({ actorId: session.userId, action: "folder.created", details: { id: data.id, name: data.name } });
  return NextResponse.json({ ok: true, folder: data }, { status: 201 });
}
