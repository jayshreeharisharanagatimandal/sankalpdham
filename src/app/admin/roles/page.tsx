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
    <AdminShell
      activePath="/admin/roles"
      session={session}
      title="Roles & permissions"
    >
      <div className="admin-heading">
        <div>
          <p className="admin-eyebrow">ACCESS CONTROL</p>
          <h1>Roles &amp; permissions</h1>
          <p>Configure which capabilities each role can access.</p>
        </div>
      </div>
      <RolesManager canReadAudit={session.permissions.includes("audit.read")} />
    </AdminShell>
  );
}
