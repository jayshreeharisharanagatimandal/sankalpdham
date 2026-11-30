import Link from "next/link";
import type { ReactNode } from "react";
import type { AdminSession } from "@/lib/auth/admin";

type AdminShellProps = {
  session: AdminSession;
  activePath: "/admin" | "/admin/data-entry" | "/admin/users" | "/admin/roles";
  title: string;
  children: ReactNode;
};

export function AdminShell({
  session,
  activePath,
  title,
  children,
}: AdminShellProps) {
  const perms = new Set(session.permissions);

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <Link className="admin-brand" href="/admin">
          <span>S</span>
          <strong>Sankalpdham</strong>
        </Link>
        <p className="admin-nav-label">WORKSPACE</p>
        <nav className="admin-nav" aria-label="Admin navigation">
          {perms.has("dashboard.view") ? (
            <Link
              className={activePath === "/admin" ? "selected" : undefined}
              href="/admin"
            >
              <span>◫</span> Overview
            </Link>
          ) : null}
          {perms.has("data_entry.view") ? (
            <Link
              className={
                activePath === "/admin/data-entry" ? "selected" : undefined
              }
              href="/admin/data-entry"
            >
              <span>✎</span> Data Entry
            </Link>
          ) : null}
          {perms.has("users.read") ? (
            <Link
              className={activePath === "/admin/users" ? "selected" : undefined}
              href="/admin/users"
            >
              <span>♙</span> Users
            </Link>
          ) : null}
          {perms.has("roles.manage") ? (
            <Link
              className={activePath === "/admin/roles" ? "selected" : undefined}
              href="/admin/roles"
            >
              <span>◇</span> Roles &amp; permissions
            </Link>
          ) : null}
        </nav>
        <form
          action="/api/admin/auth/logout"
          className="admin-logout"
          method="post"
        >
          <button type="submit">↗ &nbsp; Sign out</button>
        </form>
      </aside>
      <main className="admin-content">
        <header className="admin-topbar">
          <span>
            Workspace <span className="slash">/</span> <strong>{title}</strong>
          </span>
          <div className="admin-user">
            <span>
              <strong>{session.email}</strong>
              <small>{session.roleName}</small>
            </span>
            <b>{session.email.slice(0, 1).toUpperCase() || "A"}</b>
          </div>
        </header>
        <div className="admin-dashboard">{children}</div>
      </main>
    </div>
  );
}
