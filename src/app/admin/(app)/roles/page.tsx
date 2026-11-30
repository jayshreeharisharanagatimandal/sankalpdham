import { redirect } from "next/navigation";
import { connection } from "next/server";
import { PageHeading } from "@/components/admin/page-heading";
import { RolesManager } from "@/components/admin/roles-manager";
import { getAdminSession } from "@/lib/auth/admin";
import { getT } from "@/lib/i18n/server";

export const instant = false;

export default async function AdminRolesPage() {
  await connection();
  const session = await getAdminSession();
  if (!session) redirect("/admin/login");
  if (!session.permissions.includes("roles.manage")) redirect("/admin");
  const { t } = await getT();

  return (
    <>
      <PageHeading text={t("rolesPageSub")} title={t("nav.roles")} />
      <RolesManager canReadAudit={session.permissions.includes("audit.read")} />
    </>
  );
}
