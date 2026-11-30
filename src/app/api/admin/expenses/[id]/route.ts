import { NextResponse } from "next/server";
import { hasAdminPermission } from "@/lib/auth/admin";
import { deleteFromCloudinary } from "@/lib/cloudinary";
import { createAdminClient, recordAuditLog } from "@/lib/supabase/admin";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await hasAdminPermission("expenses.write");
  if (!session) return NextResponse.json({ error: "Forbidden." }, { status: 403 });

  const { id } = await context.params;
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Invalid id." }, { status: 400 });

  const admin = createAdminClient();

  // Delete storage proof if present
  const { data: row } = await admin.from("expenses").select("proof_path").eq("id", id).maybeSingle();
  if (row?.proof_path) {
    if (row.proof_path.startsWith("cloudinary:")) {
      await deleteFromCloudinary(row.proof_path).catch(() => undefined);
    } else {
      await admin.storage.from("expense-proofs").remove([row.proof_path]);
    }
  }

  const { error } = await admin.from("expenses").delete().eq("id", id);
  if (error) return NextResponse.json({ error: "Failed to delete expense." }, { status: 500 });

  await recordAuditLog({ actorId: session.userId, action: "expense.deleted", details: { id } });
  return NextResponse.json({ ok: true });
}
