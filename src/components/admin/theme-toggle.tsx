"use client";

import { useSyncExternalStore } from "react";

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

function getSnapshot(): ThemeMode {
  try {
    const val = window.localStorage.getItem(STORAGE_KEY);
    if (val === "light" || val === "dark") return val;
  } catch {
    // ignore storage errors
  }
  return "auto";
}

function getServerSnapshot(): ThemeMode {
  return "auto";
}

function applyTheme(mode: ThemeMode) {
  try {
    if (mode === "auto") {
      window.localStorage.removeItem(STORAGE_KEY);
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

const OPTIONS: { value: ThemeMode; label: string }[] = [
  { value: "auto", label: "Auto" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

export function ThemeToggle() {
  const mode = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  return (
    <div aria-label="Color theme" className="theme-toggle" role="group">
      {OPTIONS.map((opt) => (
        <button
          key={opt.value}
          aria-pressed={mode === opt.value}
          className={`theme-toggle-btn${mode === opt.value ? " active" : ""}`}
          onClick={() => applyTheme(opt.value)}
          type="button"
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}
