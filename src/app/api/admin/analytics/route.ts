import { NextResponse } from "next/server";
import { forbidden, jsonError, readPage } from "@/lib/api";
import { hasAdminPermission, type AdminSession } from "@/lib/auth/admin";
import { attachEntryAuditNames, filterEntries, scopeEntries, sortEntries, type EntryKind } from "@/lib/entries";
import { createDatabaseClient } from "@/lib/mongodb";

/** One page of matching entries, plus the total of all of them split by payment type. */
async function loadSide(kind: EntryKind, session: AdminSession, params: URLSearchParams, page: number, perPage: number) {
  const matching = () => filterEntries(scopeEntries(createDatabaseClient().from(kind), session, kind), kind, params);
  const start = (page - 1) * perPage;
  const [list, sums] = await Promise.all([
    sortEntries(matching(), kind).range(start, start + perPage - 1),
    matching().sumAmounts("mode"),
  ]);
  if (list.error || sums.error) return null;

  const byMode: Record<string, number> = {};
  let amount = 0;
  let count = 0;
  for (const row of sums.data) {
    const mode = row.key || "offline";
    byMode[mode] = (byMode[mode] ?? 0) + row.total;
    amount += row.total;
    count += row.count;
  }

  return {
    amount,
    byMode,
    paged: {
      items: await attachEntryAuditNames(list.data),
      total: count,
      page,
      perPage,
      totalPages: Math.max(1, Math.ceil(count / perPage)),
    },
  };
}

export async function GET(request: Request) {
  const session = await hasAdminPermission("analytics.view");
  if (!session) return forbidden();

  const { searchParams } = new URL(request.url);
  const perPage = Math.min(50, Math.max(5, parseInt(searchParams.get("perPage") ?? "15", 10) || 15));
  const [income, expenses] = await Promise.all([
    loadSide("donations", session, searchParams, readPage(searchParams.get("incomePage")), perPage),
    loadSide("expenses", session, searchParams, readPage(searchParams.get("expensePage")), perPage),
  ]);
  if (!income || !expenses) return jsonError("Failed to load analytics data.", 500);

  return NextResponse.json({
    summary: {
      totalIncome: income.amount,
      totalExpense: expenses.amount,
      netBalance: income.amount - expenses.amount,
      incomeCount: income.paged.total,
      expenseCount: expenses.paged.total,
      incomeByMode: income.byMode,
      expenseByMode: expenses.byMode,
    },
    income: income.paged,
    expenses: expenses.paged,
  });
}
