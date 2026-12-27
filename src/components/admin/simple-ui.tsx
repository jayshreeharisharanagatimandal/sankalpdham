"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AlertIcon, CheckIcon, CloseIcon, EmptyIcon } from "@/components/admin/icons";
import { useI18n } from "@/lib/i18n/client";
import type { MessageKey } from "@/lib/i18n/messages";

/* ─── Formatting ─────────────────────────────────────────────── */

const RUPEES = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export const formatMoney = (n: number) => RUPEES.format(n);

function formatTimestamp(value: string | null | undefined, locale: string) {
  if (!value) return "—";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "—";
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

/** YYYY-MM-DD in the phone's own timezone (not UTC). */
export function localISO(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function yesterdayISO() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return localISO(d);
}

const MODE_VALUES = ["offline", "upi", "online", "cheque", "bank_transfer"] as const;

/**
 * Language-aware formatting: "Today"/"આજે", payment type names, dates.
 * Use inside client components: const fmt = useFmt();
 */
export function useFmt() {
  const { t, locale } = useI18n();
  const dayName = (iso: string) => {
    const day = iso.slice(0, 10);
    return day === localISO() ? t("today") : day === yesterdayISO() ? t("yesterday") : "";
  };
  const date = (iso: string) => {
    const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
    return new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric" }).format(new Date(y, m - 1, d));
  };
  return {
    date,
    /** "Today", "Yesterday" or the date. */
    day: (iso: string) => dayName(iso) || date(iso),
    /** "Today · 27 Dec 2026", or just the date for other days. */
    dayWithDate: (iso: string) => [dayName(iso), date(iso)].filter(Boolean).join(" · "),
    shortDay(iso: string) {
      const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
      return new Intl.DateTimeFormat(locale, { day: "2-digit", month: "short" }).format(new Date(y, m - 1, d));
    },
    mode(mode: string) {
      return (MODE_VALUES as readonly string[]).includes(mode) ? t(`mode.${mode}` as MessageKey) : mode;
    },
    modeOptions: MODE_VALUES.map((v) => ({ value: v as string, label: t(`mode.${v}` as MessageKey) })),
  };
}

export function groupByDay<T>(items: T[], getDate: (item: T) => string) {
  const groups: { day: string; items: T[] }[] = [];
  for (const item of items) {
    const day = getDate(item).slice(0, 10);
    const last = groups[groups.length - 1];
    if (last && last.day === day) last.items.push(item);
    else groups.push({ day, items: [item] });
  }
  return groups;
}

/**
 * Render pop-ups at the top of the page. Glass panels (sidebar, sheets) use
 * backdrop-filter, which would otherwise trap a fixed pop-up inside them.
 */
function toBody(node: ReactNode) {
  if (typeof document === "undefined") return node;
  return createPortal(node, document.body);
}

const noopSubscribe = () => () => {};

/**
 * Keeps floating things (the + button, toasts) pinned to the screen. Animated
 * page sections would otherwise become their positioning frame. Renders nothing
 * on the server, then moves to <body> in the browser.
 */
export function Floating({ children }: { children: ReactNode }) {
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);
  if (!mounted) return null;
  return createPortal(children, document.body);
}

/* ─── Sheet (full-screen on phones, centred box on computers) ── */

export function Sheet({
  open,
  title,
  onClose,
  children,
  footer,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const { t } = useI18n();
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;
  return toBody(
    <div className="s-overlay" onClick={onClose} role="presentation">
      <div
        aria-label={title}
        aria-modal="true"
        className="s-sheet"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
      >
        <div className="s-sheet-head">
          <h2 className="s-sheet-title">{title}</h2>
          <button aria-label={t("close")} className="s-icon-btn" onClick={onClose} type="button">
            <CloseIcon />
          </button>
        </div>
        <div className="s-sheet-body">{children}</div>
        {footer && <div className="s-sheet-foot">{footer}</div>}
      </div>
    </div>,
  );
}

/* ─── Confirm dialog ─────────────────────────────────────────── */

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  busy,
  busyLabel,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel: string;
  busy?: boolean;
  busyLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { t } = useI18n();
  if (!open) return null;
  return toBody(
    <div className="s-overlay s-overlay-center" onClick={onCancel} role="presentation">
      <div aria-modal="true" className="s-confirm" onClick={(e) => e.stopPropagation()} role="alertdialog">
        <div className="s-confirm-icon"><AlertIcon size={28} /></div>
        <h2 className="s-confirm-title">{title}</h2>
        <div className="s-confirm-msg">{message}</div>
        <div className="s-confirm-actions">
          <button className="s-btn s-btn-ghost" disabled={busy} onClick={onCancel} type="button">
            {t("noKeep")}
          </button>
          <button className="s-btn s-btn-danger" disabled={busy} onClick={onConfirm} type="button">
            {busy ? (busyLabel ?? t("deleting")) : confirmLabel}
          </button>
        </div>
      </div>
    </div>,
  );
}

export function ResultDialog({
  kind,
  message,
  onClose,
}: {
  kind: "success" | "error";
  message: string;
  onClose: () => void;
}) {
  const { t } = useI18n();
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const success = kind === "success";
  return (
    <Floating>
      <div className="s-overlay s-overlay-center" onClick={onClose} role="presentation">
        <div
          aria-modal="true"
          className={`s-result-dialog s-result-dialog-${kind}`}
          onClick={(event) => event.stopPropagation()}
          role="alertdialog"
        >
          <div className="s-result-dialog-icon">
            {success ? <CheckIcon size={42} /> : <CloseIcon size={38} />}
          </div>
          <h2 className="s-result-dialog-title">{t(success ? "savedSuccessfully" : "notSavedTitle")}</h2>
          <p className="s-result-dialog-message">{message}</p>
          <button autoFocus className="s-btn s-btn-primary s-result-dialog-button" onClick={onClose} type="button">
            {t("okay")}
          </button>
        </div>
      </div>
    </Floating>
  );
}

/* ─── Toast ──────────────────────────────────────────────────── */

export function useToast() {
  const [toast, setToast] = useState<{ text: string; kind: "ok" | "error" } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback((text: string, kind: "ok" | "error" = "ok") => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ text, kind });
    timer.current = setTimeout(() => setToast(null), kind === "ok" ? 2800 : 5000);
  }, []);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const node = toast ? (
    <Floating>
      <div className={`s-toast s-toast-${toast.kind}`} role="status">
        {toast.kind === "ok" ? <CheckIcon size={22} /> : <AlertIcon size={22} />}
        <span>{toast.text}</span>
      </div>
    </Floating>
  ) : null;

  return [node, show] as const;
}

/* ─── Form pieces ────────────────────────────────────────────── */

/** A labelled form field. Pass `error` to show the problem right under it. */
export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className={`s-field${error ? " has-error shake" : ""}`}>
      <span className="s-label">
        {label}
        {hint && <span className="s-label-hint"> {hint}</span>}
      </span>
      {children}
      {error && (
        <p className="s-field-error" role="alert">
          <AlertIcon size={18} /> {error}
        </p>
      )}
    </div>
  );
}

/* ─── Validation helpers (return an error message, or "" when fine) ─── */

type Translate = (key: MessageKey, params?: Record<string, string | number>) => string;

export function checkAmount(raw: string, t: Translate) {
  const v = raw.trim();
  if (!v) return t("enterAmount");
  if (!/^\d+(\.\d+)?$/.test(v)) return t("amountNotNumber");
  if (!/^\d+(\.\d{1,2})?$/.test(v)) return t("amountDecimals");
  const n = Number(v);
  if (!(n > 0)) return t("enterAmount");
  if (n > 99_99_99_999) return t("amountTooBig");
  return "";
}

export function checkText(raw: string, t: Translate, { required, max, requiredKey }: { required?: boolean; max: number; requiredKey?: MessageKey }) {
  const v = raw.trim();
  if (required && !v) return t(requiredKey ?? "couldNotSave");
  if (v.length > max) return t("textTooLong", { n: max });
  return "";
}

export function checkDate(raw: string, t: Translate) {
  if (!raw) return t("dateMissing");
  if (raw > localISO()) return t("dateFuture");
  return "";
}

/** Move the cursor to the first field with a problem and bring it into view. */
export function focusFirstError(root: HTMLElement | null) {
  const el = root?.querySelector<HTMLElement>(".has-error input, .has-error button, .has-error textarea");
  if (!el) return;
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  el.focus({ preventScroll: true });
}

export function ChoiceChips({
  options,
  value,
  onChange,
  name,
}: {
  options: { value: string; label: string }[];
  value: string;
  onChange: (v: string) => void;
  name: string;
}) {
  return (
    <div aria-label={name} className="s-chips" role="radiogroup">
      {options.map((o) => (
        <button
          aria-checked={value === o.value}
          className={`s-chip${value === o.value ? " active" : ""}`}
          key={o.value}
          onClick={() => onChange(o.value)}
          role="radio"
          type="button"
        >
          {value === o.value && <CheckIcon size={16} />}
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function DatePicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { t } = useI18n();
  const fmt = useFmt();
  const today = localISO();
  const yesterday = yesterdayISO();
  const [custom, setCustom] = useState(value !== today && value !== yesterday);
  const choice = custom ? "other" : value === today ? "today" : "yesterday";

  return (
    <div className="s-stack-sm">
      <ChoiceChips
        name={t("date")}
        onChange={(v) => {
          if (v === "today") { setCustom(false); onChange(today); }
          else if (v === "yesterday") { setCustom(false); onChange(yesterday); }
          else setCustom(true);
        }}
        options={[
          { value: "today", label: fmt.dayWithDate(today) },
          { value: "yesterday", label: fmt.dayWithDate(yesterday) },
          { value: "other", label: custom && value ? `${t("otherDate")} · ${fmt.date(value)}` : t("otherDate") },
        ]}
        value={choice}
      />
      {custom && (
        <input
          aria-label={t("pickDate")}
          className="s-input"
          max={today}
          onChange={(e) => onChange(e.target.value)}
          type="date"
          value={value}
        />
      )}
    </div>
  );
}

export function AmountInput({
  value,
  onChange,
  autoFocus,
  invalid,
}: {
  value: string;
  onChange: (v: string) => void;
  autoFocus?: boolean;
  invalid?: boolean;
}) {
  const { t } = useI18n();
  return (
    <div className="s-amount">
      <span className="s-amount-symbol">₹</span>
      <input
        aria-invalid={invalid || undefined}
        aria-label={t("amountLabel")}
        autoFocus={autoFocus}
        className="s-amount-input"
        autoComplete="off"
        enterKeyHint="next"
        inputMode="decimal"
        maxLength={14}
        // Keep digits and one dot; commas/spaces typed by habit are dropped.
        onChange={(e) => {
          const cleaned = e.target.value.replace(/[^0-9.]/g, "");
          const [whole, ...rest] = cleaned.split(".");
          onChange(rest.length ? `${whole}.${rest.join("")}` : whole);
        }}
        placeholder="0"
        type="text"
        value={value}
      />
    </div>
  );
}

/** One-tap common amounts, e.g. ₹101, ₹501, ₹1,100. */
export function QuickAmounts({ amounts, onPick }: { amounts: number[]; onPick: (v: string) => void }) {
  const { t } = useI18n();
  return (
    <div aria-label={t("commonAmounts")} className="s-quick">
      {amounts.map((a) => (
        <button className="s-chip" key={a} onClick={() => onPick(String(a))} type="button">
          {formatMoney(a)}
        </button>
      ))}
    </div>
  );
}

/** Unique values, most recent first, for "suggest as you type" lists. */
export function uniqueRecent(values: (string | null | undefined)[], limit = 50) {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of values) {
    const t = v?.trim();
    if (!t || seen.has(t.toLowerCase())) continue;
    seen.add(t.toLowerCase());
    out.push(t);
    if (out.length >= limit) break;
  }
  return out;
}

/* ─── Loading placeholders (shimmer) ─────────────────────────── */

/** A grey shimmering block shown while something loads. */
export function Skeleton({
  width = "100%",
  height = 16,
  round = false,
}: {
  width?: number | string;
  height?: number | string;
  round?: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className={`s-skel${round ? " s-skel-round" : ""}`}
      style={{ width, height }}
    />
  );
}

/** Placeholder that looks like a list of entries. */
export function ListSkeleton({ rows = 4, groups = 1 }: { rows?: number; groups?: number }) {
  return (
    <div aria-busy="true" className="s-stack" role="status">
      {Array.from({ length: groups }).map((_, g) => (
        <div className="s-group" key={g}>
          <Skeleton height={14} width={96} />
          <div className="s-list">
            {Array.from({ length: rows }).map((__, i) => (
              <div className="s-entry s-entry-skel" key={i}>
                <Skeleton height={46} round width={46} />
                <span className="s-entry-text">
                  <Skeleton height={17} width={`${55 + ((i * 17) % 30)}%`} />
                  <Skeleton height={13} width="35%" />
                </span>
                <Skeleton height={18} width={72} />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/* ─── List pieces ────────────────────────────────────────────── */

export function EntryRow({
  kind,
  title,
  subtitle,
  amount,
  onClick,
}: {
  kind: "in" | "out";
  title: string;
  subtitle: string;
  amount: number;
  onClick?: () => void;
}) {
  return (
    <button className="s-entry" disabled={!onClick} onClick={onClick} type="button">
      <span className={`s-entry-avatar s-entry-avatar-${kind}`}>{title.trim().charAt(0).toUpperCase() || "?"}</span>
      <span className="s-entry-text">
        <span className="s-entry-title">{title}</span>
        <span className="s-entry-sub">{subtitle}</span>
      </span>
      <span className={`s-entry-amount s-${kind}`}>
        {kind === "in" ? "+" : "−"} {formatMoney(amount)}
      </span>
    </button>
  );
}

export function EmptyState({ title, text }: { title: string; text?: string }) {
  return (
    <div className="s-empty">
      <span className="s-empty-icon"><EmptyIcon size={30} /></span>
      <p className="s-empty-title">{title}</p>
      {text && <p className="s-empty-text">{text}</p>}
    </div>
  );
}

export function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="s-detail-row">
      <span className="s-detail-label">{label}</span>
      <span className="s-detail-value">{children}</span>
    </div>
  );
}

type EntryHistory = {
  created_at: string;
  created_by_name?: string;
  updated_by?: string | null;
  updated_by_name?: string | null;
  updated_at?: string | null;
};

/** Who recorded an entry and, if it was changed, who changed it last. */
export function HistoryRows({ entry }: { entry: EntryHistory }) {
  const { t, locale } = useI18n();
  return (
    <>
      <DetailRow label={t("createdBy")}>{entry.created_by_name || t("unknownUser")}</DetailRow>
      <DetailRow label={t("createdAt")}>{formatTimestamp(entry.created_at, locale)}</DetailRow>
      {entry.updated_by && (
        <>
          <DetailRow label={t("editedBy")}>{entry.updated_by_name || t("unknownUser")}</DetailRow>
          <DetailRow label={t("editedAt")}>{formatTimestamp(entry.updated_at, locale)}</DetailRow>
        </>
      )}
    </>
  );
}
