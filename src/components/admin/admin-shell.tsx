"use client";

import Image from "next/image";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { ThemeIconButton, ThemeToggle } from "@/components/admin/theme-toggle";
import {
  ChartIcon,
  ChevronRightIcon,
  FolderIcon,
  HomeIcon,
  InIcon,
  LogoutIcon,
  OutIcon,
  SettingsIcon,
  ShieldIcon,
  UsersIcon,
} from "@/components/admin/icons";
import { ConfirmDialog, Sheet } from "@/components/admin/simple-ui";
import { firstReportUrl } from "@/components/admin/report-url";
import { InstallAppButton } from "@/components/pwa";
import { siteConfig } from "@/config/site";
import { LanguageSwitch, useI18n } from "@/lib/i18n/client";
import type { MessageKey } from "@/lib/i18n/messages";
import { preload } from "@/lib/use-cached-json";

type NavHref =
  | "/admin"
  | "/admin/folders"
  | "/admin/donations"
  | "/admin/expenses"
  | "/admin/analytics"
  | "/admin/users"
  | "/admin/roles";

type NavDef = {
  href: NavHref;
  label: MessageKey;
  perm: string;
  icon: ComponentType<{ size?: number }>;
  /** Shown in the phone's bottom tab bar. */
  tab: boolean;
};

const NAV_ITEMS: NavDef[] = [
  { href: "/admin", label: "nav.home", perm: "dashboard.view", icon: HomeIcon, tab: true },
  { href: "/admin/folders", label: "nav.folders", perm: "dashboard.view", icon: FolderIcon, tab: true },
  { href: "/admin/donations", label: "nav.donations", perm: "donations.view", icon: InIcon, tab: true },
  { href: "/admin/expenses", label: "nav.expenses", perm: "expenses.view", icon: OutIcon, tab: true },
  { href: "/admin/analytics", label: "nav.reports", perm: "analytics.view", icon: ChartIcon, tab: true },
  { href: "/admin/users", label: "nav.users", perm: "users.read", icon: UsersIcon, tab: false },
  { href: "/admin/roles", label: "nav.roles", perm: "roles.manage", icon: ShieldIcon, tab: false },
];

/** "/admin" matches every page, so the more specific addresses are tried first. */
const LONGEST_FIRST = [...NAV_ITEMS].sort((a, b) => b.href.length - a.href.length);

/** Marks the tapped menu item straight away while its page loads. */
function PendingMark({ children, className }: { children: ReactNode; className: string }) {
  const { pending } = useLinkStatus();
  return <span className={`${className}${pending ? " is-pending" : ""}`}>{children}</span>;
}

function activeHref(pathname: string): NavHref | null {
  const match = LONGEST_FIRST.find((i) => pathname === i.href || pathname.startsWith(`${i.href}/`));
  return match?.href ?? null;
}

/** "Sankalp Dham · Version 1.0.0 · updated 1 Dec 2026" at the bottom of Settings. */
function AppVersion({ version }: { version: string }) {
  const { t, locale } = useI18n();
  const built = process.env.NEXT_PUBLIC_BUILD_DATE ?? "";
  const builtText = built
    ? new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric" }).format(new Date(`${built}T12:00:00`))
    : "";
  return (
    <p className="s-version">
      {siteConfig.name} · {t("appVersion", { v: version })}
      {builtText && <> · {t("updatedOn", { d: builtText })}</>}
    </p>
  );
}

/** Sign-out button that asks "Sign out?" first. */
function SignOutButton({ iconOnly = false }: { iconOnly?: boolean }) {
  const { t } = useI18n();
  const formRef = useRef<HTMLFormElement | null>(null);
  const [asking, setAsking] = useState(false);
  const [leaving, setLeaving] = useState(false);

  return (
    <>
      <form action="/api/admin/auth/logout" method="post" ref={formRef}>
        <button
          aria-label={t("signOut")}
          className={iconOnly ? "s-icon-btn s-icon-btn-soft" : "s-btn s-btn-signout s-btn-block"}
          onClick={() => setAsking(true)}
          title={t("signOut")}
          type="button"
        >
          <LogoutIcon size={20} />
          {!iconOnly && t("signOut")}
        </button>
      </form>
      <ConfirmDialog
        busy={leaving}
        busyLabel={t("signingOut")}
        confirmLabel={t("yesSignOut")}
        message={t("signOutMsg")}
        onCancel={() => setAsking(false)}
        onConfirm={() => {
          setLeaving(true);
          formRef.current?.submit();
        }}
        open={asking}
        title={t("signOutQ")}
      />
    </>
  );
}

/**
 * The menu, top bar and bottom tabs. Lives in the admin layout, so it stays on
 * screen while pages change (only the content area reloads).
 */
export function AdminFrame({
  appVersion,
  identity,
  roleName,
  roleCode,
  permissions,
  children,
}: {
  /** From package.json, read on the server so a version change shows on the next refresh. */
  appVersion: string;
  identity: string;
  roleName: string;
  roleCode: string;
  permissions: string[];
  children: ReactNode;
}) {
  const pathname = usePathname();
  const { t } = useI18n();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const closeSettings = useCallback(() => setSettingsOpen(false), []);

  // Fetch the other tabs' data in the background, so they open without waiting.
  useEffect(() => {
    if (permissions.includes("dashboard.view")) preload("/api/admin/folders");
    if (permissions.includes("donations.view")) preload("/api/admin/donations");
    if (permissions.includes("expenses.view")) preload("/api/admin/expenses");
    if (permissions.includes("analytics.view")) preload(firstReportUrl());
  }, [permissions]);

  const perms = new Set(permissions);
  const visibleNav = NAV_ITEMS.filter((item) =>
    perms.has(item.perm) && (item.href !== "/admin/roles" || roleCode === "super_admin"),
  );
  const tabs = visibleNav.filter((item) => item.tab);
  const extraNav = visibleNav.filter((item) => !item.tab);
  const active = activeHref(pathname);
  const initial = identity.charAt(0).toUpperCase();

  return (
    <div className="s-shell">
      {/* ── Computer: left menu ── */}
      <aside className="s-sidebar">
        <Link aria-label={siteConfig.name} className="s-side-logo" href="/admin">
          <Image alt={siteConfig.name} height={174} priority src={siteConfig.logo} width={192} />
        </Link>

        <nav className="s-side-nav">
          {visibleNav.map(({ href, label, icon: Icon }) => (
            <Link
              aria-current={active === href ? "page" : undefined}
              className={`s-side-link${active === href ? " active" : ""}`}
              href={href}
              key={href}
            >
              <PendingMark className="s-side-inner">
                <span className="s-side-icon"><Icon size={20} /></span>
                {t(label)}
              </PendingMark>
            </Link>
          ))}
        </nav>

        <div className="s-side-prefs">
          <LanguageSwitch compact />
          <ThemeToggle />
        </div>

        <div className="s-side-user-card">
          <span className="s-avatar">{initial}</span>
          <span className="s-side-user">
            <strong title={identity}>{identity}</strong>
            <small>{roleName}</small>
          </span>
          <button
            aria-label={t("settings")}
            className="s-icon-btn s-icon-btn-soft"
            onClick={() => setSettingsOpen(true)}
            title={t("settings")}
            type="button"
          >
            <SettingsIcon size={20} />
          </button>
          <SignOutButton iconOnly />
        </div>
      </aside>

      <div className="s-main">
        {/* ── Phone: top bar ── */}
        <header className="s-topbar">
          <Link className="s-brand" href="/admin">
            <Image alt={siteConfig.name} className="s-mobile-header-logo" height={26} priority src="/brand/header_logo-transparent.png" width={130} />
          </Link>
          <div className="s-topbar-actions">
            <LanguageSwitch compact short />
            <ThemeIconButton />
            <button
              aria-label={t("settings")}
              className="s-avatar s-avatar-btn"
              onClick={() => setSettingsOpen(true)}
              title={t("settings")}
              type="button"
            >
              {initial}
            </button>
          </div>
        </header>

        <main className="s-page">{children}</main>
      </div>

      {/* ── Phone: bottom tabs (like WhatsApp) ── */}
      <nav aria-label={t("nav.main")} className="s-tabbar">
        {tabs.map(({ href, label, icon: Icon }) => (
          <Link
            aria-current={active === href ? "page" : undefined}
            className={`s-tab${active === href ? " active" : ""}`}
            href={href}
            key={href}
          >
            <PendingMark className="s-tab-inner">
              <span className="s-tab-icon"><Icon size={24} /></span>
              <span className="s-tab-label">{t(label)}</span>
            </PendingMark>
          </Link>
        ))}
      </nav>

      {/* ── Settings: language, colour, install, admin pages, sign out ── */}
      <Sheet onClose={closeSettings} open={settingsOpen} title={t("settings")}>
        <div className="s-stack">
          <div className="s-profile">
            <span className="s-avatar s-avatar-lg">{initial}</span>
            <span className="s-side-user">
              <strong>{identity}</strong>
              <small>{roleName}</small>
            </span>
          </div>

          <div className="s-setting">
            <span className="s-label">{t("language")}</span>
            <LanguageSwitch />
          </div>
          <div className="s-setting">
            <span className="s-label">{t("screenColour")}</span>
            <ThemeToggle />
          </div>

          <InstallAppButton />

          {extraNav.length > 0 && (
            <div className="s-list">
              {extraNav.map(({ href, label, icon: Icon }) => (
                <Link className="s-entry" href={href} key={href} onClick={closeSettings}>
                  <span className="s-entry-avatar"><Icon size={22} /></span>
                  <span className="s-entry-text"><span className="s-entry-title">{t(label)}</span></span>
                  <ChevronRightIcon size={20} />
                </Link>
              ))}
            </div>
          )}

          <SignOutButton />
          <AppVersion version={appVersion} />
        </div>
      </Sheet>
    </div>
  );
}
