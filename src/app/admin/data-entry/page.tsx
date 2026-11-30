import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AdminShell } from "@/components/admin/admin-shell";
import { getAdminSession } from "@/lib/auth/admin";

export const instant = false;

export default async function AdminDataEntryPage() {
  await connection();
  const session = await getAdminSession();
  if (!session) redirect("/admin/login");
  if (!session.permissions.includes("data_entry.view")) redirect("/admin");

  const canWrite = session.permissions.includes("data_entry.write");

  return (
    <AdminShell activePath="/admin/data-entry" session={session} title="Data Entry">
      <div className="admin-page-header">
        <div className="admin-page-title-group">
          <span className="admin-page-eyebrow">Data Entry</span>
          <h1 className="admin-page-title">Data Entry Workspace</h1>
          <p className="admin-page-desc">
            Signed in as <strong>{session.roleName}</strong> —{" "}
            {canWrite ? "read & write access" : "read-only access"}.
          </p>
        </div>
      </div>
      <div className="admin-card">
        <h2 className="admin-card-title">Ready for data entry modules</h2>
        <p className="admin-muted">
          Only users with the <strong>data_entry.view</strong> permission can access
          this workspace. Write actions require <strong>data_entry.write</strong>.
        </p>
      </div>
    </AdminShell>
  );
}
