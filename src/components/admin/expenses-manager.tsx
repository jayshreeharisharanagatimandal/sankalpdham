"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ExpenseFormSheet, isPdfPath, type Expense } from "@/components/admin/expense-form";
import { EditIcon, OutIcon, FileIcon, PlusIcon, SearchIcon, TrashIcon } from "@/components/admin/icons";
import {
  ConfirmDialog,
  DetailRow,
  EmptyState,
  EntryRow,
  Floating,
  ListSkeleton,
  Sheet,
  Skeleton,
  formatMoney,
  groupByDay,
  uniqueRecent,
  useFmt,
  useToast,
} from "@/components/admin/simple-ui";
import { useI18n } from "@/lib/i18n/client";

type LoadResult = { expenses?: Expense[]; total?: number; error?: string };

async function fetchExpenses(): Promise<{ ok: true; items: Expense[]; total: number } | { ok: false; error: string }> {
  try {
    const res = await fetch("/api/admin/expenses");
    const json = (await res.json()) as LoadResult;
    if (!res.ok) return { ok: false, error: json.error ?? "" };
    return { ok: true, items: json.expenses ?? [], total: json.total ?? 0 };
  } catch {
    return { ok: false, error: "" };
  }
}

export function ExpensesManager({ canWrite, startAdding = false }: { canWrite: boolean; startAdding?: boolean }) {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");

  const [formOpen, setFormOpen] = useState(canWrite && startAdding);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [viewing, setViewing] = useState<Expense | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Expense | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, showToast] = useToast();
  const { t } = useI18n();
  const fmt = useFmt();

  const reload = useCallback(async () => {
    const r = await fetchExpenses();
    if (r.ok) { setExpenses(r.items); setTotal(r.total); setLoadError(""); }
    else setLoadError(r.error || "!");
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    void fetchExpenses().then((r) => {
      if (!active) return;
      if (r.ok) { setExpenses(r.items); setTotal(r.total); }
      else setLoadError(r.error || "!");
      setLoading(false);
    });
    return () => { active = false; };
  }, []);

  function openAdd() {
    setEditing(null);
    setViewing(null);
    setFormOpen(true);
  }

  function openEdit(item: Expense) {
    setEditing(item);
    setViewing(null);
    setFormOpen(true);
  }

  const closeForm = useCallback(() => setFormOpen(false), []);
  const closeView = useCallback(() => setViewing(null), []);
  const handleSaved = useCallback(
    (message: string) => {
      setFormOpen(false);
      showToast(message);
      void reload();
    },
    [reload, showToast],
  );

  async function handleDelete() {
    if (!confirmDelete) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/admin/expenses/${confirmDelete.id}`, { method: "DELETE" });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) { showToast(json.error ?? t("couldNotDelete"), "error"); return; }
      setConfirmDelete(null);
      setViewing(null);
      showToast(t("expenseDeleted"));
      await reload();
    } catch {
      showToast(t("noInternet"), "error");
    } finally {
      setDeleting(false);
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return expenses;
    return expenses.filter((x) => [x.description, String(x.amount)].some((v) => v.toLowerCase().includes(q)));
  }, [expenses, search]);

  const descriptionSuggestions = useMemo(() => uniqueRecent(expenses.map((x) => x.description)), [expenses]);
  const groups = groupByDay(filtered, (x) => x.expense_at);
  const shownTotal = filtered.reduce((s, x) => s + Number(x.amount), 0);

  return (
    <div className="s-stack">
      <div className="s-toolbar">
      <div className="s-summary s-summary-out">
        <span className="s-summary-icon"><OutIcon size={26} /></span>
        <span className="s-summary-body">
        <span className="s-summary-label">{search ? t("expensesTotalMatching") : t("expensesTotal")}</span>
        {loading ? (
          <>
            <Skeleton height={38} width={170} />
            <Skeleton height={14} width={90} />
          </>
        ) : (
          <>
            <span className="s-summary-value">{formatMoney(shownTotal)}</span>
            <span className="s-summary-sub">
              {filtered.length === 1 ? t("entry") : t("entries", { n: filtered.length })}
              {total > expenses.length ? ` ${t("latestOf", { shown: expenses.length, total })}` : ""}
            </span>
          </>
        )}
        </span>
      </div>

      {canWrite && (
        <button className="s-btn s-btn-out s-btn-big s-desktop-only" onClick={openAdd} type="button">
          <PlusIcon /> {t("addExpense")}
        </button>
      )}
      </div>

      <label className="s-search">
        <SearchIcon size={20} />
        <input
          aria-label={t("searchExpenses")}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t("searchExpenses")}
          type="search"
          value={search}
        />
      </label>

      {loadError && <p className="s-alert s-alert-error">{loadError === "!" ? t("couldNotLoad") : loadError}</p>}

      {loading ? (
        <ListSkeleton groups={2} rows={3} />
      ) : filtered.length === 0 ? (
        <EmptyState
          text={search ? t("tryDifferent") : canWrite ? t("addFirstExpense") : undefined}
          title={search ? t("nothingFound") : t("noExpenses")}
        />
      ) : (
        groups.map((g) => (
          <section className="s-group" key={g.day}>
            <h3 className="s-group-title">{fmt.day(g.day)}</h3>
            <div className="s-list">
              {g.items.map((x) => (
                <EntryRow
                  amount={Number(x.amount)}
                  key={x.id}
                  kind="out"
                  onClick={() => setViewing(x)}
                  subtitle={[fmt.mode(x.mode), x.proof_url && t("billAttached")].filter(Boolean).join(" · ")}
                  title={x.description}
                />
              ))}
            </div>
          </section>
        ))
      )}

      {canWrite && (
        <Floating>
          <button aria-label={t("addExpense")} className="s-fab s-fab-out" onClick={openAdd} type="button">
            <PlusIcon size={26} /> <span>{t("addExpense")}</span>
          </button>
        </Floating>
      )}

      {/* View one expense */}
      <Sheet
        footer={canWrite && viewing ? (
          <div className="s-row">
            <button className="s-btn s-btn-danger-soft" onClick={() => setConfirmDelete(viewing)} type="button">
              <TrashIcon size={20} /> {t("delete")}
            </button>
            <button className="s-btn s-btn-primary s-grow" onClick={() => openEdit(viewing)} type="button">
              <EditIcon size={20} /> {t("change")}
            </button>
          </div>
        ) : undefined}
        onClose={closeView}
        open={Boolean(viewing)}
        title={t("expense")}
      >
        {viewing && (
          <div className="s-stack">
            <div className="s-detail-hero">
              <span className="s-detail-amount s-out">{formatMoney(Number(viewing.amount))}</span>
              <span className="s-detail-name">{viewing.description}</span>
            </div>
            <div className="s-details">
              <DetailRow label={t("date")}>{fmt.day(viewing.expense_at)}</DetailRow>
              <DetailRow label={t("paidBy")}>{fmt.mode(viewing.mode)}</DetailRow>
            </div>
            {viewing.proof_url ? (
              isPdfPath(viewing.proof_path) ? (
                <a className="s-btn s-btn-ghost s-btn-block" href={viewing.proof_url} rel="noreferrer" target="_blank">
                  <FileIcon size={20} /> {t("openBillPdf")}
                </a>
              ) : (
                <a href={viewing.proof_url} rel="noreferrer" target="_blank">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img alt={t("billPhotoAlt")} className="s-proof-img" src={viewing.proof_url} />
                </a>
              )
            ) : (
              <p className="s-muted">{t("noBill")}</p>
            )}
          </div>
        )}
      </Sheet>

      <ExpenseFormSheet
        descriptionSuggestions={descriptionSuggestions}
        editing={editing}
        onClose={closeForm}
        onSaved={handleSaved}
        open={formOpen}
      />

      <ConfirmDialog
        busy={deleting}
        confirmLabel={t("yesDelete")}
        message={confirmDelete && t("deleteExpenseMsg", { amount: formatMoney(Number(confirmDelete.amount)), name: confirmDelete.description })}
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => void handleDelete()}
        open={Boolean(confirmDelete)}
        title={t("deleteExpenseQ")}
      />

      {toast}
    </div>
  );
}
