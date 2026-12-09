import { redirect } from "next/navigation";
import { connection } from "next/server";
import { FolderDetail } from "@/components/admin/folder-detail";
import { getAdminSession } from "@/lib/auth/admin";

export const instant = false;

export default async function AdminFolderPage(context: { params: Promise<{ id: string }> }) {
  await connection();
  const session = await getAdminSession();
  if (!session?.permissions.includes("dashboard.view")) redirect("/admin/login");

  const { id } = await context.params;
  const perms = new Set(session.permissions);

  return (
    <FolderDetail
      folderId={id}
      perms={{
        addDonation: perms.has("donations.write"),
        addExpense: perms.has("expenses.write"),
        manageFolders: perms.has("folders.manage"),
      }}
    />
  );
}
