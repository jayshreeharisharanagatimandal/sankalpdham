"use client";

import { useSyncExternalStore } from "react";
import { useI18n } from "@/lib/i18n/client";
import type { MessageKey } from "@/lib/i18n/messages";

type ThemeMode = "auto" | "light" | "dark";

const STORAGE_KEY = "sankalpdham-theme";
const EVENT_NAME = "sankalpdham-theme-change";

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(EVENT_NAME, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(EVENT_NAME, callback);
  };
}

/** Light unless the person picked Dark or Auto (follow the phone). */
function getSnapshot(): ThemeMode {
  try {
    const val = window.localStorage.getItem(STORAGE_KEY);
    if (val === "light" || val === "dark" || val === "auto") return val;
  } catch {
    // ignore storage errors
  }
  return "light";
}

function getServerSnapshot(): ThemeMode {
  return "light";
}

function applyTheme(mode: ThemeMode) {
  try {
    if (mode === "auto") {
      window.localStorage.setItem(STORAGE_KEY, "auto");
      delete document.documentElement.dataset.theme;
    } else {
      window.localStorage.setItem(STORAGE_KEY, mode);
      document.documentElement.dataset.theme = mode;
    }
    window.dispatchEvent(new Event(EVENT_NAME));
  } catch {
    // ignore storage errors
  }
}

const OPTIONS: { value: ThemeMode; label: MessageKey }[] = [
  { value: "auto", label: "theme.auto" },
  { value: "light", label: "theme.light" },
  { value: "dark", label: "theme.dark" },
];

export function ThemeToggle() {
  const mode = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const { t } = useI18n();

  return (
    <div aria-label={t("screenColour")} className="theme-toggle" role="group">
      {OPTIONS.map((opt) => (
        <button
          key={opt.value}
          aria-pressed={mode === opt.value}
          className={`theme-toggle-btn${mode === opt.value ? " active" : ""}`}
          onClick={() => applyTheme(opt.value)}
          type="button"
        >
          {t(opt.label)}
        </button>
      ))}
    </div>
  );
}

const NEXT_MODE: Record<ThemeMode, ThemeMode> = { auto: "light", light: "dark", dark: "auto" };

/** One small button for the phone's top bar: tap to switch Auto → Light → Dark. */
export function ThemeIconButton() {
  const mode = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const { t } = useI18n();
  const label = `${t("screenColour")}: ${t(`theme.${mode}` as MessageKey)}`;

  return (
    <button
      aria-label={label}
      className="s-icon-btn s-icon-btn-soft s-theme-icon"
      onClick={() => applyTheme(NEXT_MODE[mode])}
      title={label}
      type="button"
    >
      {mode === "dark" ? (
        <svg aria-hidden="true" fill="none" height="20" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24" width="20">
          <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
        </svg>
      ) : mode === "light" ? (
        <svg aria-hidden="true" fill="none" height="20" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24" width="20">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4" />
        </svg>
      ) : (
        <svg aria-hidden="true" fill="none" height="20" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24" width="20">
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 3.5v17a8.5 8.5 0 0 0 0-17z" fill="currentColor" />
        </svg>
      )}
    </button>
  );
}
