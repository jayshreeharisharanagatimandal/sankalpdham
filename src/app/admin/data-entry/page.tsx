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
    <AdminShell
      activePath="/admin/data-entry"
      session={session}
      title="Data Entry"
    >
      <div className="admin-heading">
        <div>
          <p className="admin-eyebrow">DATA ENTRY</p>
          <h1>Data entry workspace</h1>
          <p>
            Signed in as <strong>{session.roleName}</strong> (
            {canWrite ? "Read & write access" : "Read-only access"}).
          </p>
        </div>
      </div>
      <section className="admin-card-white">
        <h2>Ready for data entry modules</h2>
        <p className="admin-muted">
          Only users whose role includes <code>data_entry.view</code> can open
          this page. Write actions require <code>data_entry.write</code>.
        </p>
      </section>
    </AdminShell>
  );
}
