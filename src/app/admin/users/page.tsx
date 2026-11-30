import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AdminShell } from "@/components/admin/admin-shell";
import { UsersManager } from "@/components/admin/users-manager";
import { getAdminSession } from "@/lib/auth/admin";

export const instant = false;

export default async function AdminUsersPage() {
  await connection();
  const session = await getAdminSession();
  if (!session) redirect("/admin/login");
  if (!session.permissions.includes("users.read")) redirect("/admin");

  return (
    <AdminShell activePath="/admin/users" session={session} title="Users">
      <div className="admin-heading">
        <div>
          <p className="admin-eyebrow">ACCESS CONTROL</p>
          <h1>Users &amp; roles</h1>
          <p>Manage user accounts, role assignments, and active status.</p>
        </div>
      </div>
      <UsersManager
        canManage={session.permissions.includes("users.manage")}
        currentUserId={session.userId}
        currentUserRole={session.role}
      />
    </AdminShell>
  );
}
