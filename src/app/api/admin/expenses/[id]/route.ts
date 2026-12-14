import { NextResponse } from "next/server";
import { hasAdminPermission } from "@/lib/auth/admin";
import { canViewAllEntries } from "@/lib/auth/entry-scope";
import { deleteFromCloudinary } from "@/lib/cloudinary";
import { attachEntryAuditNames, createDatabaseClient, recordAuditLog } from "@/lib/mongodb";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function cleanupProof(path: string | null) {
  if (!path) return;
  if (path.startsWith("cloudinary:")) {
    await deleteFromCloudinary(path).catch(() => undefined);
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

  const admin = createDatabaseClient();
  let existingQuery = admin.from("expenses").select("proof_path, created_by").eq("id", id);
  if (!canViewAllEntries(session, "expenses")) existingQuery = existingQuery.eq("created_by", session.userId);
  const { data: existing } = await existingQuery.maybeSingle();
  if (!existing) return NextResponse.json({ error: "Expense not found." }, { status: 404 });

  const updates = {
    description: description.trim(),
    amount,
    mode: typeof mode === "string" && mode ? mode : "offline",
    proof_path: nextProofPath,
    proof_url: nextProofUrl,
    expense_at: typeof expense_at === "string" && expense_at ? expense_at : new Date().toISOString().slice(0, 10),
    updated_by: session.userId,
    updated_by_name: session.userName || session.mobile,
  };
  let updateQuery = admin
    .from("expenses")
    .update(updates)
    .eq("id", id);
  if (!canViewAllEntries(session, "expenses")) updateQuery = updateQuery.eq("created_by", session.userId);
  const { data, error } = await updateQuery.select().single();

  if (error || !data) {
    return NextResponse.json({ error: "Failed to update expense." }, { status: 500 });
  }

  if (existing?.proof_path && existing.proof_path !== nextProofPath) {
    await cleanupProof(existing.proof_path);
  }

  await recordAuditLog({
    actorId: session.userId,
    action: "expense.updated",
    details: { id: data.id, description: data.description, amount: data.amount },
  });

  const [expense] = await attachEntryAuditNames([data]);
  return NextResponse.json({ ok: true, expense });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await hasAdminPermission("expenses.write");
  if (!session) return NextResponse.json({ error: "Forbidden." }, { status: 403 });

  const { id } = await context.params;
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Invalid id." }, { status: 400 });

  const admin = createDatabaseClient();

  let existingQuery = admin.from("expenses").select("proof_path, created_by").eq("id", id);
  if (!canViewAllEntries(session, "expenses")) existingQuery = existingQuery.eq("created_by", session.userId);
  const { data: row } = await existingQuery.maybeSingle();
  if (!row) return NextResponse.json({ error: "Expense not found." }, { status: 404 });
  await cleanupProof(row?.proof_path ?? null);

  let deleteQuery = admin.from("expenses").delete().eq("id", id);
  if (!canViewAllEntries(session, "expenses")) deleteQuery = deleteQuery.eq("created_by", session.userId);
  const { error } = await deleteQuery;
  if (error) return NextResponse.json({ error: "Failed to delete expense." }, { status: 500 });

  await recordAuditLog({ actorId: session.userId, action: "expense.deleted", details: { id } });
  return NextResponse.json({ ok: true });
}
