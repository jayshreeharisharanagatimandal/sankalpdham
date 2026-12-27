import { NextResponse } from "next/server";
import { UUID_RE, forbidden, invalidBody, jsonError, readJson } from "@/lib/api";
import { hasAdminPermission } from "@/lib/auth/admin";
import { deleteFromCloudinary } from "@/lib/cloudinary";
import { attachEntryAuditNames, editedEntryFields, readExpense, scopeEntries } from "@/lib/entries";
import { createDatabaseClient, recordAuditLog } from "@/lib/mongodb";

/** A failed clean-up must not fail the save itself. */
const deleteProof = (path: string) => deleteFromCloudinary(path).catch(() => undefined);

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  const session = await hasAdminPermission("expenses.write");
  if (!session) return forbidden();

  const { id } = await context.params;
  if (!UUID_RE.test(id)) return jsonError("Invalid id.", 400);

  const body = await readJson(request);
  if (!body) return invalidBody();
  const fields = readExpense(body);
  if (!fields) return jsonError("Description and a positive amount are required.", 400);

  const admin = createDatabaseClient();
  const { data: existing, error: existingError } = await scopeEntries(admin.from("expenses").select("proof_path").eq("id", id), session, "expenses").maybeSingle();
  if (existingError) return jsonError("Failed to update expense.", 500);
  if (!existing) return jsonError("Expense not found.", 404);

  const { data, error } = await scopeEntries(
    admin.from("expenses").update({ ...fields, ...editedEntryFields(body, session) }).eq("id", id),
    session,
    "expenses",
  ).select().maybeSingle();
  if (error) return jsonError("Failed to update expense.", 500);
  if (!data) return jsonError("Expense not found.", 404);

  // The old bill photo is no longer needed once it has been replaced or removed.
  if (existing.proof_path && existing.proof_path !== fields.proof_path) await deleteProof(existing.proof_path);

  await recordAuditLog({
    actorId: session.userId,
    action: "expense.updated",
    details: { id: data.id, description: data.description, amount: data.amount },
  });

  const [expense] = await attachEntryAuditNames([data]);
  return NextResponse.json({ ok: true, expense });
}

export async function DELETE(_request: Request, context: Context) {
  const session = await hasAdminPermission("expenses.write");
  if (!session) return forbidden();

  const { id } = await context.params;
  if (!UUID_RE.test(id)) return jsonError("Invalid id.", 400);

  const { data, error } = await scopeEntries(createDatabaseClient().from("expenses").delete().eq("id", id), session, "expenses")
    .select()
    .maybeSingle();
  if (error) return jsonError("Failed to delete expense.", 500);
  if (!data) return jsonError("Expense not found.", 404);

  if (data.proof_path) await deleteProof(data.proof_path);
  await recordAuditLog({ actorId: session.userId, action: "expense.deleted", details: { id } });
  return NextResponse.json({ ok: true });
}
