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
  const session = await hasAdminPermission("donations.view");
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
    .from("donations")
    .select("*", { count: "exact" })
    .order("donated_at", { ascending: false })
    .order("created_at", { ascending: false });
  let sums = admin.from("donations").select("amount");
  if (!canViewAllEntries(session, "donations")) {
    list = list.eq("created_by", session.userId);
    sums = sums.eq("created_by", session.userId);
  }

  if (DATE_RE.test(from)) { list = list.gte("donated_at", from); sums = sums.gte("donated_at", from); }
  if (DATE_RE.test(to)) { list = list.lte("donated_at", to); sums = sums.lte("donated_at", to); }
  if (MODES.includes(mode)) { list = list.eq("mode", mode); sums = sums.eq("mode", mode); }
  if (q) {
    const p = `%${q}%`;
    list = list.or(`donor_name.ilike.${p},receipt_no.ilike.${p},notes.ilike.${p}`);
    sums = sums.or(`donor_name.ilike.${p},receipt_no.ilike.${p},notes.ilike.${p}`);
  }

  const [listRes, sumRes] = await Promise.all([list.range(start, start + perPage - 1), sums]);
  if (listRes.error || sumRes.error) return NextResponse.json({ error: "Failed to load donations." }, { status: 500 });

  const totalAmount = (sumRes.data ?? []).reduce((s: number, r: import("@/lib/mongodb").MongoRow) => s + (Number(r.amount) || 0), 0);
  const donations = await attachEntryAuditNames(listRes.data ?? []);
  return NextResponse.json({ donations, total: listRes.count ?? 0, totalAmount, page, perPage });
}

export async function POST(request: Request) {
  const session = await hasAdminPermission("donations.write");
  if (!session) return NextResponse.json({ error: "Forbidden." }, { status: 403 });

  let body: unknown;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Invalid request body." }, { status: 400 }); }

  if (typeof body !== "object" || body === null)
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });

  const { donor_name, amount, mode, receipt_no, notes, donated_at, folder_id } =
    body as Record<string, unknown>;

  if (
    typeof donor_name !== "string" || !donor_name.trim() ||
    typeof amount !== "number" || amount <= 0
  ) {
    return NextResponse.json(
      { error: "Donor name and a positive amount are required." },
      { status: 400 },
    );
  }

  const validModes = ["offline", "online", "upi", "cheque", "bank_transfer"];
  const cleanMode = typeof mode === "string" && validModes.includes(mode) ? mode : "offline";
  const cleanFolderId = typeof folder_id === "string" && UUID_RE.test(folder_id) ? folder_id : null;

  const admin = createDatabaseClient();
  const { data, error } = await admin.from("donations").insert({
    donor_name: donor_name.trim(),
    amount,
    mode: cleanMode,
    receipt_no: typeof receipt_no === "string" && receipt_no.trim() ? receipt_no.trim() : null,
    notes: typeof notes === "string" && notes.trim() ? notes.trim() : null,
    donated_at: typeof donated_at === "string" && donated_at ? donated_at : new Date().toISOString().slice(0, 10),
    folder_id: cleanFolderId,
    created_by: session.userId,
    created_by_name: session.userName || session.mobile,
    updated_by: null,
    updated_by_name: null,
  }).select().single();

  if (error) return NextResponse.json({ error: "Failed to save donation." }, { status: 500 });

  await recordAuditLog({
    actorId: session.userId,
    action: "donation.created",
    details: { id: data.id, donor_name: data.donor_name, amount: data.amount },
  });

  return NextResponse.json({ ok: true, donation: data }, { status: 201 });
}
