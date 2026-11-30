import { NextResponse } from "next/server";
import { hasAdminPermission } from "@/lib/auth/admin";
import { createAdminClient, recordAuditLog } from "@/lib/supabase/admin";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await hasAdminPermission("donations.write");
  if (!session) return NextResponse.json({ error: "Forbidden." }, { status: 403 });

  const { id } = await context.params;
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Invalid id." }, { status: 400 });

  const admin = createAdminClient();
  const { error } = await admin.from("donations").delete().eq("id", id);
  if (error) return NextResponse.json({ error: "Failed to delete donation." }, { status: 500 });

  await recordAuditLog({ actorId: session.userId, action: "donation.deleted", details: { id } });
  return NextResponse.json({ ok: true });
}
