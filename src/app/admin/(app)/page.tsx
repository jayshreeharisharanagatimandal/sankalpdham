import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { HomeBoard } from "@/components/admin/home-board";
import { ChevronRightIcon, ShieldIcon, UsersIcon } from "@/components/admin/icons";
import { ThemeToggle } from "@/components/admin/theme-toggle";
import { InstallAppButton } from "@/components/pwa";
import { siteConfig } from "@/config/site";
import { getAdminSession } from "@/lib/auth/admin";
import { LanguageSwitch } from "@/lib/i18n/client";
import { LOCALES } from "@/lib/i18n/messages";
import { getT } from "@/lib/i18n/server";

export const instant = false;

export default async function AdminPage() {
  await connection();
  const session = await getAdminSession();
  if (!session?.permissions.includes("dashboard.view")) redirect("/admin/login");
  const { t, lang } = await getT();

  const hour = Number(
    new Intl.DateTimeFormat("en-IN", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }).format(new Date()),
  );
  const greeting = hour < 12 ? t("goodMorning") : hour < 17 ? t("goodAfternoon") : t("goodEvening");
  const perms = new Set(session.permissions);
  const today = new Intl.DateTimeFormat(LOCALES[lang], {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Asia/Kolkata",
  }).format(new Date());

  return (
    <>
      <section className="s-hero">
        <div className="s-hero-photo">
          <Image alt="Bhagwan darshan" fill priority sizes="96px" src={siteConfig.darshan} />
        </div>
        <div className="s-hero-text">
          <span className="s-hero-jay">{t("jay")}</span>
          <h1 className="s-hero-title">🙏 {greeting}</h1>
          <p className="s-hero-date">{today}</p>
        </div>
      </section>

      <HomeBoard
        perms={{
          addDonation: perms.has("donations.write"),
          addExpense: perms.has("expenses.write"),
          viewDonations: perms.has("donations.view"),
          viewExpenses: perms.has("expenses.view"),
          viewReports: perms.has("analytics.view"),
        }}
      />

      {(perms.has("users.read") || perms.has("roles.manage")) && (
        <section className="s-stack-sm" style={{ marginTop: 28 }}>
          <h2 className="s-section-title">{t("adminSettings")}</h2>
          <div className="s-list">
            {perms.has("users.read") && (
              <Link className="s-entry" href="/admin/users">
                <span className="s-entry-avatar"><UsersIcon size={22} /></span>
                <span className="s-entry-text">
                  <span className="s-entry-title">{t("nav.users")}</span>
                  <span className="s-entry-sub">{t("usersSub")}</span>
                </span>
                <ChevronRightIcon />
              </Link>
            )}
            {perms.has("roles.manage") && (
              <Link className="s-entry" href="/admin/roles">
                <span className="s-entry-avatar"><ShieldIcon size={22} /></span>
                <span className="s-entry-text">
                  <span className="s-entry-title">{t("nav.roles")}</span>
                  <span className="s-entry-sub">{t("rolesSub")}</span>
                </span>
                <ChevronRightIcon />
              </Link>
            )}
          </div>
        </section>
      )}

      <section className="s-stack-sm" style={{ marginTop: 28 }}>
        <h2 className="s-section-title">{t("myAccount")}</h2>
        <div className="s-card s-account">
          <div className="s-details">
            <div className="s-detail-row"><span className="s-detail-label">{t("mobile")}</span><span className="s-detail-value">{session.mobile || session.email}</span></div>
            <div className="s-detail-row"><span className="s-detail-label">{t("role")}</span><span className="s-detail-value">{session.roleName}</span></div>
            <div className="s-detail-row"><span className="s-detail-label">{t("status")}</span><span className="s-detail-value s-in">{t("active")}</span></div>
          </div>
          <div className="s-setting-row">
            <span className="s-muted">{t("language")}</span>
            <LanguageSwitch />
          </div>
          <div className="s-setting-row">
            <span className="s-muted">{t("screenColour")}</span>
            <ThemeToggle />
          </div>
          <InstallAppButton block />
        </div>
      </section>

      <p className="s-footer-note">{siteConfig.templeGujarati} · {siteConfig.placeGujarati}</p>
    </>
  );
}
