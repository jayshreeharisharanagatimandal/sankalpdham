import { redirect } from "next/navigation";
import { connection } from "next/server";
import { ExpensesManager } from "@/components/admin/expenses-manager";
import { PageHeading } from "@/components/admin/page-heading";
import { getAdminSession } from "@/lib/auth/admin";
import { getT } from "@/lib/i18n/server";

export const instant = false;

export default async function AdminExpensesPage(props: PageProps<"/admin/expenses">) {
  await connection();
  const session = await getAdminSession();
  if (!session) redirect("/admin/login");
  if (!session.permissions.includes("expenses.view")) redirect("/admin");

  const [{ add }, { t }] = await Promise.all([props.searchParams, getT()]);

  return (
    <>
      <PageHeading text={t("expensesSub")} title={t("nav.expenses")} />
      <ExpensesManager canWrite={session.permissions.includes("expenses.write")} startAdding={add === "1"} />
    </>
  );
}
