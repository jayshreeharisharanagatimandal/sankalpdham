"use client";

import { useMemo, useState } from "react";
import {
  EmptyState,
  formatMoney,
  ListSkeleton,
  Skeleton,
  useFmt,
} from "@/components/admin/simple-ui";
import { BalanceIcon, InIcon, OutIcon } from "@/components/admin/icons";
import type { Donation } from "@/components/admin/donation-form";
import type { Expense } from "@/components/admin/expense-form";
import { FilterBar, useListFilters, type Period } from "@/components/admin/filter-bar";
import { reportUrl } from "@/components/admin/report-url";
import { useI18n } from "@/lib/i18n/client";
import { useCachedJson } from "@/lib/use-cached-json";
import type { MessageKey } from "@/lib/i18n/messages";

type DonationRow = Pick<Donation, "id" | "donor_name" | "amount" | "donated_at">;
type ExpenseRow = Pick<Expense, "id" | "description" | "amount" | "expense_at">;

type Paged<T> = { items: T[]; total: number };

type AnalyticsResponse = {
  summary: {
    totalIncome: number;
    totalExpense: number;
    netBalance: number;
    incomeCount: number;
    expenseCount: number;
  };
  income: Paged<DonationRow>;
  expenses: Paged<ExpenseRow>;
  error?: string;
};

function periodText(
  period: Period,
  from: string,
  to: string,
  t: (k: MessageKey, p?: Record<string, string | number>) => string,
  day: (iso: string) => string,
  locale: string,
) {
  if (period === "this-month" || period === "last-month") {
    const [yy, mm] = from.split("-").map(Number);
    return new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(new Date(yy, mm - 1, 1));
  }
  if (period === "this-year") return t("yearN", { y: from.slice(0, 4) });
  if (period === "all") return t("allTime");
  if (from && to) return `${day(from)} – ${day(to)}`;
  if (from) return t("fromDate", { d: day(from) });
  if (to) return t("upTo", { d: day(to) });
  return t("allTime");
}

async function fetchAnalytics(url: string) {
  const res = await fetch(url);
  const json = (await res.json()) as AnalyticsResponse;
  if (!res.ok) throw new Error(json.error ?? "");
  return json;
}

export function AnalyticsBoard() {
  const filters = useListFilters("this-month");
  const { period, from, to } = filters;

  /** Pages after the first, kept only while the filters stay the same. */
  const [more, setMore] = useState<{ url: string; page: number; income: DonationRow[]; expenses: ExpenseRow[] }>({ url: "", page: 1, income: [], expenses: [] });
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState("");
  const { t, locale } = useI18n();
  const fmt = useFmt();

  const firstPageUrl = reportUrl(filters.params);
  const first = useCachedJson<AnalyticsResponse>(firstPageUrl);
  const data = first.data;
  const loading = first.loading;
  const extra = more.url === firstPageUrl ? more : { url: firstPageUrl, page: 1, income: [], expenses: [] };
  const income = useMemo(() => [...(data?.income.items ?? []), ...extra.income], [data, extra.income]);
  const expenses = useMemo(() => [...(data?.expenses.items ?? []), ...extra.expenses], [data, extra.expenses]);
  const error = first.error || (more.url === firstPageUrl ? moreError : "");

  const hasMore = income.length < (data?.income.total ?? 0) || expenses.length < (data?.expenses.total ?? 0);

  async function showMore() {
    setLoadingMore(true);
    setMoreError("");
    try {
      const page = extra.page + 1;
      const json = await fetchAnalytics(reportUrl(filters.params, page));
      setMore({ url: firstPageUrl, page, income: [...extra.income, ...json.income.items], expenses: [...extra.expenses, ...json.expenses.items] });
    } catch {
      setMore(extra);
      setMoreError(t("couldNotLoadMore"));
    } finally {
      setLoadingMore(false);
    }
  }

  const s = data?.summary;

  return (
    <div className="s-stack">
      <FilterBar filters={filters} placeholder={t("searchReports")} />

      {error && <p className="s-alert s-alert-error">{error === "!" ? t("noInternet") : error}</p>}

      <h2 className="s-section-title">{periodText(period, from, to, t, fmt.day, locale)}</h2>

      {/* Big numbers */}
      <div className="s-totals">
        <div className="s-total s-total-in">
          <span className="s-total-label"><InIcon size={20} /> {t("received")}</span>
          {loading ? <Skeleton height={30} width="75%" /> : <span className="s-total-value">{formatMoney(s?.totalIncome ?? 0)}</span>}
          <span className="s-total-sub">{t("donationsCount", { n: s?.incomeCount ?? 0 })}</span>
        </div>
        <div className="s-total s-total-out">
          <span className="s-total-label"><OutIcon size={20} /> {t("spent")}</span>
          {loading ? <Skeleton height={30} width="75%" /> : <span className="s-total-value">{formatMoney(s?.totalExpense ?? 0)}</span>}
          <span className="s-total-sub">{t("expensesCount", { n: s?.expenseCount ?? 0 })}</span>
        </div>
        <div className={`s-total s-total-bal${(s?.netBalance ?? 0) < 0 ? " negative" : ""}`}>
          <span className="s-total-label"><BalanceIcon size={20} /> {(s?.netBalance ?? 0) < 0 ? t("shortBy") : t("balanceLeft")}</span>
          {loading ? <Skeleton height={30} width="45%" /> : <span className="s-total-value">{formatMoney(Math.abs(s?.netBalance ?? 0))}</span>}
          <span className="s-total-sub">{t("receivedMinusSpent")}</span>
        </div>
      </div>

      <h2 className="s-section-title">{t("accountBook")}</h2>
      {loading ? <ListSkeleton rows={4} /> : <AccountBook expenses={expenses} income={income} summary={s} />}
      {hasMore && (
        <button className="s-btn s-btn-ghost s-btn-block" disabled={loadingMore} onClick={() => void showMore()} type="button">
          {loadingMore ? t("loading") : t("showMore")}
        </button>
      )}
    </div>
  );
}

/** Traditional two-column cash book: donations on the left, expenses on the right. */
function AccountBook({
  income,
  expenses,
  summary,
}: {
  income: DonationRow[];
  expenses: ExpenseRow[];
  summary: AnalyticsResponse["summary"] | undefined;
}) {
  const { t } = useI18n();
  const fmt = useFmt();
  const rows = Math.max(income.length, expenses.length);
  if (rows === 0) return <EmptyState title={t("nothingPeriod")} />;

  return (
    <div className="s-card s-book-wrap">
      <table className="ledger-table">
        <thead>
          <tr>
            <th className="ledger-side-head-income ledger-divider" colSpan={3}>{t("receivedDonations")}</th>
            <th className="ledger-side-head-expense" colSpan={3}>{t("spentExpenses")}</th>
          </tr>
          <tr>
            <th>{t("date")}</th><th>{t("details")}</th><th className="ledger-divider" style={{ textAlign: "right" }}>{t("amount")}</th>
            <th>{t("date")}</th><th>{t("details")}</th><th style={{ textAlign: "right" }}>{t("amount")}</th>
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }).map((_, i) => {
            const a = income[i];
            const b = expenses[i];
            return (
              <tr key={i}>
                <td>{a ? fmt.shortDay(a.donated_at) : ""}</td>
                <td>{a?.donor_name ?? ""}</td>
                <td className="ledger-amt ledger-divider s-in">{a ? formatMoney(Number(a.amount)) : ""}</td>
                <td>{b ? fmt.shortDay(b.expense_at) : ""}</td>
                <td>{b?.description ?? ""}</td>
                <td className="ledger-amt s-out">{b ? formatMoney(Number(b.amount)) : ""}</td>
              </tr>
            );
          })}
          {summary && (
            <tr className="ledger-total-row">
              <td colSpan={2}>{t("totalReceived")}</td>
              <td className="ledger-amt ledger-divider s-in">{formatMoney(summary.totalIncome)}</td>
              <td colSpan={2}>{t("totalSpent")}</td>
              <td className="ledger-amt s-out">{formatMoney(summary.totalExpense)}</td>
            </tr>
          )}
          {summary && (
            <tr className="ledger-balance-row">
              <td colSpan={5}>{summary.netBalance < 0 ? t("shortBy") : t("balanceLeft")}</td>
              <td className={`ledger-amt ${summary.netBalance < 0 ? "s-out" : "s-in"}`}>{formatMoney(Math.abs(summary.netBalance))}</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
