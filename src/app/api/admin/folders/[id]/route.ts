import { NextResponse } from "next/server";
import { hasAdminPermission } from "@/lib/auth/admin";
import { canViewAllEntries } from "@/lib/auth/entry-scope";
import { attachEntryAuditNames } from "@/lib/mongodb";
import { createDatabaseClient, recordAuditLog } from "@/lib/mongodb";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await hasAdminPermission("dashboard.view");
  if (!session) return NextResponse.json({ error: "Forbidden." }, { status: 403 });

  const { id } = await context.params;
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Invalid id." }, { status: 400 });

  const admin = createDatabaseClient();
  let donationsQuery = admin
      .from("donations")
      .select("*")
      .eq("folder_id", id)
      .order("donated_at", { ascending: false })
      .order("created_at", { ascending: false });
  let expensesQuery = admin
      .from("expenses")
      .select("*")
      .eq("folder_id", id)
      .order("expense_at", { ascending: false })
      .order("created_at", { ascending: false });
  if (!session.permissions.includes("donations.view")) donationsQuery = donationsQuery.eq("created_by", "__no_permission__");
  else if (!canViewAllEntries(session, "donations")) donationsQuery = donationsQuery.eq("created_by", session.userId);
  if (!session.permissions.includes("expenses.view")) expensesQuery = expensesQuery.eq("created_by", "__no_permission__");
  else if (!canViewAllEntries(session, "expenses")) expensesQuery = expensesQuery.eq("created_by", session.userId);
  const [folderRes, donationsRes, expensesRes] = await Promise.all([
    admin.from("folders").select("*").eq("id", id).maybeSingle(),
    donationsQuery,
    expensesQuery,
  ]);

  if (folderRes.error) {
    return NextResponse.json({ error: "Failed to load folder." }, { status: 500 });
  }
  if (!folderRes.data) {
    return NextResponse.json({ error: "Folder not found." }, { status: 404 });
  }

  const [donations, expenses] = await Promise.all([
    attachEntryAuditNames(donationsRes.data ?? []),
    attachEntryAuditNames(expensesRes.data ?? []),
  ]);
  const totalIncome = donations.reduce((s: number, d: import("@/lib/mongodb").MongoRow) => s + (Number(d.amount) || 0), 0);
  const totalExpense = expenses.reduce((s: number, x: import("@/lib/mongodb").MongoRow) => s + (Number(x.amount) || 0), 0);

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

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await hasAdminPermission("folders.manage");
  if (!session) return NextResponse.json({ error: "Forbidden." }, { status: 403 });

  const { id } = await context.params;
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Invalid id." }, { status: 400 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  if (typeof body !== "object" || body === null) {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const { name, name_en, name_gu, name_hi, description } = body as Record<string, unknown>;
  const en = typeof name_en === "string" ? name_en.trim() : "";
  const gu = typeof name_gu === "string" ? name_gu.trim() : "";
  const hi = typeof name_hi === "string" ? name_hi.trim() : "";
  const fallback = typeof name === "string" ? name.trim() : "";
  const primaryName = en || gu || hi || fallback;

  if (!primaryName) {
    return NextResponse.json({ error: "Enter at least one folder name." }, { status: 400 });
  }

  const admin = createDatabaseClient();
  const { data, error } = await admin
    .from("folders")
    .update({
      name: primaryName,
      name_en: en || null,
      name_gu: gu || null,
      name_hi: hi || null,
      description: typeof description === "string" && description.trim() ? description.trim() : null,
    })
    .eq("id", id)
    .select()
    .single();

  if (error || !data) {
    return NextResponse.json({ error: "Failed to update folder." }, { status: 500 });
  }

  await recordAuditLog({
    actorId: session.userId,
    action: "folder.updated",
    details: { id: data.id, name: data.name },
  });

  return NextResponse.json({ ok: true, folder: data });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await hasAdminPermission("folders.manage");
  if (!session) return NextResponse.json({ error: "Forbidden." }, { status: 403 });

  const { id } = await context.params;
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Invalid id." }, { status: 400 });

  const admin = createDatabaseClient();
  const { error } = await admin.from("folders").delete().eq("id", id);
  if (error) return NextResponse.json({ error: "Failed to delete folder." }, { status: 500 });

  await recordAuditLog({
    actorId: session.userId,
    action: "folder.deleted",
    details: { id },
  });

  return NextResponse.json({ ok: true });
}
