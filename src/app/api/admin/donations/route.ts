import { NextResponse } from "next/server";
import { hasAdminPermission } from "@/lib/auth/admin";
import { createAdminClient, recordAuditLog } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  const session = await hasAdminPermission("donations.view");
  if (!session) return NextResponse.json({ error: "Forbidden." }, { status: 403 });

  const { searchParams } = new URL(request.url);
  const page = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10));
  const perPage = 50;
  const from = (page - 1) * perPage;

  const admin = createAdminClient();
  const { data, error, count } = await admin
    .from("donations")
    .select("*", { count: "exact" })
    .order("donated_at", { ascending: false })
    .order("created_at", { ascending: false })
    .range(from, from + perPage - 1);

  if (error) return NextResponse.json({ error: "Failed to load donations." }, { status: 500 });

  return NextResponse.json({ donations: data, total: count ?? 0, page, perPage });
}

export async function POST(request: Request) {
  const session = await hasAdminPermission("donations.write");
  if (!session) return NextResponse.json({ error: "Forbidden." }, { status: 403 });

  let body: unknown;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Invalid request body." }, { status: 400 }); }

  if (typeof body !== "object" || body === null)
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });

  const { donor_name, amount, mode, receipt_no, notes, donated_at } =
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

  const admin = createAdminClient();
  const { data, error } = await admin.from("donations").insert({
    donor_name: donor_name.trim(),
    amount,
    mode: cleanMode,
    receipt_no: typeof receipt_no === "string" && receipt_no.trim() ? receipt_no.trim() : null,
    notes: typeof notes === "string" && notes.trim() ? notes.trim() : null,
    donated_at: typeof donated_at === "string" && donated_at ? donated_at : new Date().toISOString().slice(0, 10),
    created_by: session.userId,
  }).select().single();

  if (error) return NextResponse.json({ error: "Failed to save donation." }, { status: 500 });

  await recordAuditLog({
    actorId: session.userId,
    action: "donation.created",
    details: { id: data.id, donor_name: data.donor_name, amount: data.amount },
  });

  return NextResponse.json({ ok: true, donation: data }, { status: 201 });
}
