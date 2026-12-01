"use client";

import { useEffect, useSyncExternalStore } from "react";
import { DownloadIcon } from "@/components/admin/icons";
import { useI18n } from "@/lib/i18n/client";

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

/* Chrome fires "beforeinstallprompt" once; keep it so any Install button can use it. */
let deferred: InstallPrompt | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as InstallPrompt;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    notify();
  });
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

type InstallState = "available" | "installed" | "ios" | "none";

function getState(): InstallState {
  if (window.matchMedia("(display-mode: standalone)").matches) return "installed";
  if (deferred) return "available";
  if (/iphone|ipad|ipod/i.test(navigator.userAgent)) return "ios";
  return "none";
}

/** Registers the service worker so Chrome offers "Install app". */
export function PwaRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    let registration: ServiceWorkerRegistration | undefined;
    navigator.serviceWorker
      .register("/sw.js", { updateViaCache: "none" })
      .then((r) => { registration = r; })
      .catch(() => undefined);
    // An installed app can stay open for days: look for a new version whenever it comes back.
    const check = () => { if (document.visibilityState === "visible") void registration?.update().catch(() => undefined); };
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }, []);
  return null;
}

/** "Install app" button. Shows install help on iPhone, hides itself when not available. */
export function InstallAppButton({ block = false }: { block?: boolean }) {
  const { t } = useI18n();
  const state = useSyncExternalStore(subscribe, getState, () => "none" as InstallState);

  if (state === "none") return null;
  if (state === "installed") return null;
  if (state === "ios") return <p className="s-hint">{t("installIos")}</p>;

  return (
    <button
      className={`s-btn s-btn-install${block ? " s-btn-block" : ""}`}
      onClick={async () => {
        if (!deferred) return;
        await deferred.prompt();
        await deferred.userChoice.catch(() => undefined);
        deferred = null;
        notify();
      }}
      type="button"
    >
      <DownloadIcon size={20} /> {t("installApp")}
    </button>
  );
}
