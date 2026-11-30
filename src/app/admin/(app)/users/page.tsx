import { redirect } from "next/navigation";
import { connection } from "next/server";
import { PageHeading } from "@/components/admin/page-heading";
import { UsersManager } from "@/components/admin/users-manager";
import { getAdminSession } from "@/lib/auth/admin";
import { getT } from "@/lib/i18n/server";

export const instant = false;

export default async function AdminUsersPage() {
  await connection();
  const session = await getAdminSession();
  if (!session) redirect("/admin/login");
  if (!session.permissions.includes("users.read")) redirect("/admin");
  const { t } = await getT();

  return (
    <>
      <PageHeading text={t("usersPageSub")} title={t("nav.users")} />
      <UsersManager
        canManage={session.permissions.includes("users.manage")}
        currentUserId={session.userId}
        currentUserRole={session.role}
      />
    </>
  );
}
