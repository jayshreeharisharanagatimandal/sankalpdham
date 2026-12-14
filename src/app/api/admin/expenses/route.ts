import { NextResponse } from "next/server";
import { hasAdminPermission } from "@/lib/auth/admin";
import { canViewAllEntries } from "@/lib/auth/entry-scope";
import { attachEntryAuditNames, createDatabaseClient, recordAuditLog } from "@/lib/mongodb";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MODES = ["offline", "online", "upi", "cheque", "bank_transfer"];

/**
 * List with optional filters: from, to (YYYY-MM-DD), mode, q (search).
 * Returns one page of rows plus the count and total amount of everything that matches.
 */
export async function GET(request: Request) {
  const session = await hasAdminPermission("expenses.view");
  if (!session) return NextResponse.json({ error: "Forbidden." }, { status: 403 });

  const { searchParams } = new URL(request.url);
  const page = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10) || 1);
  const perPage = 50;
  const start = (page - 1) * perPage;
  const from = searchParams.get("from") ?? "";
  const to = searchParams.get("to") ?? "";
  const mode = searchParams.get("mode") ?? "";
  // Characters that would break the search filter are dropped.
  const q = (searchParams.get("q") ?? "").replace(/[,()%*]/g, " ").trim().slice(0, 100);

  const admin = createDatabaseClient();
  let list = admin
    .from("expenses")
    .select("*", { count: "exact" })
    .order("expense_at", { ascending: false })
    .order("created_at", { ascending: false });
  let sums = admin.from("expenses").select("amount");
  if (!canViewAllEntries(session, "expenses")) {
    list = list.eq("created_by", session.userId);
    sums = sums.eq("created_by", session.userId);
  }

  if (DATE_RE.test(from)) { list = list.gte("expense_at", from); sums = sums.gte("expense_at", from); }
  if (DATE_RE.test(to)) { list = list.lte("expense_at", to); sums = sums.lte("expense_at", to); }
  if (MODES.includes(mode)) { list = list.eq("mode", mode); sums = sums.eq("mode", mode); }
  if (q) {
    list = list.ilike("description", `%${q}%`);
    sums = sums.ilike("description", `%${q}%`);
  }

  const [listRes, sumRes] = await Promise.all([list.range(start, start + perPage - 1), sums]);
  if (listRes.error || sumRes.error) return NextResponse.json({ error: "Failed to load expenses." }, { status: 500 });

  const totalAmount = (sumRes.data ?? []).reduce((s: number, r: import("@/lib/mongodb").MongoRow) => s + (Number(r.amount) || 0), 0);
  const expenses = await attachEntryAuditNames(listRes.data ?? []);
  return NextResponse.json({ expenses, total: listRes.count ?? 0, totalAmount, page, perPage });
}

export async function POST(request: Request) {
  const session = await hasAdminPermission("expenses.write");
  if (!session) return NextResponse.json({ error: "Forbidden." }, { status: 403 });

  let body: unknown;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Invalid request body." }, { status: 400 }); }

  if (typeof body !== "object" || body === null)
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });

  const { description, amount, mode, proof_path, proof_url, expense_at, folder_id } =
    body as Record<string, unknown>;

  if (
    typeof description !== "string" || !description.trim() ||
    typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0
  ) {
    return NextResponse.json(
      { error: "Description and a positive amount are required." },
      { status: 400 },
    );
  }

  const cleanFolderId = typeof folder_id === "string" && UUID_RE.test(folder_id) ? folder_id : null;

  const admin = createDatabaseClient();
  const { data, error } = await admin.from("expenses").insert({
    description: description.trim(),
    amount,
    mode: typeof mode === "string" && mode ? mode : "offline",
    proof_path: typeof proof_path === "string" && proof_path ? proof_path : null,
    proof_url: typeof proof_url === "string" && proof_url ? proof_url : null,
    expense_at: typeof expense_at === "string" && expense_at ? expense_at : new Date().toISOString().slice(0, 10),
    folder_id: cleanFolderId,
    created_by: session.userId,
    created_by_name: session.userName || session.mobile,
    updated_by: null,
    updated_by_name: null,
  }).select().single();

  if (error) return NextResponse.json({ error: "Failed to save expense." }, { status: 500 });

  await recordAuditLog({
    actorId: session.userId,
    action: "expense.created",
    details: { id: data.id, description: data.description, amount: data.amount },
  });

  return NextResponse.json({ ok: true, expense: data }, { status: 201 });
}
