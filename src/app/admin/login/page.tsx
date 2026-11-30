import Image from "next/image";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { LoginForm } from "@/components/admin/login-form";
import { siteConfig } from "@/config/site";
import { getAdminSession } from "@/lib/auth/admin";
import { LanguageSwitch } from "@/lib/i18n/client";
import { getT } from "@/lib/i18n/server";
import { isSupabasePublicConfigConfigured } from "@/lib/supabase/config";

export const instant = false;

function Darshan({ jay }: { jay: string }) {
  return (
    <div className="s-login-darshan">
      <Image
        alt="Anadi Shri Krishnanarayan Bhagwan darshan"
        fill
        priority
        sizes="(max-width: 768px) 100vw, 50vw"
        src={siteConfig.darshan}
      />
      <div className="s-login-darshan-text">
        <span className="s-login-jay">{jay}</span>
        <span className="s-login-place">{siteConfig.templeGujarati} · {siteConfig.placeGujarati}</span>
      </div>
    </div>
  );
}

export default async function AdminLoginPage() {
  await connection();

  if (!isSupabasePublicConfigConfigured()) {
    return (
      <main className="s-login">
        <div className="s-login-panel">
          <Image alt={siteConfig.name} className="s-login-logo" height={174} src={siteConfig.logo.color} width={192} />
          <h1 className="s-login-title">Setup required</h1>
          <p className="s-login-text">
            Add your Supabase URL and keys to <code>.env.local</code>, then restart the app.
          </p>
        </div>
      </main>
    );
  }

  const session = await getAdminSession();
  if (session?.permissions.includes("dashboard.view")) redirect("/admin");
  const { t } = await getT();

  return (
    <main className="s-login">
      <Darshan jay={t("jay")} />
      <div className="s-login-panel">
        <Image alt={siteConfig.name} className="s-login-logo" height={174} priority src={siteConfig.logo.color} width={192} />
        <div className="s-login-prefs">
          <LanguageSwitch />
        </div>
        <h1 className="s-login-title">{t("signIn")}</h1>
        <p className="s-login-text">{t("signInSub")}</p>
        <LoginForm />
        <p className="s-login-help">{t("forgotPassword")}</p>
      </div>
    </main>
  );
}
