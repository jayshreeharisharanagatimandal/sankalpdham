import { NextResponse } from "next/server";
import { UUID_RE, forbidden, invalidBody, jsonError, readJson } from "@/lib/api";
import { hasAdminPermission } from "@/lib/auth/admin";
import { attachEntryAuditNames, editedEntryFields, readDonation, scopeEntries } from "@/lib/entries";
import { createDatabaseClient, recordAuditLog } from "@/lib/mongodb";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  const session = await hasAdminPermission("donations.write");
  if (!session) return forbidden();

  const { id } = await context.params;
  if (!UUID_RE.test(id)) return jsonError("Invalid id.", 400);

  const body = await readJson(request);
  if (!body) return invalidBody();
  const fields = readDonation(body);
  if (!fields) return jsonError("Donor name, receipt number and a positive amount are required.", 400);

  const admin = createDatabaseClient();
  const { data, error } = await scopeEntries(
    admin.from("donations").update({ ...fields, ...editedEntryFields(body, session) }).eq("id", id),
    session,
    "donations",
  ).select().maybeSingle();
  if (error) return jsonError("Failed to update donation.", 500);
  if (!data) return jsonError("Donation not found.", 404);

  await recordAuditLog({
    actorId: session.userId,
    action: "donation.updated",
    details: { id: data.id, donor_name: data.donor_name, amount: data.amount },
  });

  const [donation] = await attachEntryAuditNames([data]);
  return NextResponse.json({ ok: true, donation });
}

export async function DELETE(_request: Request, context: Context) {
  const session = await hasAdminPermission("donations.write");
  if (!session) return forbidden();

  const { id } = await context.params;
  if (!UUID_RE.test(id)) return jsonError("Invalid id.", 400);

  const { data, error } = await scopeEntries(createDatabaseClient().from("donations").delete().eq("id", id), session, "donations")
    .select()
    .maybeSingle();
  if (error) return jsonError("Failed to delete donation.", 500);
  if (!data) return jsonError("Donation not found.", 404);

  await recordAuditLog({ actorId: session.userId, action: "donation.deleted", details: { id } });
  return NextResponse.json({ ok: true });
}
