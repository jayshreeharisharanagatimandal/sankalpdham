import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AdminShell } from "@/components/admin/admin-shell";
import { RolesManager } from "@/components/admin/roles-manager";
import { getAdminSession } from "@/lib/auth/admin";

export const instant = false;

export default async function AdminRolesPage() {
  await connection();
  const session = await getAdminSession();
  if (!session) redirect("/admin/login");
  if (!session.permissions.includes("roles.manage")) redirect("/admin");

  return (
    <AdminShell activePath="/admin/roles" session={session} title="Roles & Permissions">
      <div className="admin-page-header">
        <div className="admin-page-title-group">
          <span className="admin-page-eyebrow">Access Control</span>
          <h1 className="admin-page-title">Roles & Permissions</h1>
          <p className="admin-page-desc">
            Create roles, define permissions, and control what each role can access.
          </p>
        </div>
      </div>
      <RolesManager canReadAudit={session.permissions.includes("audit.read")} />
    </AdminShell>
  );
}
