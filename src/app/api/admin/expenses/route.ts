import { NextResponse } from "next/server";
import { forbidden, invalidBody, jsonError, readJson, readPage } from "@/lib/api";
import { hasAdminPermission } from "@/lib/auth/admin";
import { attachEntryAuditNames, filterEntries, loadFolderIds, newEntryFields, readExpense, scopeEntries, sortEntries } from "@/lib/entries";
import { createDatabaseClient, recordAuditLog } from "@/lib/mongodb";

const PER_PAGE = 50;

/**
 * List with optional filters: from, to (YYYY-MM-DD), mode, q (search).
 * Returns one page of rows plus the count and total amount of everything that matches.
 */
export async function GET(request: Request) {
  const session = await hasAdminPermission("expenses.view");
  if (!session) return forbidden();

  const { searchParams } = new URL(request.url);
  const page = readPage(searchParams.get("page"));
  const start = (page - 1) * PER_PAGE;

  const folderIds = await loadFolderIds(searchParams.get("folder"));
  if (!folderIds) return jsonError("Failed to load expenses.", 500);
  const matching = () => filterEntries(scopeEntries(createDatabaseClient().from("expenses"), session, "expenses"), "expenses", searchParams, folderIds);
  const [list, sums] = await Promise.all([
    sortEntries(matching(), "expenses").range(start, start + PER_PAGE - 1),
    matching().sumAmounts(),
  ]);
  if (list.error || sums.error) return jsonError("Failed to load expenses.", 500);

  return NextResponse.json({
    expenses: await attachEntryAuditNames(list.data),
    total: sums.data[0]?.count ?? 0,
    totalAmount: sums.data[0]?.total ?? 0,
    page,
    perPage: PER_PAGE,
  });
}

export async function POST(request: Request) {
  const session = await hasAdminPermission("expenses.write");
  if (!session) return forbidden();

  const body = await readJson(request);
  if (!body) return invalidBody();
  const fields = readExpense(body);
  if (!fields) return jsonError("Description and a positive amount are required.", 400);

  const { data, error } = await createDatabaseClient()
    .from("expenses")
    .insert({ ...fields, ...newEntryFields(body, session) })
    .select()
    .single();
  if (error) return jsonError("Failed to save expense.", 500);

  await recordAuditLog({
    actorId: session.userId,
    action: "expense.created",
    details: { id: data.id, description: data.description, amount: data.amount },
  });
  return NextResponse.json({ ok: true, expense: data }, { status: 201 });
}
