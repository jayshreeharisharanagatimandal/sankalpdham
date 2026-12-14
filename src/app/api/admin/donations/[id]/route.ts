import { NextResponse } from "next/server";
import { hasAdminPermission } from "@/lib/auth/admin";
import { createDatabaseClient, recordAuditLog } from "@/lib/mongodb";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await hasAdminPermission("donations.write");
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

  const { donor_name, amount, mode, receipt_no, notes, donated_at } =
    body as Record<string, unknown>;

  if (
    typeof donor_name !== "string" || !donor_name.trim() ||
    typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0
  ) {
    return NextResponse.json(
      { error: "Donor name and a positive amount are required." },
      { status: 400 },
    );
  }

  const admin = createDatabaseClient();
  const { data, error } = await admin
    .from("donations")
    .update({
      donor_name: donor_name.trim(),
      amount,
      mode: typeof mode === "string" && mode ? mode : "offline",
      receipt_no: typeof receipt_no === "string" && receipt_no.trim() ? receipt_no.trim() : null,
      notes: typeof notes === "string" && notes.trim() ? notes.trim() : null,
      donated_at: typeof donated_at === "string" && donated_at ? donated_at : new Date().toISOString().slice(0, 10),
    })
    .eq("id", id)
    .select()
    .single();

  if (error || !data) {
    return NextResponse.json({ error: "Failed to update donation." }, { status: 500 });
  }

  await recordAuditLog({
    actorId: session.userId,
    action: "donation.updated",
    details: { id: data.id, donor_name: data.donor_name, amount: data.amount },
  });

  return NextResponse.json({ ok: true, donation: data });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await hasAdminPermission("donations.write");
  if (!session) return NextResponse.json({ error: "Forbidden." }, { status: 403 });

  const { id } = await context.params;
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Invalid id." }, { status: 400 });

  const admin = createDatabaseClient();
  const { error } = await admin.from("donations").delete().eq("id", id);
  if (error) return NextResponse.json({ error: "Failed to delete donation." }, { status: 500 });

  await recordAuditLog({ actorId: session.userId, action: "donation.deleted", details: { id } });
  return NextResponse.json({ ok: true });
}
