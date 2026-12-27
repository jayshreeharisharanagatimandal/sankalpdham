import { NextResponse } from "next/server";
import { forbidden, invalidBody, jsonError, readJson, readPage } from "@/lib/api";
import { hasAdminPermission } from "@/lib/auth/admin";
import { attachEntryAuditNames, filterEntries, loadFolderIds, newEntryFields, readDonation, scopeEntries, sortEntries } from "@/lib/entries";
import { createDatabaseClient, recordAuditLog } from "@/lib/mongodb";

const PER_PAGE = 50;

/**
 * List with optional filters: from, to (YYYY-MM-DD), mode, q (search).
 * Returns one page of rows plus the count and total amount of everything that matches.
 */
export async function GET(request: Request) {
  const session = await hasAdminPermission("donations.view");
  if (!session) return forbidden();

  const { searchParams } = new URL(request.url);
  const page = readPage(searchParams.get("page"));
  const start = (page - 1) * PER_PAGE;

  const folderIds = await loadFolderIds(searchParams.get("folder"));
  if (!folderIds) return jsonError("Failed to load donations.", 500);
  const matching = () => filterEntries(scopeEntries(createDatabaseClient().from("donations"), session, "donations"), "donations", searchParams, folderIds);
  const [list, sums] = await Promise.all([
    sortEntries(matching(), "donations").range(start, start + PER_PAGE - 1),
    matching().sumAmounts(),
  ]);
  if (list.error || sums.error) return jsonError("Failed to load donations.", 500);

  return NextResponse.json({
    donations: await attachEntryAuditNames(list.data),
    total: sums.data[0]?.count ?? 0,
    totalAmount: sums.data[0]?.total ?? 0,
    page,
    perPage: PER_PAGE,
  });
}

export async function POST(request: Request) {
  const session = await hasAdminPermission("donations.write");
  if (!session) return forbidden();

  const body = await readJson(request);
  if (!body) return invalidBody();
  const fields = readDonation(body);
  if (!fields) return jsonError("Donor name, receipt number and a positive amount are required.", 400);

  const { data, error } = await createDatabaseClient()
    .from("donations")
    .insert({ ...fields, ...newEntryFields(body, session) })
    .select()
    .single();
  if (error) return jsonError("Failed to save donation.", 500);

  await recordAuditLog({
    actorId: session.userId,
    action: "donation.created",
    details: { id: data.id, donor_name: data.donor_name, amount: data.amount },
  });
  return NextResponse.json({ ok: true, donation: data }, { status: 201 });
}
