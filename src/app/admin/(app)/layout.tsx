import { redirect } from "next/navigation";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { AdminFrame } from "@/components/admin/admin-shell";
import packageJson from "../../../../package.json";
import { getAdminSession } from "@/lib/auth/admin";
import { I18nProvider } from "@/lib/i18n/client";
import { getLang } from "@/lib/i18n/server";

export const instant = false;

// Shared by every signed-in page: the menu stays put while only the page content changes.
export default async function AdminAppLayout({ children }: { children: ReactNode }) {
  await connection();
  const session = await getAdminSession();
  if (!session) redirect("/admin/login");
  const lang = await getLang();

  return (
    <I18nProvider initialLang={lang}>
      <AdminFrame appVersion={packageJson.version} identity={session.userName || session.mobile} permissions={session.permissions} roleCode={session.role} roleName={session.roleName}>
        {children}
      </AdminFrame>
    </I18nProvider>
  );
}
