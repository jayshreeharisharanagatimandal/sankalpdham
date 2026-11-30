"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { DonationFormSheet } from "@/components/admin/donation-form";
import { ExpenseFormSheet } from "@/components/admin/expense-form";
import { ChartIcon, ChevronRightIcon, InIcon, OutIcon } from "@/components/admin/icons";
import {
  EmptyState,
  EntryRow,
  ListSkeleton,
  Skeleton,
  formatMoney,
  localISO,
  uniqueRecent,
  useFmt,
  useToast,
} from "@/components/admin/simple-ui";
import { useI18n } from "@/lib/i18n/client";

type Summary = { totalIncome: number; totalExpense: number; netBalance: number };
type Recent = { id: string; kind: "in" | "out"; title: string; amount: number; date: string; created: string; mode: string };

type Perms = {
  addDonation: boolean;
  addExpense: boolean;
  viewDonations: boolean;
  viewExpenses: boolean;
  viewReports: boolean;
};

type HomeData = {
  summary: Summary | null;
  recent: Recent[];
  donorNames: string[];
  expenseNames: string[];
};

async function loadHome(perms: Perms): Promise<HomeData> {
  const now = new Date();
  const result: HomeData = { summary: null, recent: [], donorNames: [], expenseNames: [] };
  const tasks: Promise<void>[] = [];

  if (perms.viewReports) {
    const p = new URLSearchParams({
      from: localISO(new Date(now.getFullYear(), now.getMonth(), 1)),
      to: localISO(new Date(now.getFullYear(), now.getMonth() + 1, 0)),
      perPage: "5",
    });
    tasks.push(
      fetch(`/api/admin/analytics?${p}`).then(async (r) => {
        if (r.ok) result.summary = ((await r.json()) as { summary: Summary }).summary;
      }),
    );
  }
  if (perms.viewDonations) {
    tasks.push(
      fetch("/api/admin/donations").then(async (r) => {
        if (!r.ok) return;
        const j = (await r.json()) as { donations: { id: string; donor_name: string; amount: number; donated_at: string; created_at: string; mode: string }[] };
        result.donorNames = uniqueRecent(j.donations.map((d) => d.donor_name));
        for (const d of j.donations.slice(0, 5)) {
          result.recent.push({ id: d.id, kind: "in", title: d.donor_name, amount: Number(d.amount), date: d.donated_at, created: d.created_at, mode: d.mode });
        }
      }),
    );
  }
  if (perms.viewExpenses) {
    tasks.push(
      fetch("/api/admin/expenses").then(async (r) => {
        if (!r.ok) return;
        const j = (await r.json()) as { expenses: { id: string; description: string; amount: number; expense_at: string; created_at: string; mode: string }[] };
        result.expenseNames = uniqueRecent(j.expenses.map((x) => x.description));
        for (const x of j.expenses.slice(0, 5)) {
          result.recent.push({ id: x.id, kind: "out", title: x.description, amount: Number(x.amount), date: x.expense_at, created: x.created_at, mode: x.mode });
        }
      }),
    );
  }
  await Promise.all(tasks);
  result.recent.sort((a, b) => (b.date + b.created).localeCompare(a.date + a.created));
  result.recent = result.recent.slice(0, 6);
  return result;
}

export function HomeBoard({ perms }: { perms: Perms }) {
  const [data, setData] = useState<HomeData | null>(null);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState<"donation" | "expense" | null>(null);
  const [toast, showToast] = useToast();
  const { t, locale } = useI18n();
  const fmt = useFmt();

  const refresh = useCallback(async () => {
    try {
      setData(await loadHome(perms));
      setError("");
    } catch {
      setError(t("noInternet"));
    }
  }, [perms, t]);

  useEffect(() => {
    let active = true;
    loadHome(perms)
      .then((d) => { if (active) setData(d); })
      .catch(() => { if (active) setError(t("noInternet")); });
    return () => { active = false; };
  }, [perms, t]);

  const closeForm = useCallback(() => setAdding(null), []);
  const handleSaved = useCallback(
    (message: string) => {
      setAdding(null);
      showToast(message);
      void refresh();
    },
    [refresh, showToast],
  );

  const monthName = new Intl.DateTimeFormat(locale, { month: "long" }).format(new Date());
  const s = data?.summary;

  return (
    <div className="s-stack">
      {(perms.addDonation || perms.addExpense) && (
        <div className="s-actions">
          {perms.addDonation && (
            <button className="s-action s-action-in" onClick={() => setAdding("donation")} type="button">
              <span className="s-action-icon"><InIcon size={30} /></span>
              <span className="s-action-text">
                <strong>{t("addDonation")}</strong>
                <small>{t("moneyReceived")}</small>
              </span>
            </button>
          )}
          {perms.addExpense && (
            <button className="s-action s-action-out" onClick={() => setAdding("expense")} type="button">
              <span className="s-action-icon"><OutIcon size={30} /></span>
              <span className="s-action-text">
                <strong>{t("addExpense")}</strong>
                <small>{t("moneySpent")}</small>
              </span>
            </button>
          )}
        </div>
      )}

      {perms.viewReports && (
        <Link className="s-card s-month" href="/admin/analytics">
          <div className="s-month-head">
            <span className="s-card-title">{t("monthSoFar", { month: monthName })}</span>
            <span className="s-month-link"><ChartIcon size={18} /> {t("nav.reports")} <ChevronRightIcon size={18} /></span>
          </div>
          <div className="s-month-grid">
            <div>
              <span className="s-month-label">{t("received")}</span>
              {s ? <span className="s-month-value s-in">{formatMoney(s.totalIncome)}</span> : <Skeleton height={24} width="80%" />}
            </div>
            <div>
              <span className="s-month-label">{t("spent")}</span>
              {s ? <span className="s-month-value s-out">{formatMoney(s.totalExpense)}</span> : <Skeleton height={24} width="80%" />}
            </div>
            <div>
              <span className="s-month-label">{t("balance")}</span>
              {s ? <span className="s-month-value">{formatMoney(s.netBalance)}</span> : <Skeleton height={24} width="80%" />}
            </div>
          </div>
        </Link>
      )}

      {error && <p className="s-alert s-alert-error">{error === "!" ? t("noInternet") : error}</p>}

      {(perms.viewDonations || perms.viewExpenses) && (
        <section className="s-stack-sm">
          <h2 className="s-section-title">{t("latestEntries")}</h2>
          {data === null ? (
            <ListSkeleton rows={4} />
          ) : data.recent.length === 0 ? (
            <EmptyState text={t("useButtons")} title={t("nothingYet")} />
          ) : (
            <div className="s-list">
              {data.recent.map((r) => (
                <EntryRow
                  amount={r.amount}
                  href={r.kind === "in" ? "/admin/donations" : "/admin/expenses"}
                  key={`${r.kind}-${r.id}`}
                  kind={r.kind}
                  subtitle={`${fmt.day(r.date)} · ${fmt.mode(r.mode)}`}
                  title={r.title}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {perms.addDonation && (
        <DonationFormSheet
          editing={null}
          nameSuggestions={data?.donorNames}
          onClose={closeForm}
          onSaved={handleSaved}
          open={adding === "donation"}
        />
      )}
      {perms.addExpense && (
        <ExpenseFormSheet
          descriptionSuggestions={data?.expenseNames}
          editing={null}
          onClose={closeForm}
          onSaved={handleSaved}
          open={adding === "expense"}
        />
      )}

      {toast}
    </div>
  );
}
