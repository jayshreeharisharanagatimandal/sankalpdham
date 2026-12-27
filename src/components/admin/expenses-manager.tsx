"use client";

import { useCallback, useMemo, useState } from "react";
import { ExpenseFormSheet, isPdfPath, type Expense } from "@/components/admin/expense-form";
import { EditIcon, OutIcon, PdfIcon, PlusIcon, TrashIcon } from "@/components/admin/icons";
import {
  ConfirmDialog,
  DetailRow,
  EmptyState,
  EntryRow,
  Floating,
  HistoryRows,
  ListSkeleton,
  ResultDialog,
  Sheet,
  Skeleton,
  formatMoney,
  groupByDay,
  uniqueRecent,
  useFmt,
  useToast,
} from "@/components/admin/simple-ui";
import { FilterBar, useListFilters } from "@/components/admin/filter-bar";
import { useFolders } from "@/components/admin/folder-select";
import { NO_FOLDER } from "@/lib/folder-name";
import { useI18n } from "@/lib/i18n/client";
import { revalidateMatching, useCachedJson } from "@/lib/use-cached-json";

type LoadResult = { expenses?: Expense[]; total?: number; totalAmount?: number; error?: string };

const LIST_URL = "/api/admin/expenses";

/** After saving: refresh this list and anything else showing money (Home, Reports). */
const refreshLists = () => revalidateMatching("/api/admin/analytics", "/api/admin/folders", LIST_URL);

export function ExpensesManager({ canWrite, startAdding = false }: { canWrite: boolean; startAdding?: boolean }) {
  const filters = useListFilters("all");
  const listUrl = Object.keys(filters.params).length ? `${LIST_URL}?${new URLSearchParams(filters.params)}` : LIST_URL;
  const { data, loading, error: loadError } = useCachedJson<LoadResult>(listUrl);
  const expenses = useMemo(() => data?.expenses ?? [], [data]);
  const total = data?.total ?? 0;

  const [formOpen, setFormOpen] = useState(canWrite && startAdding);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [viewing, setViewing] = useState<Expense | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Expense | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [saveResult, setSaveResult] = useState<{ kind: "success" | "error"; message: string } | null>(null);
  const [toast, showToast] = useToast();
  const { t } = useI18n();
  const fmt = useFmt();
  const { folderName } = useFolders();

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
  const handleSaved = useCallback((message: string) => {
    setFormOpen(false);
    setSaveResult({ kind: "success", message });
    refreshLists();
  }, []);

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
      refreshLists();
    } catch {
      showToast(t("noInternet"), "error");
    } finally {
      setDeleting(false);
    }
  }

  const descriptionSuggestions = useMemo(() => uniqueRecent(expenses.map((x) => x.description)), [expenses]);
  const groups = groupByDay(expenses, (x) => x.expense_at);

  return (
    <div className="s-stack">
      <div className="s-toolbar">
        <div className="s-summary s-summary-out">
          <span className="s-summary-icon"><OutIcon size={26} /></span>
          <span className="s-summary-body">
            <span className="s-summary-label">{filters.active ? t("expensesTotalMatching") : t("allExpensesTotal")}</span>
            {loading ? (
              <>
                <Skeleton height={38} width={170} />
                <Skeleton height={14} width={90} />
              </>
            ) : (
              <>
                <span className="s-summary-value">{formatMoney(data?.totalAmount ?? 0)}</span>
                <span className="s-summary-sub">
                  {total === 1 ? t("entry") : t("entries", { n: total })}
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

      <FilterBar filters={filters} placeholder={t("searchExpenses")} />

      {loadError && <p className="s-alert s-alert-error">{loadError === "!" ? t("couldNotLoad") : loadError}</p>}

      {loading ? (
        <ListSkeleton groups={2} rows={3} />
      ) : expenses.length === 0 ? (
        <EmptyState
          text={filters.active ? t("tryDifferent") : canWrite ? t("addFirstExpense") : undefined}
          title={filters.active ? t("nothingFound") : t("noExpenses")}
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
                  subtitle={[folderName(x.folder_id), fmt.mode(x.mode), x.proof_url && t("billAttached"), x.created_by_name].filter(Boolean).join(" · ")}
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
              <DetailRow label={t("date")}>{fmt.dayWithDate(viewing.expense_at)}</DetailRow>
              <DetailRow label={t("folderLabel")}>{folderName(viewing.folder_id) ?? t("noFolder")}</DetailRow>
              <DetailRow label={t("paidBy")}>{fmt.mode(viewing.mode)}</DetailRow>
              <HistoryRows entry={viewing} />
            </div>
            {viewing.proof_url ? (
              isPdfPath(viewing.proof_path) ? (
                <a className="s-btn s-btn-ghost s-btn-block" href={viewing.proof_url} rel="noreferrer" target="_blank">
                  <PdfIcon size={20} /> {t("openBillPdf")}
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
        folderId={filters.folder && filters.folder !== NO_FOLDER ? filters.folder : null}
        onClose={closeForm}
        onSaveFailed={(message) => setSaveResult({ kind: "error", message })}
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
      {saveResult && <ResultDialog kind={saveResult.kind} message={saveResult.message} onClose={() => setSaveResult(null)} />}
    </div>
  );
}
