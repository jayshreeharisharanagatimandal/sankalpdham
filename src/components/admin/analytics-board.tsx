"use client";

import { useMemo, useState } from "react";
import {
  ChoiceChips,
  EmptyState,
  EntryRow,
  formatMoney,
  groupByDay,
  ListSkeleton,
  Skeleton,
  useFmt,
} from "@/components/admin/simple-ui";
import { FilterBar, useListFilters, type Period } from "@/components/admin/filter-bar";
import { LoadingAction } from "@/components/admin/loader";
import { useI18n } from "@/lib/i18n/client";
import { useCachedJson } from "@/lib/use-cached-json";
import type { MessageKey } from "@/lib/i18n/messages";

type DonationRow = {
  id: string;
  donor_name: string;
  amount: number;
  mode: string;
  receipt_no: string | null;
  notes: string | null;
  donated_at: string;
  created_by_name?: string;
};

type ExpenseRow = {
  id: string;
  description: string;
  amount: number;
  mode: string;
  proof_path: string | null;
  proof_url: string | null;
  expense_at: string;
  created_by_name?: string;
};

type Paged<T> = { items: T[]; total: number; page: number; perPage: number; totalPages: number };

type AnalyticsResponse = {
  summary: {
    totalIncome: number;
    totalExpense: number;
    netBalance: number;
    incomeCount: number;
    expenseCount: number;
    incomeByMode: Record<string, number>;
    expenseByMode: Record<string, number>;
  };
  income: Paged<DonationRow>;
  expenses: Paged<ExpenseRow>;
  error?: string;
};


const PER_PAGE = 20;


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

async function fetchAnalytics(params: Record<string, string>) {
  const res = await fetch(`/api/admin/analytics?${new URLSearchParams(params).toString()}`);
  const json = (await res.json()) as AnalyticsResponse;
  if (!res.ok) throw new Error(json.error ?? "");
  return json;
}

export function AnalyticsBoard() {
  const filters = useListFilters("this-month");
  const { period, from, to } = filters;
  const [tab, setTab] = useState<"in" | "out" | "book">("in");

  const [more, setMore] = useState<{ url: string; income: DonationRow[]; expenses: ExpenseRow[]; incomePage: number; expensePage: number }>(
    { url: "", income: [], expenses: [], incomePage: 1, expensePage: 1 },
  );
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState("");
  const { t, locale } = useI18n();
  const fmt = useFmt();


  const baseParams = (): Record<string, string> => {
    const p: Record<string, string> = { perPage: String(PER_PAGE) };
    if (from) p.from = from;
    if (to) p.to = to;
    Object.assign(p, filters.params);
    return p;
  };

  // First page of results. Same address as Home's "this month", so they share one cached answer.
  const firstPageUrl = (() => {
    const p: Record<string, string> = { perPage: String(PER_PAGE), incomePage: "1", expensePage: "1", ...filters.params };
    return `/api/admin/analytics?${new URLSearchParams(p).toString()}`;
  })();
  const first = useCachedJson<AnalyticsResponse>(firstPageUrl);
  const data = first.data;
  const loading = first.loading;
  const extra = more.url === firstPageUrl ? more : { url: firstPageUrl, income: [], expenses: [], incomePage: 1, expensePage: 1 };
  const income = useMemo(() => [...(data?.income.items ?? []), ...extra.income], [data, extra.income]);
  const expenses = useMemo(() => [...(data?.expenses.items ?? []), ...extra.expenses], [data, extra.expenses]);
  const error = first.error || (more.url === firstPageUrl ? moreError : "");

  async function showMore(which: "in" | "out") {
    setLoadingMore(true);
    setMoreError("");
    try {
      if (which === "in") {
        const next = extra.incomePage + 1;
        const json = await fetchAnalytics({ ...baseParams(), incomePage: String(next), expensePage: "1" });
        setMore({ ...extra, income: [...extra.income, ...json.income.items], incomePage: next });
      } else {
        const next = extra.expensePage + 1;
        const json = await fetchAnalytics({ ...baseParams(), incomePage: "1", expensePage: String(next) });
        setMore({ ...extra, expenses: [...extra.expenses, ...json.expenses.items], expensePage: next });
      }
    } catch {
      setMore({ ...extra });
      setMoreError(t("couldNotLoadMore"));
    } finally {
      setLoadingMore(false);
    }
  }

  const s = data?.summary;
  const maxSide = Math.max(s?.totalIncome ?? 0, s?.totalExpense ?? 0, 1);
  const modes = Array.from(new Set([...Object.keys(s?.incomeByMode ?? {}), ...Object.keys(s?.expenseByMode ?? {})]));

  return (
    <div className="s-stack">
      <FilterBar filters={filters} placeholder={t("searchReports")} />

      {error && <p className="s-alert s-alert-error">{error === "!" ? t("noInternet") : error}</p>}

      <h2 className="s-section-title">{periodText(period, from, to, t, fmt.day, locale)}</h2>

      {/* Big numbers */}
      <div className="s-totals">
        <div className="s-total s-total-in">
          <span className="s-total-label">{t("received")}</span>
          {loading ? <Skeleton height={30} width="75%" /> : <span className="s-total-value">{formatMoney(s?.totalIncome ?? 0)}</span>}
          <span className="s-total-sub">{t("donationsCount", { n: s?.incomeCount ?? 0 })}</span>
        </div>
        <div className="s-total s-total-out">
          <span className="s-total-label">{t("spent")}</span>
          {loading ? <Skeleton height={30} width="75%" /> : <span className="s-total-value">{formatMoney(s?.totalExpense ?? 0)}</span>}
          <span className="s-total-sub">{t("expensesCount", { n: s?.expenseCount ?? 0 })}</span>
        </div>
        <div className={`s-total s-total-bal${(s?.netBalance ?? 0) < 0 ? " negative" : ""}`}>
          <span className="s-total-label">{(s?.netBalance ?? 0) < 0 ? t("shortBy") : t("balanceLeft")}</span>
          {loading ? <Skeleton height={30} width="45%" /> : <span className="s-total-value">{formatMoney(Math.abs(s?.netBalance ?? 0))}</span>}
          <span className="s-total-sub">{t("receivedMinusSpent")}</span>
        </div>
      </div>

      {/* Simple comparison bars */}
      {loading && !s && (
        <div className="s-card s-stack-sm">
          <Skeleton height={18} width={160} />
          <Skeleton height={18} />
          <Skeleton height={18} width="80%" />
        </div>
      )}
      {s && (s.totalIncome > 0 || s.totalExpense > 0) && (
        <div className="s-card s-stack-sm">
          <h3 className="s-card-title">{t("receivedVsSpent")}</h3>
          <div className="s-bar-row">
            <span className="s-bar-label">{t("received")}</span>
            <span className="s-bar-track"><span className="s-bar s-bar-in" style={{ width: `${(s.totalIncome / maxSide) * 100}%` }} /></span>
          </div>
          <div className="s-bar-row">
            <span className="s-bar-label">{t("spent")}</span>
            <span className="s-bar-track"><span className="s-bar s-bar-out" style={{ width: `${(s.totalExpense / maxSide) * 100}%` }} /></span>
          </div>

          {modes.length > 0 && (
            <>
              <h3 className="s-card-title" style={{ marginTop: 12 }}>{t("byPaymentType")}</h3>
              <div className="s-mode-table">
                <span className="s-mode-head">{t("type")}</span>
                <span className="s-mode-head s-right">{t("received")}</span>
                <span className="s-mode-head s-right">{t("spent")}</span>
                {modes.map((m) => (
                  <ModeRow
                    key={m}
                    label={fmt.mode(m)}
                    received={s.incomeByMode[m] ?? 0}
                    spent={s.expenseByMode[m] ?? 0}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* Lists */}
      <ChoiceChips
        name={t("accountBook")}
        onChange={(v) => setTab(v as "in" | "out" | "book")}
        options={[
          { value: "in", label: t("tabDonations", { n: s?.incomeCount ?? 0 }) },
          { value: "out", label: t("tabExpenses", { n: s?.expenseCount ?? 0 }) },
          { value: "book", label: t("accountBook") },
        ]}
        value={tab}
      />

      {loading ? (
        <ListSkeleton groups={2} rows={3} />
      ) : tab === "in" ? (
        income.length === 0 ? (
          <EmptyState title={t("noDonationsPeriod")} />
        ) : (
          <>
            {groupByDay(income, (r) => r.donated_at).map((g) => (
              <section className="s-group" key={g.day}>
                <h3 className="s-group-title">{fmt.day(g.day)}</h3>
                <div className="s-list">
                  {g.items.map((r) => (
                  <EntryRow amount={Number(r.amount)} key={r.id} kind="in" subtitle={[fmt.mode(r.mode), r.created_by_name].filter(Boolean).join(" · ")} title={r.donor_name} />
                  ))}
                </div>
              </section>
            ))}
            {income.length < (data?.income.total ?? 0) && (
              <button className="s-btn s-btn-ghost s-btn-block" disabled={loadingMore} onClick={() => void showMore("in")} type="button">
                <LoadingAction loading={loadingMore}>{loadingMore ? t("loading") : t("showMore")}</LoadingAction>
              </button>
            )}
          </>
        )
      ) : tab === "out" ? (
        expenses.length === 0 ? (
          <EmptyState title={t("noExpensesPeriod")} />
        ) : (
          <>
            {groupByDay(expenses, (r) => r.expense_at).map((g) => (
              <section className="s-group" key={g.day}>
                <h3 className="s-group-title">{fmt.day(g.day)}</h3>
                <div className="s-list">
                  {g.items.map((r) => (
                  <EntryRow amount={Number(r.amount)} key={r.id} kind="out" subtitle={[fmt.mode(r.mode), r.created_by_name].filter(Boolean).join(" · ")} title={r.description} />
                  ))}
                </div>
              </section>
            ))}
            {expenses.length < (data?.expenses.total ?? 0) && (
              <button className="s-btn s-btn-ghost s-btn-block" disabled={loadingMore} onClick={() => void showMore("out")} type="button">
                <LoadingAction loading={loadingMore}>{loadingMore ? t("loading") : t("showMore")}</LoadingAction>
              </button>
            )}
          </>
        )
      ) : (
        <AccountBook expenses={expenses} income={income} summary={s} />
      )}
    </div>
  );
}

function ModeRow({ label, received, spent }: { label: string; received: number; spent: number }) {
  return (
    <>
      <span className="s-mode-name">{label}</span>
      <span className="s-right s-in">{received ? formatMoney(received) : "—"}</span>
      <span className="s-right s-out">{spent ? formatMoney(spent) : "—"}</span>
    </>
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
  const shortDate = fmt.shortDay;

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
                <td>{a ? shortDate(a.donated_at) : ""}</td>
                <td>{a?.donor_name ?? ""}</td>
                <td className="ledger-amt ledger-divider s-in">{a ? formatMoney(Number(a.amount)) : ""}</td>
                <td>{b ? shortDate(b.expense_at) : ""}</td>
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
