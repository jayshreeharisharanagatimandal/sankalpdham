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
  ListSkeleton,
  Sheet,
  Skeleton,
  formatMoney,
  formatTimestamp,
  groupByDay,
  uniqueRecent,
  useFmt,
  useToast,
} from "@/components/admin/simple-ui";
import { FilterBar, useListFilters } from "@/components/admin/filter-bar";
import { useI18n } from "@/lib/i18n/client";
import { revalidateMatching, useCachedJson } from "@/lib/use-cached-json";

type LoadResult = { donations?: Donation[]; total?: number; totalAmount?: number; error?: string };

const LIST_URL = "/api/admin/donations";

export function DonationsManager({ canWrite, startAdding = false }: { canWrite: boolean; startAdding?: boolean }) {
  const filters = useListFilters("all");
  const listUrl = Object.keys(filters.params).length ? `${LIST_URL}?${new URLSearchParams(filters.params).toString()}` : LIST_URL;
  const { data, loading, error: loadError } = useCachedJson<LoadResult>(listUrl);
  const donations = useMemo(() => data?.donations ?? [], [data]);
  const total = data?.total ?? 0;

  const [formOpen, setFormOpen] = useState(canWrite && startAdding);
  const [editing, setEditing] = useState<Donation | null>(null);
  const [viewing, setViewing] = useState<Donation | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Donation | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, showToast] = useToast();
  const { t, locale } = useI18n();
  const fmt = useFmt();

  // After saving: refresh this list and anything else showing money (Home, Reports).
  const reload = useCallback(async () => {
    revalidateMatching("/api/admin/analytics", LIST_URL);
  }, []);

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
      const res = await fetch(`/api/admin/donations/${confirmDelete.id}`, { method: "DELETE" });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) { showToast(json.error ?? t("couldNotDelete"), "error"); return; }
      setConfirmDelete(null);
      setViewing(null);
      showToast(t("donationDeleted"));
      await reload();
    } catch {
      showToast(t("noInternet"), "error");
    } finally {
      setDeleting(false);
    }
  }

  const filtered = donations;

  const donorSuggestions = useMemo(() => uniqueRecent(donations.map((d) => d.donor_name)), [donations]);
  const groups = groupByDay(filtered, (d) => d.donated_at);
  const shownTotal = filtered.reduce((s, d) => s + Number(d.amount), 0);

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
            <span className="s-summary-value">{formatMoney(data?.totalAmount ?? shownTotal)}</span>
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
      ) : filtered.length === 0 ? (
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
                  subtitle={[fmt.mode(d.mode), d.receipt_no && t("receiptShort", { no: d.receipt_no }), d.created_by_name].filter(Boolean).join(" · ")}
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
              <DetailRow label={t("date")}>{fmt.day(viewing.donated_at)}</DetailRow>
              <DetailRow label={t("paidBy")}>{fmt.mode(viewing.mode)}</DetailRow>
              <DetailRow label={t("receiptNo")}>{viewing.receipt_no ?? "—"}</DetailRow>
              <DetailRow label={t("note")}>{viewing.notes ?? "—"}</DetailRow>
              <DetailRow label={t("createdBy")}>{viewing.created_by_name || t("unknownUser")}</DetailRow>
              <DetailRow label={t("createdAt")}>{formatTimestamp(viewing.created_at, locale)}</DetailRow>
              {viewing.updated_by ? <DetailRow label={t("editedBy")}>{viewing.updated_by_name || t("unknownUser")}</DetailRow> : null}
              {viewing.updated_by ? <DetailRow label={t("editedAt")}>{formatTimestamp(viewing.updated_at, locale)}</DetailRow> : null}
            </div>
          </div>
        )}
      </Sheet>

      <DonationFormSheet
        editing={editing}
        nameSuggestions={donorSuggestions}
        onClose={closeForm}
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
    </div>
  );
}
