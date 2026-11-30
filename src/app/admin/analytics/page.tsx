import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AdminShell } from "@/components/admin/admin-shell";
import { AnalyticsBoard } from "@/components/admin/analytics-board";
import { getAdminSession } from "@/lib/auth/admin";

export const instant = false;

export default async function AdminAnalyticsPage() {
  await connection();
  const session = await getAdminSession();
  if (!session) redirect("/admin/login");
  if (!session.permissions.includes("analytics.view")) redirect("/admin");

  return (
    <AdminShell activePath="/admin/analytics" session={session} title="Analytics">
      <div className="admin-page-header">
        <div className="admin-page-title-group">
          <span className="admin-page-eyebrow">Finance</span>
          <h1 className="admin-page-title">Income & Expense Analytics</h1>
          <p className="admin-page-desc">
            Filter by date duration, payment mode, or keyword to compare income and expenses side by side.
          </p>
        </div>
      </div>
      <AnalyticsBoard />
    </AdminShell>
  );
}
