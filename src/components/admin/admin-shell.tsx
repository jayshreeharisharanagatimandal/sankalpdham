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
        <div className="admin-sidebar-top">
          <Link className="admin-brand" href="/admin">
            <strong>Sankalpdham</strong>
          </Link>
          <form
            action="/api/admin/auth/logout"
            className="admin-logout-mobile"
            method="post"
          >
            <button type="submit">Sign out</button>
          </form>
        </div>
        <p className="admin-nav-label">WORKSPACE</p>
        <nav className="admin-nav" aria-label="Admin navigation">
          {perms.has("dashboard.view") ? (
            <Link
              className={activePath === "/admin" ? "selected" : undefined}
              href="/admin"
            >
              Overview
            </Link>
          ) : null}
          {perms.has("data_entry.view") ? (
            <Link
              className={
                activePath === "/admin/data-entry" ? "selected" : undefined
              }
              href="/admin/data-entry"
            >
              Data Entry
            </Link>
          ) : null}
          {perms.has("users.read") ? (
            <Link
              className={activePath === "/admin/users" ? "selected" : undefined}
              href="/admin/users"
            >
              Users
            </Link>
          ) : null}
          {perms.has("roles.manage") ? (
            <Link
              className={activePath === "/admin/roles" ? "selected" : undefined}
              href="/admin/roles"
            >
              Roles &amp; permissions
            </Link>
          ) : null}
        </nav>
        <form
          action="/api/admin/auth/logout"
          className="admin-logout"
          method="post"
        >
          <button type="submit">Sign out</button>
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
          </div>
        </header>
        <div className="admin-dashboard">{children}</div>
      </main>
    </div>
  );
}
