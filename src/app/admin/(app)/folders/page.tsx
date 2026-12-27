import { redirect } from "next/navigation";
import { connection } from "next/server";
import { FoldersBoard } from "@/components/admin/folders-board";
import { PageHeading } from "@/components/admin/page-heading";
import { getAdminSession } from "@/lib/auth/admin";
import { getT } from "@/lib/i18n/server";

export const instant = false;

export default async function AdminFoldersPage() {
  await connection();
  const session = await getAdminSession();
  if (!session?.permissions.includes("dashboard.view")) redirect("/admin/login");

  const { t } = await getT();
  const perms = new Set(session.permissions);

  return (
    <>
      <PageHeading text={t("foldersSub")} title={t("nav.folders")} />
      <FoldersBoard
        canAddDonation={perms.has("donations.write")}
        canAddExpense={perms.has("expenses.write")}
        canManageFolders={perms.has("folders.manage")}
      />
    </>
  );
}
