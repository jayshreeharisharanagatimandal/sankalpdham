import { NextResponse } from "next/server";
import { hasAdminPermission } from "@/lib/auth/admin";
import { canViewAllEntries } from "@/lib/auth/entry-scope";
import { createDatabaseClient, recordAuditLog } from "@/lib/mongodb";

export async function GET() {
  const session = await hasAdminPermission("dashboard.view");
  if (!session) return NextResponse.json({ error: "Forbidden." }, { status: 403 });

  const admin = createDatabaseClient();
  let donationsQuery = admin.from("donations").select("folder_id, amount").not("folder_id", "is", null);
  let expensesQuery = admin.from("expenses").select("folder_id, amount").not("folder_id", "is", null);
  if (!session.permissions.includes("donations.view")) donationsQuery = donationsQuery.eq("created_by", "__no_permission__");
  else if (!canViewAllEntries(session, "donations")) donationsQuery = donationsQuery.eq("created_by", session.userId);
  if (!session.permissions.includes("expenses.view")) expensesQuery = expensesQuery.eq("created_by", "__no_permission__");
  else if (!canViewAllEntries(session, "expenses")) expensesQuery = expensesQuery.eq("created_by", session.userId);
  const [foldersRes, donationsRes, expensesRes] = await Promise.all([
    admin.from("folders").select("*").order("created_at", { ascending: false }),
    donationsQuery,
    expensesQuery,
  ]);

  if (foldersRes.error) {
    return NextResponse.json({ error: "Failed to load folders." }, { status: 500 });
  }

  const incomeByFolder = new Map<string, { total: number; count: number }>();
  for (const row of donationsRes.data ?? []) {
    if (!row.folder_id) continue;
    const prev = incomeByFolder.get(row.folder_id) ?? { total: 0, count: 0 };
    prev.total += Number(row.amount) || 0;
    prev.count += 1;
    incomeByFolder.set(row.folder_id, prev);
  }

  const expenseByFolder = new Map<string, { total: number; count: number }>();
  for (const row of expensesRes.data ?? []) {
    if (!row.folder_id) continue;
    const prev = expenseByFolder.get(row.folder_id) ?? { total: 0, count: 0 };
    prev.total += Number(row.amount) || 0;
    prev.count += 1;
    expenseByFolder.set(row.folder_id, prev);
  }

  const folders = (foldersRes.data ?? []).map((f: import("@/lib/mongodb").MongoRow) => {
    const inc = incomeByFolder.get(f.id) ?? { total: 0, count: 0 };
    const exp = expenseByFolder.get(f.id) ?? { total: 0, count: 0 };
    return {
      ...f,
      totalIncome: inc.total,
      incomeCount: inc.count,
      totalExpense: exp.total,
      expenseCount: exp.count,
      netBalance: inc.total - exp.total,
    };
  });

  return NextResponse.json({ folders });
}

export async function POST(request: Request) {
  const session = await hasAdminPermission("folders.manage");
  if (!session) return NextResponse.json({ error: "Forbidden." }, { status: 403 });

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
    .insert({
      name: primaryName,
      name_en: en || null,
      name_gu: gu || null,
      name_hi: hi || null,
      description: typeof description === "string" && description.trim() ? description.trim() : null,
      created_by: session.userId,
    })
    .select()
    .single();

  if (error || !data) {
    return NextResponse.json({ error: "Failed to create folder." }, { status: 500 });
  }

  await recordAuditLog({
    actorId: session.userId,
    action: "folder.created",
    details: { id: data.id, name: data.name },
  });

  return NextResponse.json({ ok: true, folder: data }, { status: 201 });
}
