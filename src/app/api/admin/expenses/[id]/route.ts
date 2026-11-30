import { NextResponse } from "next/server";
import { hasAdminPermission } from "@/lib/auth/admin";
import { deleteFromCloudinary } from "@/lib/cloudinary";
import { createAdminClient, recordAuditLog } from "@/lib/supabase/admin";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function cleanupProof(admin: ReturnType<typeof createAdminClient>, path: string | null) {
  if (!path) return;
  if (path.startsWith("cloudinary:")) {
    await deleteFromCloudinary(path).catch(() => undefined);
  } else {
    await admin.storage.from("expense-proofs").remove([path]);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await hasAdminPermission("expenses.write");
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

  const { description, amount, mode, proof_path, proof_url, expense_at } =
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

  const nextProofPath = typeof proof_path === "string" && proof_path ? proof_path : null;
  const nextProofUrl = typeof proof_url === "string" && proof_url ? proof_url : null;

  const admin = createAdminClient();
  const { data: existing } = await admin.from("expenses").select("proof_path").eq("id", id).maybeSingle();

  const { data, error } = await admin
    .from("expenses")
    .update({
      description: description.trim(),
      amount,
      mode: typeof mode === "string" && mode ? mode : "offline",
      proof_path: nextProofPath,
      proof_url: nextProofUrl,
      expense_at: typeof expense_at === "string" && expense_at ? expense_at : new Date().toISOString().slice(0, 10),
    })
    .eq("id", id)
    .select()
    .single();

  if (error || !data) {
    return NextResponse.json({ error: "Failed to update expense." }, { status: 500 });
  }

  if (existing?.proof_path && existing.proof_path !== nextProofPath) {
    await cleanupProof(admin, existing.proof_path);
  }

  await recordAuditLog({
    actorId: session.userId,
    action: "expense.updated",
    details: { id: data.id, description: data.description, amount: data.amount },
  });

  return NextResponse.json({ ok: true, expense: data });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await hasAdminPermission("expenses.write");
  if (!session) return NextResponse.json({ error: "Forbidden." }, { status: 403 });

  const { id } = await context.params;
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Invalid id." }, { status: 400 });

  const admin = createAdminClient();

  const { data: row } = await admin.from("expenses").select("proof_path").eq("id", id).maybeSingle();
  await cleanupProof(admin, row?.proof_path ?? null);

  const { error } = await admin.from("expenses").delete().eq("id", id);
  if (error) return NextResponse.json({ error: "Failed to delete expense." }, { status: 500 });

  await recordAuditLog({ actorId: session.userId, action: "expense.deleted", details: { id } });
  return NextResponse.json({ ok: true });
}
