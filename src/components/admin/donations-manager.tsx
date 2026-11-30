"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { DonationFormSheet, type Donation } from "@/components/admin/donation-form";
import { EditIcon, InIcon, PlusIcon, SearchIcon, TrashIcon } from "@/components/admin/icons";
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

type LoadResult = { donations?: Donation[]; total?: number; error?: string };

async function fetchDonations(): Promise<{ ok: true; items: Donation[]; total: number } | { ok: false; error: string }> {
  try {
    const res = await fetch("/api/admin/donations");
    const json = (await res.json()) as LoadResult;
    if (!res.ok) return { ok: false, error: json.error ?? "" };
    return { ok: true, items: json.donations ?? [], total: json.total ?? 0 };
  } catch {
    return { ok: false, error: "" };
  }
}

export function DonationsManager({ canWrite, startAdding = false }: { canWrite: boolean; startAdding?: boolean }) {
  const [donations, setDonations] = useState<Donation[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");

  const [formOpen, setFormOpen] = useState(canWrite && startAdding);
  const [editing, setEditing] = useState<Donation | null>(null);
  const [viewing, setViewing] = useState<Donation | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Donation | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, showToast] = useToast();
  const { t } = useI18n();
  const fmt = useFmt();

  const reload = useCallback(async () => {
    const r = await fetchDonations();
    if (r.ok) { setDonations(r.items); setTotal(r.total); setLoadError(""); }
    else setLoadError(r.error || "!");
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    void fetchDonations().then((r) => {
      if (!active) return;
      if (r.ok) { setDonations(r.items); setTotal(r.total); }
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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return donations;
    return donations.filter((d) =>
      [d.donor_name, d.receipt_no, d.notes, String(d.amount)].some((v) => v?.toLowerCase().includes(q)),
    );
  }, [donations, search]);

  const donorSuggestions = useMemo(() => uniqueRecent(donations.map((d) => d.donor_name)), [donations]);
  const groups = groupByDay(filtered, (d) => d.donated_at);
  const shownTotal = filtered.reduce((s, d) => s + Number(d.amount), 0);

  return (
    <div className="s-stack">
      <div className="s-toolbar">
      <div className="s-summary s-summary-in">
        <span className="s-summary-icon"><InIcon size={26} /></span>
        <span className="s-summary-body">
        <span className="s-summary-label">{search ? t("donationsTotalMatching") : t("donationsTotal")}</span>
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
              {total > donations.length ? ` ${t("latestOf", { shown: donations.length, total })}` : ""}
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

      <label className="s-search">
        <SearchIcon size={20} />
        <input
          aria-label={t("searchDonations")}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t("searchDonations")}
          type="search"
          value={search}
        />
      </label>

      {loadError && <p className="s-alert s-alert-error">{loadError === "!" ? t("couldNotLoad") : loadError}</p>}

      {loading ? (
        <ListSkeleton groups={2} rows={3} />
      ) : filtered.length === 0 ? (
        <EmptyState
          text={search ? t("tryDifferent") : canWrite ? t("addFirstDonation") : undefined}
          title={search ? t("nothingFound") : t("noDonations")}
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
                  subtitle={[fmt.mode(d.mode), d.receipt_no && t("receiptShort", { no: d.receipt_no })].filter(Boolean).join(" · ")}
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
