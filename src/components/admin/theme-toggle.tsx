"use client";

import { useSyncExternalStore } from "react";
import { AutoThemeIcon, MoonIcon, SunIcon } from "@/components/admin/icons";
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
    window.localStorage.setItem(STORAGE_KEY, mode);
    if (mode === "auto") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = mode;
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

const MODE_ICON = { auto: AutoThemeIcon, light: SunIcon, dark: MoonIcon };
const NEXT_MODE: Record<ThemeMode, ThemeMode> = { auto: "light", light: "dark", dark: "auto" };

/** One small button for the phone's top bar: tap to switch Auto → Light → Dark. */
export function ThemeIconButton() {
  const mode = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const { t } = useI18n();
  const label = `${t("screenColour")}: ${t(`theme.${mode}` as MessageKey)}`;
  const Icon = MODE_ICON[mode];

  return (
    <button
      aria-label={label}
      className="s-icon-btn s-icon-btn-soft s-theme-icon"
      onClick={() => applyTheme(NEXT_MODE[mode])}
      title={label}
      type="button"
    >
      <Icon size={20} />
    </button>
  );
}
