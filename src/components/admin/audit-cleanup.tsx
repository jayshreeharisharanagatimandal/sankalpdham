"use client";

import { useState } from "react";
import { TrashIcon } from "@/components/admin/icons";
import { ConfirmDialog, Field } from "@/components/admin/simple-ui";
import { useI18n } from "@/lib/i18n/client";

type Period = "week" | "month" | "year" | "range";

const CLEANUP_URL = "/api/admin/audit/cleanup";

/** Delete old activity log entries: choose, preview how many match, then confirm. */
export function AuditCleanup({
  actions,
  actionLabel,
  onDeleted,
  showToast,
}: {
  actions: string[];
  actionLabel: (action: string) => string;
  onDeleted: () => Promise<void>;
  showToast: (text: string, kind?: "ok" | "error") => void;
}) {
  const { t } = useI18n();
  const [period, setPeriod] = useState<Period>("week");
  const [action, setAction] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [count, setCount] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const choice = { period, ...(action && { action }), ...(period === "range" && { from, to }) };

  /** Any change makes the previous preview out of date. */
  const change = <V extends string>(set: (v: V) => void) => (e: { target: { value: string } }) => {
    set(e.target.value as V);
    setCount(null);
    setError("");
  };

  async function preview() {
    setCount(null);
    if (period === "range" && (!from || !to || from > to)) {
      setError(t("invalidAuditDateRange"));
      return;
    }
    setError("");
    setLoading(true);
    try {
      const res = await fetch(`${CLEANUP_URL}?${new URLSearchParams(choice)}`);
      const json = (await res.json()) as { count?: number; error?: string };
      if (res.ok) setCount(json.count ?? 0);
      else setError(json.error ?? t("couldNotLoad"));
    } catch {
      setError(t("noInternet"));
    } finally {
      setLoading(false);
    }
  }

  async function deleteLogs() {
    setDeleting(true);
    try {
      const res = await fetch(CLEANUP_URL, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...choice, expectedCount: count }),
      });
      const json = (await res.json()) as { deletedCount?: number; error?: string };
      if (res.status === 409) {
        setConfirming(false);
        setCount(null);
        showToast(t("auditCleanupPreviewStale"), "error");
        return;
      }
      if (!res.ok) {
        showToast(json.error ?? t("couldNotDelete"), "error");
        return;
      }
      setConfirming(false);
      setCount(null);
      showToast(t("auditLogsDeleted", { n: json.deletedCount ?? 0 }));
      await onDeleted();
    } catch {
      showToast(t("noInternet"), "error");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <section className="s-card s-stack">
      <div>
        <h2 className="s-section-title">{t("auditCleanup")}</h2>
        <p className="s-muted">{t("auditCleanupHint")}</p>
      </div>
      <Field label={t("auditAge")}>
        <select className="s-input" onChange={change<Period>(setPeriod)} value={period}>
          <option value="week">{t("olderWeek")}</option>
          <option value="month">{t("olderMonth")}</option>
          <option value="year">{t("olderYear")}</option>
          <option value="range">{t("customDateRange")}</option>
        </select>
      </Field>
      {period === "range" && (
        <div className="s-row s-wrap">
          <Field label={t("dateStartLabel")}>
            <input className="s-input" onChange={change(setFrom)} type="date" value={from} />
          </Field>
          <Field label={t("dateEndLabel")}>
            <input className="s-input" onChange={change(setTo)} type="date" value={to} />
          </Field>
        </div>
      )}
      <Field label={t("auditAction")}>
        <select className="s-input" onChange={change(setAction)} value={action}>
          <option value="">{t("allActions")}</option>
          {actions.map((a) => <option key={a} value={a}>{actionLabel(a)}</option>)}
        </select>
      </Field>
      {error && <p className="s-alert s-alert-error" role="alert">{error}</p>}
      {count !== null && <p className="s-muted" role="status">{t("matchingAuditLogs", { n: count })}</p>}
      <div className="s-row s-wrap">
        <button className="s-btn s-btn-soft" disabled={loading || deleting} onClick={() => void preview()} type="button">
          {loading ? t("loading") : t("previewAuditCleanup")}
        </button>
        {count !== null && count > 0 && (
          <button className="s-btn s-btn-danger" disabled={loading || deleting} onClick={() => setConfirming(true)} type="button">
            <TrashIcon size={18} /> {t("deleteAuditLogs")}
          </button>
        )}
      </div>

      <ConfirmDialog
        busy={deleting}
        confirmLabel={t("deleteAuditLogs")}
        message={t("deleteAuditLogsMsg", { n: count ?? 0 })}
        onCancel={() => setConfirming(false)}
        onConfirm={() => void deleteLogs()}
        open={confirming}
        title={t("deleteAuditLogsQ")}
      />
    </section>
  );
}
