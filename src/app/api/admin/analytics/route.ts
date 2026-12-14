import { NextResponse } from "next/server";
import { hasAdminPermission } from "@/lib/auth/admin";
import { canViewAllEntries } from "@/lib/auth/entry-scope";
import { attachEntryAuditNames, createDatabaseClient } from "@/lib/mongodb";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(request: Request) {
  const session = await hasAdminPermission("analytics.view");
  if (!session) return NextResponse.json({ error: "Forbidden." }, { status: 403 });

  const { searchParams } = new URL(request.url);
  const fromParam = searchParams.get("from")?.trim() ?? "";
  const toParam = searchParams.get("to")?.trim() ?? "";
  const modeParam = searchParams.get("mode")?.trim() ?? "all";
  const qParam = searchParams.get("q")?.trim() ?? "";

  const from = DATE_RE.test(fromParam) ? fromParam : "";
  const to = DATE_RE.test(toParam) ? toParam : "";
  const mode = modeParam && modeParam !== "all" ? modeParam : "";
  const q = qParam.slice(0, 100);

  const perPage = Math.min(50, Math.max(5, parseInt(searchParams.get("perPage") ?? "15", 10) || 15));
  const incomePage = Math.max(1, parseInt(searchParams.get("incomePage") ?? "1", 10) || 1);
  const expensePage = Math.max(1, parseInt(searchParams.get("expensePage") ?? "1", 10) || 1);

  const admin = createDatabaseClient();

  /* ── Build Donations (Income) queries ── */
  let incomeListQuery = admin
    .from("donations")
    .select("id, donor_name, amount, mode, receipt_no, notes, donated_at, created_at", { count: "exact" })
    .order("donated_at", { ascending: false })
    .order("created_at", { ascending: false });

  let incomeSummaryQuery = admin.from("donations").select("amount, mode");
  if (!canViewAllEntries(session, "donations")) {
    incomeListQuery = incomeListQuery.eq("created_by", session.userId);
    incomeSummaryQuery = incomeSummaryQuery.eq("created_by", session.userId);
  }

  if (from) {
    incomeListQuery = incomeListQuery.gte("donated_at", from);
    incomeSummaryQuery = incomeSummaryQuery.gte("donated_at", from);
  }
  if (to) {
    incomeListQuery = incomeListQuery.lte("donated_at", to);
    incomeSummaryQuery = incomeSummaryQuery.lte("donated_at", to);
  }
  if (mode) {
    incomeListQuery = incomeListQuery.eq("mode", mode);
    incomeSummaryQuery = incomeSummaryQuery.eq("mode", mode);
  }
  if (q) {
    const pattern = `%${q}%`;
    incomeListQuery = incomeListQuery.or(`donor_name.ilike.${pattern},receipt_no.ilike.${pattern},notes.ilike.${pattern}`);
    incomeSummaryQuery = incomeSummaryQuery.or(`donor_name.ilike.${pattern},receipt_no.ilike.${pattern},notes.ilike.${pattern}`);
  }

  const incomeFrom = (incomePage - 1) * perPage;
  incomeListQuery = incomeListQuery.range(incomeFrom, incomeFrom + perPage - 1);

  /* ── Build Expenses queries ── */
  let expenseListQuery = admin
    .from("expenses")
    .select("id, description, amount, mode, proof_path, proof_url, expense_at, created_at", { count: "exact" })
    .order("expense_at", { ascending: false })
    .order("created_at", { ascending: false });

  let expenseSummaryQuery = admin.from("expenses").select("amount, mode");
  if (!canViewAllEntries(session, "expenses")) {
    expenseListQuery = expenseListQuery.eq("created_by", session.userId);
    expenseSummaryQuery = expenseSummaryQuery.eq("created_by", session.userId);
  }

  if (from) {
    expenseListQuery = expenseListQuery.gte("expense_at", from);
    expenseSummaryQuery = expenseSummaryQuery.gte("expense_at", from);
  }
  if (to) {
    expenseListQuery = expenseListQuery.lte("expense_at", to);
    expenseSummaryQuery = expenseSummaryQuery.lte("expense_at", to);
  }
  if (mode) {
    expenseListQuery = expenseListQuery.eq("mode", mode);
    expenseSummaryQuery = expenseSummaryQuery.eq("mode", mode);
  }
  if (q) {
    const pattern = `%${q}%`;
    expenseListQuery = expenseListQuery.ilike("description", pattern);
    expenseSummaryQuery = expenseSummaryQuery.ilike("description", pattern);
  }

  const expenseFrom = (expensePage - 1) * perPage;
  expenseListQuery = expenseListQuery.range(expenseFrom, expenseFrom + perPage - 1);

  const [incomeListRes, incomeSummaryRes, expenseListRes, expenseSummaryRes] = await Promise.all([
    incomeListQuery,
    incomeSummaryQuery,
    expenseListQuery,
    expenseSummaryQuery,
  ]);

  if (incomeListRes.error || incomeSummaryRes.error || expenseListRes.error || expenseSummaryRes.error) {
    return NextResponse.json({ error: "Failed to load analytics data." }, { status: 500 });
  }

  const incomeByMode: Record<string, number> = {};
  let totalIncome = 0;
  for (const row of incomeSummaryRes.data ?? []) {
    const amt = Number(row.amount) || 0;
    const m = row.mode || "offline";
    totalIncome += amt;
    incomeByMode[m] = (incomeByMode[m] ?? 0) + amt;
  }

  const expenseByMode: Record<string, number> = {};
  let totalExpense = 0;
  for (const row of expenseSummaryRes.data ?? []) {
    const amt = Number(row.amount) || 0;
    const m = row.mode || "offline";
    totalExpense += amt;
    expenseByMode[m] = (expenseByMode[m] ?? 0) + amt;
  }

  const incomeTotalCount = incomeListRes.count ?? 0;
  const expenseTotalCount = expenseListRes.count ?? 0;
  const [incomeItems, expenseItems] = await Promise.all([
    attachEntryAuditNames(incomeListRes.data ?? []),
    attachEntryAuditNames(expenseListRes.data ?? []),
  ]);

  return NextResponse.json({
    summary: {
      totalIncome,
      totalExpense,
      netBalance: totalIncome - totalExpense,
      incomeCount: incomeTotalCount,
      expenseCount: expenseTotalCount,
      incomeByMode,
      expenseByMode,
    },
    income: {
      items: incomeItems,
      total: incomeTotalCount,
      page: incomePage,
      perPage,
      totalPages: Math.max(1, Math.ceil(incomeTotalCount / perPage)),
    },
    expenses: {
      items: expenseItems,
      total: expenseTotalCount,
      page: expensePage,
      perPage,
      totalPages: Math.max(1, Math.ceil(expenseTotalCount / perPage)),
    },
  });
}
