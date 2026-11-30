import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AdminShell } from "@/components/admin/admin-shell";
import { ExpensesManager } from "@/components/admin/expenses-manager";
import { getAdminSession } from "@/lib/auth/admin";

export const instant = false;

export default async function AdminExpensesPage() {
  await connection();
  const session = await getAdminSession();
  if (!session) redirect("/admin/login");
  if (!session.permissions.includes("expenses.view")) redirect("/admin");

  return (
    <AdminShell activePath="/admin/expenses" session={session} title="Expenses">
      <div className="admin-page-header">
        <div className="admin-page-title-group">
          <span className="admin-page-eyebrow">Finance</span>
          <h1 className="admin-page-title">Expenses</h1>
          <p className="admin-page-desc">Record expenses and attach bill or receipt proof.</p>
        </div>
      </div>
      <ExpensesManager canWrite={session.permissions.includes("expenses.write")} />
    </AdminShell>
  );
}
