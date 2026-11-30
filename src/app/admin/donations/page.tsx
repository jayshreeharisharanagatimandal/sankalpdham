import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AdminShell } from "@/components/admin/admin-shell";
import { DonationsManager } from "@/components/admin/donations-manager";
import { getAdminSession } from "@/lib/auth/admin";

export const instant = false;

export default async function AdminDonationsPage() {
  await connection();
  const session = await getAdminSession();
  if (!session) redirect("/admin/login");
  if (!session.permissions.includes("donations.view")) redirect("/admin");

  return (
    <AdminShell activePath="/admin/donations" session={session} title="Donations">
      <div className="admin-page-header">
        <div className="admin-page-title-group">
          <span className="admin-page-eyebrow">Finance</span>
          <h1 className="admin-page-title">Donations</h1>
          <p className="admin-page-desc">Record and track all donations received.</p>
        </div>
      </div>
      <DonationsManager canWrite={session.permissions.includes("donations.write")} />
    </AdminShell>
  );
}
