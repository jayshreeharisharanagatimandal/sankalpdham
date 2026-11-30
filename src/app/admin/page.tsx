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
      <div className="admin-page-header">
        <div className="admin-page-title-group">
          <span className="admin-page-eyebrow">Your workspace</span>
          <h1 className="admin-page-title">Overview</h1>
          <p className="admin-page-desc">Welcome back, {session.email}</p>
        </div>
        <span style={{ fontSize: 13, color: "var(--text-muted)" }}>
          {new Intl.DateTimeFormat("en-IN", {
            weekday: "short",
            day: "numeric",
            month: "short",
            year: "numeric",
          }).format(new Date())}
        </span>
      </div>

      {/* Stats */}
      <div className="admin-stats-grid">
        <div className="admin-stat-card">
          <span className="admin-stat-label">Role</span>
          <span className="admin-stat-value" style={{ fontSize: 18 }}>{session.roleName}</span>
          <span className="admin-stat-sub">Your admin access level</span>
        </div>
        <div className="admin-stat-card">
          <span className="admin-stat-label">Permissions</span>
          <span className="admin-stat-value">{session.permissions.length}</span>
          <span className="admin-stat-sub">Capabilities enabled</span>
        </div>
      </div>

      {/* Quick access */}
      <div className="admin-section-label">Quick access</div>
      <div className="admin-section-grid">
        {perms.has("analytics.view") && (
          <div className="admin-card">
            <h2 className="admin-card-title">Analytics</h2>
            <p className="admin-card-desc">
              Compare income and expenses side by side with date duration and mode filters.
            </p>
            <Link className="admin-btn-primary" href="/admin/analytics"
              style={{ display: "inline-flex", textDecoration: "none" }}>
              Open Analytics
            </Link>
          </div>
        )}
        {perms.has("donations.view") && (
          <div className="admin-card">
            <h2 className="admin-card-title">Donations</h2>
            <p className="admin-card-desc">
              {perms.has("donations.write")
                ? "Record donor contributions and receipts."
                : "View recorded donations (read-only)."}
            </p>
            <Link className="admin-btn-primary" href="/admin/donations"
              style={{ display: "inline-flex", textDecoration: "none" }}>
              Open Donations
            </Link>
          </div>
        )}
        {perms.has("expenses.view") && (
          <div className="admin-card">
            <h2 className="admin-card-title">Expenses</h2>
            <p className="admin-card-desc">
              {perms.has("expenses.write")
                ? "Log expenses and upload bill or receipt proof."
                : "View recorded expenses (read-only)."}
            </p>
            <Link className="admin-btn-primary" href="/admin/expenses"
              style={{ display: "inline-flex", textDecoration: "none" }}>
              Open Expenses
            </Link>
          </div>
        )}
        {perms.has("data_entry.view") && (
          <div className="admin-card">
            <h2 className="admin-card-title">Data Entry</h2>
            <p className="admin-card-desc">
              {perms.has("data_entry.write")
                ? "Create and update project records."
                : "View project records (read-only)."}
            </p>
            <Link className="admin-btn-primary" href="/admin/data-entry"
              style={{ display: "inline-flex", textDecoration: "none" }}>
              Open Data Entry
            </Link>
          </div>
        )}
        {perms.has("users.read") && (
          <div className="admin-card">
            <h2 className="admin-card-title">Users</h2>
            <p className="admin-card-desc">
              {perms.has("users.manage")
                ? "Create accounts, assign roles, enable or disable users."
                : "View the user directory and assigned roles."}
            </p>
            <Link className="admin-btn-primary" href="/admin/users"
              style={{ display: "inline-flex", textDecoration: "none" }}>
              Manage Users
            </Link>
          </div>
        )}
        {perms.has("roles.manage") && (
          <div className="admin-card">
            <h2 className="admin-card-title">Roles & Permissions</h2>
            <p className="admin-card-desc">
              Create roles, define permissions, and control what each role can access.
            </p>
            <Link className="admin-btn-primary" href="/admin/roles"
              style={{ display: "inline-flex", textDecoration: "none" }}>
              Manage Roles
            </Link>
          </div>
        )}
      </div>

      {/* Account details */}
      <div className="admin-account-panel">
        <h2>Account details</h2>
        <p>Your current admin identity</p>
        <dl className="admin-dl">
          <div className="admin-dl-row">
            <dt className="admin-dl-dt">Email</dt>
            <dd className="admin-dl-dd">{session.email}</dd>
          </div>
          <div className="admin-dl-row">
            <dt className="admin-dl-dt">Role</dt>
            <dd className="admin-dl-dd">{session.roleName}</dd>
          </div>
          <div className="admin-dl-row">
            <dt className="admin-dl-dt">Status</dt>
            <dd className="admin-dl-dd"><span className="badge badge-green">Active</span></dd>
          </div>
        </dl>
      </div>

      <footer className="admin-footer">
        <span>Sankalpdham Admin</span>
        <span>Secured RBAC · Local Supabase</span>
      </footer>
    </AdminShell>
  );
}
