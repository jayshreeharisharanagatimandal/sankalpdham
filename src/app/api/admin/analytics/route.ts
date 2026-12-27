import { NextResponse } from "next/server";
import { forbidden, jsonError, readPage } from "@/lib/api";
import { hasAdminPermission, type AdminSession } from "@/lib/auth/admin";
import { filterEntries, loadFolderIds, scopeEntries, sortEntries, type EntryKind } from "@/lib/entries";
import { createDatabaseClient } from "@/lib/mongodb";

/** One page of matching entries, plus the count and total amount of all of them. */
async function loadSide(kind: EntryKind, session: AdminSession, params: URLSearchParams, folderIds: string[], page: number, perPage: number) {
  const matching = () => filterEntries(scopeEntries(createDatabaseClient().from(kind), session, kind), kind, params, folderIds);
  const start = (page - 1) * perPage;
  const [list, sums] = await Promise.all([
    sortEntries(matching(), kind).range(start, start + perPage - 1),
    matching().sumAmounts(),
  ]);
  if (list.error || sums.error) return null;
  return { items: list.data, total: sums.data[0]?.count ?? 0, amount: sums.data[0]?.total ?? 0 };
}

export async function GET(request: Request) {
  const session = await hasAdminPermission("analytics.view");
  if (!session) return forbidden();

  const { searchParams } = new URL(request.url);
  const page = readPage(searchParams.get("page"));
  const perPage = Math.min(50, Math.max(5, parseInt(searchParams.get("perPage") ?? "15", 10) || 15));
  const folderIds = await loadFolderIds(searchParams.get("folder"));
  if (!folderIds) return jsonError("Failed to load analytics data.", 500);
  const [income, expenses] = await Promise.all([
    loadSide("donations", session, searchParams, folderIds, page, perPage),
    loadSide("expenses", session, searchParams, folderIds, page, perPage),
  ]);
  if (!income || !expenses) return jsonError("Failed to load analytics data.", 500);

  return NextResponse.json({
    summary: {
      totalIncome: income.amount,
      totalExpense: expenses.amount,
      netBalance: income.amount - expenses.amount,
      incomeCount: income.total,
      expenseCount: expenses.total,
    },
    income: { items: income.items, total: income.total },
    expenses: { items: expenses.items, total: expenses.total },
  });
}
