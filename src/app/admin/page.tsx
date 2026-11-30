import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AdminShell } from "@/components/admin/admin-shell";
import { hasAdminPermission } from "@/lib/auth/admin";

export const instant = false;

export default async function AdminPage() {
  await connection();
  const session = await hasAdminPermission("dashboard.view");
  if (!session) redirect("/admin/login");

  const perms = new Set(session.permissions);

  return (
    <AdminShell activePath="/admin" session={session} title="Overview">
      <div className="admin-heading">
        <div>
          <p className="admin-eyebrow">YOUR WORKSPACE</p>
          <h1>Admin overview</h1>
          <p>Welcome back. Showing modules available to your role.</p>
        </div>
        <span className="admin-date">
          {new Intl.DateTimeFormat("en", {
            weekday: "short",
            month: "short",
            day: "numeric",
            year: "numeric",
          }).format(new Date())}
        </span>
      </div>
      <section className="admin-summary">
        {perms.has("data_entry.view") ? (
          <article>
            <span className="summary-icon">✎</span>
            <small>DATA ENTRY</small>
            <h2>
              <Link href="/admin/data-entry">Open Data Entry</Link>
            </h2>
            <p>
              {perms.has("data_entry.write")
                ? "Create and update project records."
                : "View project records."}
            </p>
          </article>
        ) : null}
        {perms.has("users.read") ? (
          <article>
            <span className="summary-icon">♙</span>
            <small>USER MANAGEMENT</small>
            <h2>
              <Link href="/admin/users">Manage Users</Link>
            </h2>
            <p>
              {perms.has("users.manage")
                ? "Create accounts, assign roles, and toggle status."
                : "View user directory and assigned roles."}
            </p>
          </article>
        ) : null}
        <article>
          <span className="summary-icon">◇</span>
          <small>YOUR ACCESS</small>
          <h2>{session.roleName}</h2>
          <p>{session.permissions.length} permissions enabled for your role.</p>
        </article>
      </section>
      <section className="admin-panels">
        <article className="admin-card-white">
          <h2>Role-based access</h2>
          <p className="admin-muted">
            Your interface and API access are restricted to the permissions
            assigned to <strong>{session.roleName}</strong>.
          </p>
          {perms.has("roles.manage") ? (
            <p style={{ marginTop: 12 }}>
              <Link className="admin-text-link" href="/admin/roles">
                Configure roles &amp; permissions →
              </Link>
            </p>
          ) : null}
        </article>
        <article className="admin-account-panel">
          <h2>Account details</h2>
          <p>Your current admin identity</p>
          <dl>
            <div>
              <dt>Email address</dt>
              <dd>{session.email}</dd>
            </div>
            <div>
              <dt>Assigned role</dt>
              <dd>{session.roleName}</dd>
            </div>
            <div>
              <dt>Account status</dt>
              <dd className="account-active">● Active</dd>
            </div>
          </dl>
        </article>
      </section>
      <footer className="admin-footer">
        <span>Sankalpdham Admin</span>
        <span>Local Supabase · Secured RBAC</span>
      </footer>
    </AdminShell>
  );
}
