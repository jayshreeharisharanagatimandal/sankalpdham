"use client";

import { useCallback, useMemo, useState } from "react";
import { DonationFormSheet, type Donation } from "@/components/admin/donation-form";
import { EditIcon, InIcon, PlusIcon, TrashIcon } from "@/components/admin/icons";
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

type LoadResult = { donations?: Donation[]; total?: number; totalAmount?: number; error?: string };

const LIST_URL = "/api/admin/donations";

/** After saving: refresh this list and anything else showing money (Home, Reports). */
const refreshLists = () => revalidateMatching("/api/admin/analytics", "/api/admin/folders", LIST_URL);

export function DonationsManager({ canWrite, startAdding = false }: { canWrite: boolean; startAdding?: boolean }) {
  const filters = useListFilters("all");
  const listUrl = Object.keys(filters.params).length ? `${LIST_URL}?${new URLSearchParams(filters.params)}` : LIST_URL;
  const { data, loading, error: loadError } = useCachedJson<LoadResult>(listUrl);
  const donations = useMemo(() => data?.donations ?? [], [data]);
  const total = data?.total ?? 0;

  const [formOpen, setFormOpen] = useState(canWrite && startAdding);
  const [editing, setEditing] = useState<Donation | null>(null);
  const [viewing, setViewing] = useState<Donation | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Donation | null>(null);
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

  function openEdit(d: Donation) {
    setEditing(d);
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
      const res = await fetch(`/api/admin/donations/${confirmDelete.id}`, { method: "DELETE" });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) { showToast(json.error ?? t("couldNotDelete"), "error"); return; }
      setConfirmDelete(null);
      setViewing(null);
      showToast(t("donationDeleted"));
      refreshLists();
    } catch {
      showToast(t("noInternet"), "error");
    } finally {
      setDeleting(false);
    }
  }

  const donorSuggestions = useMemo(() => uniqueRecent(donations.map((d) => d.donor_name)), [donations]);
  const groups = groupByDay(donations, (d) => d.donated_at);

  return (
    <div className="s-stack">
      <div className="s-toolbar">
        <div className="s-summary s-summary-in">
          <span className="s-summary-icon"><InIcon size={26} /></span>
          <span className="s-summary-body">
            <span className="s-summary-label">{filters.active ? t("donationsTotalMatching") : t("allDonationsTotal")}</span>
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
          <button className="s-btn s-btn-in s-btn-big s-desktop-only" onClick={openAdd} type="button">
            <PlusIcon /> {t("addDonation")}
          </button>
        )}
      </div>

      <FilterBar filters={filters} placeholder={t("searchDonations")} />

      {loadError && <p className="s-alert s-alert-error">{loadError === "!" ? t("couldNotLoad") : loadError}</p>}

      {loading ? (
        <ListSkeleton groups={2} rows={3} />
      ) : donations.length === 0 ? (
        <EmptyState
          text={filters.active ? t("tryDifferent") : canWrite ? t("addFirstDonation") : undefined}
          title={filters.active ? t("nothingFound") : t("noDonations")}
        />
      ) : (
        groups.map((g) => (
          <section className="s-group" key={g.day}>
            <h3 className="s-group-title">{fmt.day(g.day)}</h3>
            <div className="s-list">
              {g.items.map((d) => (
                <EntryRow
                  amount={Number(d.amount)}
                  key={d.id}
                  kind="in"
                  onClick={() => setViewing(d)}
                  subtitle={[folderName(d.folder_id), fmt.mode(d.mode), d.receipt_no && t("receiptShort", { no: d.receipt_no }), d.created_by_name].filter(Boolean).join(" · ")}
                  title={d.donor_name}
                />
              ))}
            </div>
          </section>
        ))
      )}

      {canWrite && (
        <Floating>
          <button aria-label={t("addDonation")} className="s-fab s-fab-in" onClick={openAdd} type="button">
            <PlusIcon size={26} /> <span>{t("addDonation")}</span>
          </button>
        </Floating>
      )}

      {/* View one donation */}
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
        title={t("donation")}
      >
        {viewing && (
          <div className="s-stack">
            <div className="s-detail-hero">
              <span className="s-detail-amount s-in">{formatMoney(Number(viewing.amount))}</span>
              <span className="s-detail-name">{viewing.donor_name}</span>
            </div>
            <div className="s-details">
              <DetailRow label={t("date")}>{fmt.dayWithDate(viewing.donated_at)}</DetailRow>
              <DetailRow label={t("folderLabel")}>{folderName(viewing.folder_id) ?? t("noFolder")}</DetailRow>
              <DetailRow label={t("paidBy")}>{fmt.mode(viewing.mode)}</DetailRow>
              <DetailRow label={t("receiptNo")}>{viewing.receipt_no ?? "—"}</DetailRow>
              <DetailRow label={t("note")}>{viewing.notes ?? "—"}</DetailRow>
              <HistoryRows entry={viewing} />
            </div>
          </div>
        )}
      </Sheet>

      <DonationFormSheet
        editing={editing}
        folderId={filters.folder && filters.folder !== NO_FOLDER ? filters.folder : null}
        nameSuggestions={donorSuggestions}
        onClose={closeForm}
        onSaveFailed={(message) => setSaveResult({ kind: "error", message })}
        onSaved={handleSaved}
        open={formOpen}
      />

      <ConfirmDialog
        busy={deleting}
        confirmLabel={t("yesDelete")}
        message={confirmDelete && t("deleteDonationMsg", { amount: formatMoney(Number(confirmDelete.amount)), name: confirmDelete.donor_name })}
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => void handleDelete()}
        open={Boolean(confirmDelete)}
        title={t("deleteDonationQ")}
      />

      {toast}
      {saveResult && <ResultDialog kind={saveResult.kind} message={saveResult.message} onClose={() => setSaveResult(null)} />}
    </div>
  );
}
