"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState, type FormEvent } from "react";
import { DonationFormSheet, type Donation } from "@/components/admin/donation-form";
import { ExpenseFormSheet, isPdfPath, type Expense } from "@/components/admin/expense-form";
import { FileIcon, InIcon, OutIcon } from "@/components/admin/icons";
import {
  ChoiceChips,
  ConfirmDialog,
  DetailRow,
  EmptyState,
  EntryRow,
  Field,
  ListSkeleton,
  Sheet,
  Skeleton,
  focusFirstError,
  formatMoney,
  formatTimestamp,
  uniqueRecent,
  useFmt,
  useToast,
} from "@/components/admin/simple-ui";
import { pickFolderName } from "@/lib/folder-name";
import { useI18n } from "@/lib/i18n/client";
import { LoadingAction } from "@/components/admin/loader";
import { revalidateMatching, useCachedJson } from "@/lib/use-cached-json";

type Folder = {
  id: string;
  name: string;
  name_en?: string | null;
  name_gu?: string | null;
  name_hi?: string | null;
  description: string | null;
};

type FolderResponse = {
  folder: Folder;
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
  const { t, lang, locale } = useI18n();
  const fmt = useFmt();
  const [toast, showToast] = useToast();

  const folderQ = useCachedJson<FolderResponse>(`/api/admin/folders/${folderId}`);
  const folder = folderQ.data?.folder;
  const summary = folderQ.data?.summary;

  const [filter, setFilter] = useState<"all" | "in" | "out">("all");
  const [adding, setAdding] = useState<"donation" | "expense" | null>(null);
  const [editingDonation, setEditingDonation] = useState<Donation | null>(null);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [viewing, setViewing] = useState<CombinedItem | null>(null);
  const [confirmDeleteEntry, setConfirmDeleteEntry] = useState<CombinedItem | null>(null);
  const [deletingEntry, setDeletingEntry] = useState(false);

  /* Folder rename / delete */
  const [showRename, setShowRename] = useState(false);
  const [renameEn, setRenameEn] = useState("");
  const [renameGu, setRenameGu] = useState("");
  const [renameHi, setRenameHi] = useState("");
  const [renameDesc, setRenameDesc] = useState("");
  const [renameErr, setRenameErr] = useState<string | undefined>(undefined);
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
    if (filter === "in") return list.filter((i) => i.kind === "in");
    if (filter === "out") return list.filter((i) => i.kind === "out");
    return list;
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

  const handleSaved = useCallback(
    async (msg: string) => {
      closeForms();
      setViewing(null);
      showToast(msg);
      revalidateMatching("/api/admin/");
      await folderQ.reload();
    },
    [closeForms, showToast, folderQ],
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
      await folderQ.reload();
    } catch {
      showToast(t("noInternet"), "error");
    } finally {
      setDeletingEntry(false);
    }
  }

  function openRename() {
    if (!folder) return;
    setRenameEn(folder.name_en ?? folder.name ?? "");
    setRenameGu(folder.name_gu ?? "");
    setRenameHi(folder.name_hi ?? "");
    setRenameDesc(folder.description ?? "");
    setRenameErr(undefined);
    setShowRename(true);
  }

  async function handleRename(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!renameEn.trim() && !renameGu.trim() && !renameHi.trim()) {
      setRenameErr(t("enterFolderName"));
      requestAnimationFrame(() => focusFirstError(e.currentTarget));
      return;
    }
    setRenaming(true);
    try {
      const res = await fetch(`/api/admin/folders/${folderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name_en: renameEn.trim(),
          name_gu: renameGu.trim(),
          name_hi: renameHi.trim(),
          description: renameDesc.trim() || null,
        }),
      });
      if (!res.ok) {
        showToast(t("couldNotSave"), "error");
        return;
      }
      setShowRename(false);
      showToast(t("folderUpdated"));
      revalidateMatching("/api/admin/folders");
      await folderQ.reload();
    } catch {
      showToast(t("noInternet"), "error");
    } finally {
      setRenaming(false);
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
      revalidateMatching("/api/admin/folders");
      router.replace("/admin");
      router.refresh();
    } catch {
      showToast(t("noInternet"), "error");
    } finally {
      setDeletingFolder(false);
    }
  }

  const displayName = folder ? pickFolderName(folder, lang) : "";

  return (
    <div className="s-stack">
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
        <Link className="s-btn s-btn-soft" href="/admin">
          ← {t("allFolders")}
        </Link>
        {perms.manageFolders && folder && (
          <div style={{ display: "flex", gap: 8 }}>
            <button className="s-btn s-btn-soft" onClick={openRename} type="button">
              {t("renameFolder")}
            </button>
            <button className="s-btn s-btn-danger-soft" onClick={() => setConfirmDeleteFolder(true)} type="button">
              {t("deleteFolder")}
            </button>
          </div>
        )}
      </div>

      {/* Big, clear Folder Header Card */}
      {folder ? (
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
            <FileIcon size={28} />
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
            {folder.description && (
              <p className="s-muted" style={{ marginTop: 6, marginBottom: 0 }}>
                {folder.description}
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
            {items.map((r) => (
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
      </section>

      {/* View entry sheet */}
      <Sheet onClose={() => setViewing(null)} open={Boolean(viewing)} title={viewing?.title ?? ""}>
        {viewing && (
          <div className="s-stack">
            <div className="s-details">
              <DetailRow label={t("amount")}>
                <span className={viewing.kind === "in" ? "s-in" : "s-out"} style={{ fontWeight: 700 }}>
                  {viewing.kind === "in" ? "+" : "−"} {formatMoney(viewing.amount)}
                </span>
              </DetailRow>
              <DetailRow label={t("date")}>{fmt.day(viewing.date)}</DetailRow>
              <DetailRow label={t("howPaid")}>{fmt.mode(viewing.mode)}</DetailRow>
              <DetailRow label={t("createdBy")}>{viewing.raw.created_by_name || t("unknownUser")}</DetailRow>
              <DetailRow label={t("createdAt")}>{formatTimestamp(viewing.raw.created_at, locale)}</DetailRow>
              {viewing.raw.updated_by ? <DetailRow label={t("editedBy")}>{viewing.raw.updated_by_name || t("unknownUser")}</DetailRow> : null}
              {viewing.raw.updated_by ? <DetailRow label={t("editedAt")}>{formatTimestamp(viewing.raw.updated_at, locale)}</DetailRow> : null}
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
          folderId={folderId}
          nameSuggestions={donorSuggestions}
          onClose={closeForms}
          onSaved={handleSaved}
          open={adding === "donation" || Boolean(editingDonation)}
        />
      )}

      {/* Add / Edit Expense */}
      {perms.addExpense && (
        <ExpenseFormSheet
          descriptionSuggestions={expenseSuggestions}
          editing={editingExpense}
          folderId={folderId}
          onClose={closeForms}
          onSaved={handleSaved}
          open={adding === "expense" || Boolean(editingExpense)}
        />
      )}

      {/* Rename folder */}
      <Sheet
        footer={
          <button className="s-btn s-btn-primary s-btn-big s-btn-block" disabled={renaming} form="folder-rename-form" type="submit">
            <LoadingAction loading={renaming}>{renaming ? t("saving") : t("saveChanges")}</LoadingAction>
          </button>
        }
        onClose={() => setShowRename(false)}
        open={showRename}
        title={t("renameFolder")}
      >
        <form className="s-stack" id="folder-rename-form" noValidate onSubmit={handleRename}>
          <Field error={renameErr} label={t("folderNameEn")}>
            <input
              autoFocus
              className="s-input"
              maxLength={120}
              onChange={(e) => {
                setRenameEn(e.target.value);
                setRenameErr(undefined);
              }}
              value={renameEn}
            />
          </Field>
          <Field label={t("folderNameGu")}>
            <input
              className="s-input"
              maxLength={120}
              onChange={(e) => {
                setRenameGu(e.target.value);
                setRenameErr(undefined);
              }}
              value={renameGu}
            />
          </Field>
          <Field label={t("folderNameHi")}>
            <input
              className="s-input"
              maxLength={120}
              onChange={(e) => {
                setRenameHi(e.target.value);
                setRenameErr(undefined);
              }}
              value={renameHi}
            />
          </Field>
          <Field label={t("folderDesc")}>
            <input
              className="s-input"
              maxLength={200}
              onChange={(e) => setRenameDesc(e.target.value)}
              value={renameDesc}
            />
          </Field>
        </form>
      </Sheet>

      {/* Confirm delete entry */}
      <ConfirmDialog
        busy={deletingEntry}
        busyLabel={t("deleting")}
        confirmLabel={t("yesDelete")}
        message={confirmDeleteEntry ? confirmDeleteEntry.title : undefined}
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
    </div>
  );
}
