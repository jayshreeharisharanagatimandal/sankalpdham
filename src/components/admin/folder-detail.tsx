"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { DonationFormSheet, type Donation } from "@/components/admin/donation-form";
import { ExpenseFormSheet, isPdfPath, type Expense } from "@/components/admin/expense-form";
import { FolderFormSheet, type Folder } from "@/components/admin/folder-form";
import { BackIcon, EditIcon, FolderIcon, InIcon, OutIcon, TrashIcon } from "@/components/admin/icons";
import {
  ChoiceChips,
  ConfirmDialog,
  DetailRow,
  EmptyState,
  EntryRow,
  HistoryRows,
  ListSkeleton,
  ResultDialog,
  Sheet,
  Skeleton,
  formatMoney,
  uniqueRecent,
  useFmt,
  useToast,
} from "@/components/admin/simple-ui";
import { NO_FOLDER, pickFolderName } from "@/lib/folder-name";
import { useI18n } from "@/lib/i18n/client";
import { revalidateMatching, useCachedJson } from "@/lib/use-cached-json";

type FolderResponse = {
  /** Null for the entries without a folder. */
  folder: Folder | null;
  donations: Donation[];
  expenses: Expense[];
  summary: {
    totalIncome: number;
    totalExpense: number;
    netBalance: number;
    incomeCount: number;
    expenseCount: number;
  };
};

type CombinedItem =
  | { kind: "in"; id: string; date: string; created: string; title: string; amount: number; mode: string; raw: Donation }
  | { kind: "out"; id: string; date: string; created: string; title: string; amount: number; mode: string; raw: Expense };

/** Rows drawn before "Show more", so a folder with years of entries still opens quickly. */
const ROWS_AT_ONCE = 50;

export function FolderDetail({
  folderId,
  perms,
}: {
  folderId: string;
  perms: {
    addDonation: boolean;
    addExpense: boolean;
    manageFolders: boolean;
  };
}) {
  const router = useRouter();
  const { t, lang } = useI18n();
  const fmt = useFmt();
  const [toast, showToast] = useToast();

  const folderQ = useCachedJson<FolderResponse>(`/api/admin/folders/${folderId}`);
  const folder = folderQ.data?.folder;
  const summary = folderQ.data?.summary;

  const [shown, setShown] = useState(ROWS_AT_ONCE);
  const [filter, setFilter] = useState<"all" | "in" | "out">("all");
  const [adding, setAdding] = useState<"donation" | "expense" | null>(null);
  const [editingDonation, setEditingDonation] = useState<Donation | null>(null);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [viewing, setViewing] = useState<CombinedItem | null>(null);
  const [confirmDeleteEntry, setConfirmDeleteEntry] = useState<CombinedItem | null>(null);
  const [deletingEntry, setDeletingEntry] = useState(false);
  const [saveResult, setSaveResult] = useState<{ kind: "success" | "error"; message: string } | null>(null);

  const [renaming, setRenaming] = useState(false);
  const [confirmDeleteFolder, setConfirmDeleteFolder] = useState(false);
  const [deletingFolder, setDeletingFolder] = useState(false);

  const items = useMemo<CombinedItem[]>(() => {
    const donations = folderQ.data?.donations ?? [];
    const expenses = folderQ.data?.expenses ?? [];
    const list: CombinedItem[] = [
      ...donations.map((d) => ({
        kind: "in" as const,
        id: d.id,
        date: d.donated_at,
        created: d.created_at,
        title: d.donor_name,
        amount: Number(d.amount),
        mode: d.mode,
        raw: d,
      })),
      ...expenses.map((x) => ({
        kind: "out" as const,
        id: x.id,
        date: x.expense_at,
        created: x.created_at,
        title: x.description,
        amount: Number(x.amount),
        mode: x.mode,
        raw: x,
      })),
    ];
    list.sort((a, b) => (b.date + b.created).localeCompare(a.date + a.created));
    return filter === "all" ? list : list.filter((i) => i.kind === filter);
  }, [folderQ.data, filter]);

  const donorSuggestions = useMemo(
    () => uniqueRecent((folderQ.data?.donations ?? []).map((d) => d.donor_name)),
    [folderQ.data],
  );
  const expenseSuggestions = useMemo(
    () => uniqueRecent((folderQ.data?.expenses ?? []).map((x) => x.description)),
    [folderQ.data],
  );

  const closeForms = useCallback(() => {
    setAdding(null);
    setEditingDonation(null);
    setEditingExpense(null);
  }, []);

  const closeRename = useCallback(() => setRenaming(false), []);
  const closeView = useCallback(() => setViewing(null), []);

  const handleSaved = useCallback(
    (msg: string) => {
      closeForms();
      setViewing(null);
      setSaveResult({ kind: "success", message: msg });
      revalidateMatching("/api/admin/");
    },
    [closeForms],
  );

  async function handleDeleteEntry() {
    if (!confirmDeleteEntry) return;
    setDeletingEntry(true);
    try {
      const endpoint =
        confirmDeleteEntry.kind === "in"
          ? `/api/admin/donations/${confirmDeleteEntry.id}`
          : `/api/admin/expenses/${confirmDeleteEntry.id}`;
      const res = await fetch(endpoint, { method: "DELETE" });
      if (!res.ok) {
        showToast(t("couldNotDelete"), "error");
        return;
      }
      const wasDonation = confirmDeleteEntry.kind === "in";
      setConfirmDeleteEntry(null);
      setViewing(null);
      showToast(wasDonation ? t("donationDeleted") : t("expenseDeleted"));
      revalidateMatching("/api/admin/");
    } catch {
      showToast(t("noInternet"), "error");
    } finally {
      setDeletingEntry(false);
    }
  }

  async function handleDeleteFolder() {
    setDeletingFolder(true);
    try {
      const res = await fetch(`/api/admin/folders/${folderId}`, { method: "DELETE" });
      if (!res.ok) {
        showToast(t("couldNotDelete"), "error");
        return;
      }
      revalidateMatching("/api/admin/");
      router.replace("/admin/folders");
      router.refresh();
    } catch {
      showToast(t("noInternet"), "error");
    } finally {
      setDeletingFolder(false);
    }
  }

  const isGeneral = folderId === NO_FOLDER;
  const displayName = isGeneral ? t("noFolder") : folder ? pickFolderName(folder, lang) : "";
  const formFolderId = isGeneral ? null : folderId;

  return (
    <div className="s-stack">
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
        <Link className="s-btn s-btn-soft" href="/admin/folders">
          <BackIcon size={18} /> {t("allFolders")}
        </Link>
        {perms.manageFolders && folder && (
          <div style={{ display: "flex", gap: 8 }}>
            <button className="s-btn s-btn-soft" onClick={() => setRenaming(true)} type="button">
              <EditIcon size={20} /> {t("renameFolder")}
            </button>
            <button className="s-btn s-btn-danger-soft" onClick={() => setConfirmDeleteFolder(true)} type="button">
              <TrashIcon size={20} /> {t("deleteFolder")}
            </button>
          </div>
        )}
      </div>

      {/* Big, clear Folder Header Card */}
      {displayName ? (
        <div
          className="s-card"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 16,
            padding: "18px 20px",
          }}
        >
          <span
            className="s-entry-avatar"
            style={{ width: 52, height: 52, flexShrink: 0 }}
          >
            <FolderIcon size={28} />
          </span>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div
              style={{
                fontSize: 12,
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: "0.06em",
                color: "var(--muted)",
                marginBottom: 4,
              }}
            >
              {t("folderLabel")}
            </div>
            <h1
              style={{
                margin: 0,
                fontSize: "clamp(24px, 5vw, 32px)",
                fontWeight: 800,
                lineHeight: 1.2,
                wordBreak: "break-word",
              }}
            >
              {displayName}
            </h1>
            {(isGeneral || folder?.description) && (
              <p className="s-muted" style={{ marginTop: 6, marginBottom: 0 }}>
                {isGeneral ? t("noFolderSub") : folder?.description}
              </p>
            )}
          </div>
        </div>
      ) : folderQ.loading ? (
        <Skeleton height={86} width="100%" />
      ) : null}

      {/* Two big buttons: Add Income & Add Expense */}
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

      {/* Folder report summary */}
      <div className="s-card s-month">
        <div className="s-month-head">
          <span className="s-card-title">{t("folderReport")}</span>
        </div>
        <div className="s-month-grid">
          <div>
            <span className="s-month-label">{t("received")}</span>
            {summary ? <span className="s-month-value s-in">{formatMoney(summary.totalIncome)}</span> : <Skeleton height={24} width="80%" />}
          </div>
          <div>
            <span className="s-month-label">{t("spent")}</span>
            {summary ? <span className="s-month-value s-out">{formatMoney(summary.totalExpense)}</span> : <Skeleton height={24} width="80%" />}
          </div>
          <div>
            <span className="s-month-label">{t("balance")}</span>
            {summary ? <span className="s-month-value">{formatMoney(summary.netBalance)}</span> : <Skeleton height={24} width="80%" />}
          </div>
        </div>
      </div>

      {folderQ.error && (
        <p className="s-alert s-alert-error">{folderQ.error === "!" ? t("noInternet") : folderQ.error}</p>
      )}

      {/* Filter + entries list */}
      <section className="s-stack-sm">
        <ChoiceChips
          name={t("folderReport")}
          onChange={(v) => setFilter(v as "all" | "in" | "out")}
          options={[
            { value: "all", label: t("allEntries") },
            { value: "in", label: t("incomeOnly") },
            { value: "out", label: t("expenseOnly") },
          ]}
          value={filter}
        />

        {folderQ.loading ? (
          <ListSkeleton rows={4} />
        ) : items.length === 0 ? (
          <EmptyState text={t("useButtons")} title={t("nothingYet")} />
        ) : (
          <div className="s-list">
            {items.slice(0, shown).map((r) => (
              <EntryRow
                amount={r.amount}
                key={`${r.kind}-${r.id}`}
                kind={r.kind}
                onClick={() => setViewing(r)}
                subtitle={[fmt.day(r.date), fmt.mode(r.mode), r.raw.created_by_name].filter(Boolean).join(" · ")}
                title={r.title}
              />
            ))}
          </div>
        )}
        {items.length > shown && (
          <button className="s-btn s-btn-ghost s-btn-block" onClick={() => setShown((n) => n + ROWS_AT_ONCE)} type="button">
            {t("showMore")}
          </button>
        )}
      </section>

      {/* View entry sheet */}
      <Sheet onClose={closeView} open={Boolean(viewing)} title={viewing?.title ?? ""}>
        {viewing && (
          <div className="s-stack">
            <div className="s-details">
              <DetailRow label={t("amount")}>
                <span className={viewing.kind === "in" ? "s-in" : "s-out"} style={{ fontWeight: 700 }}>
                  {viewing.kind === "in" ? "+" : "−"} {formatMoney(viewing.amount)}
                </span>
              </DetailRow>
              <DetailRow label={t("date")}>{fmt.dayWithDate(viewing.date)}</DetailRow>
              <DetailRow label={t("howPaid")}>{fmt.mode(viewing.mode)}</DetailRow>
              <HistoryRows entry={viewing.raw} />
              {viewing.kind === "in" && viewing.raw.receipt_no && (
                <DetailRow label={t("receiptNo")}>{viewing.raw.receipt_no}</DetailRow>
              )}
              {viewing.kind === "in" && viewing.raw.notes && (
                <DetailRow label={t("note")}>{viewing.raw.notes}</DetailRow>
              )}
              {viewing.kind === "out" && viewing.raw.proof_url && (
                <DetailRow label={t("billPhoto")}>
                  {!isPdfPath(viewing.raw.proof_path) ? (
                    <a href={viewing.raw.proof_url} rel="noreferrer" target="_blank">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        alt="Proof"
                        src={viewing.raw.proof_url}
                        style={{ maxWidth: 200, maxHeight: 200, borderRadius: 8, border: "1px solid var(--border)" }}
                      />
                    </a>
                  ) : (
                    <a className="s-link" href={viewing.raw.proof_url} rel="noreferrer" target="_blank">
                      {t("billPhoto")} (PDF)
                    </a>
                  )}
                </DetailRow>
              )}
            </div>

            {((viewing.kind === "in" && perms.addDonation) || (viewing.kind === "out" && perms.addExpense)) && (
              <div style={{ display: "flex", gap: 10 }}>
                <button
                  className="s-btn s-btn-soft"
                  onClick={() => {
                    if (viewing.kind === "in") setEditingDonation(viewing.raw);
                    else setEditingExpense(viewing.raw);
                  }}
                  style={{ flex: 1 }}
                  type="button"
                >
                  {t("change")}
                </button>
                <button
                  className="s-btn s-btn-danger-soft"
                  onClick={() => setConfirmDeleteEntry(viewing)}
                  style={{ flex: 1 }}
                  type="button"
                >
                  {t("remove")}
                </button>
              </div>
            )}
          </div>
        )}
      </Sheet>

      {/* Add / Edit Donation */}
      {perms.addDonation && (
        <DonationFormSheet
          editing={editingDonation}
          folderId={formFolderId}
          nameSuggestions={donorSuggestions}
          onClose={closeForms}
          onSaveFailed={(message) => setSaveResult({ kind: "error", message })}
          onSaved={handleSaved}
          open={adding === "donation" || Boolean(editingDonation)}
        />
      )}

      {/* Add / Edit Expense */}
      {perms.addExpense && (
        <ExpenseFormSheet
          descriptionSuggestions={expenseSuggestions}
          editing={editingExpense}
          folderId={formFolderId}
          onClose={closeForms}
          onSaveFailed={(message) => setSaveResult({ kind: "error", message })}
          onSaved={handleSaved}
          open={adding === "expense" || Boolean(editingExpense)}
        />
      )}

      {folder && (
        <FolderFormSheet
          editing={folder}
          onClose={closeRename}
          onSaved={() => {
            setRenaming(false);
            showToast(t("folderUpdated"));
            revalidateMatching("/api/admin/folders");
          }}
          open={renaming}
        />
      )}

      {/* Confirm delete entry */}
      <ConfirmDialog
        busy={deletingEntry}
        busyLabel={t("deleting")}
        confirmLabel={t("yesDelete")}
        message={confirmDeleteEntry?.title}
        onCancel={() => setConfirmDeleteEntry(null)}
        onConfirm={handleDeleteEntry}
        open={Boolean(confirmDeleteEntry)}
        title={confirmDeleteEntry?.kind === "in" ? t("deleteDonationQ") : t("deleteExpenseQ")}
      />

      {/* Confirm delete folder */}
      <ConfirmDialog
        busy={deletingFolder}
        busyLabel={t("deleting")}
        confirmLabel={t("yesDelete")}
        message={t("deleteFolderMsg")}
        onCancel={() => setConfirmDeleteFolder(false)}
        onConfirm={handleDeleteFolder}
        open={confirmDeleteFolder}
        title={t("deleteFolderQ")}
      />

      {toast}
      {saveResult && <ResultDialog kind={saveResult.kind} message={saveResult.message} onClose={() => setSaveResult(null)} />}
    </div>
  );
}
