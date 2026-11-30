import Link from "next/link";
import type { ReactNode } from "react";
import type { AdminSession } from "@/lib/auth/admin";
import { ThemeToggle } from "@/components/admin/theme-toggle";

type AdminShellProps = {
  session: AdminSession;
  activePath:
    | "/admin"
    | "/admin/analytics"
    | "/admin/data-entry"
    | "/admin/donations"
    | "/admin/expenses"
    | "/admin/users"
    | "/admin/roles";
  title: string;
  children: ReactNode;
};

const NAV_ITEMS = [
  { href: "/admin" as const, label: "Overview", perm: "dashboard.view" },
  { href: "/admin/analytics" as const, label: "Analytics", perm: "analytics.view" },
  { href: "/admin/donations" as const, label: "Donations", perm: "donations.view" },
  { href: "/admin/expenses" as const, label: "Expenses", perm: "expenses.view" },
  { href: "/admin/data-entry" as const, label: "Data Entry", perm: "data_entry.view" },
  { href: "/admin/users" as const, label: "Users", perm: "users.read" },
  { href: "/admin/roles" as const, label: "Roles & Permissions", perm: "roles.manage" },
] satisfies { href: AdminShellProps["activePath"]; label: string; perm: string }[];

export function AdminShell({ session, activePath, title, children }: AdminShellProps) {
  const perms = new Set(session.permissions);
  const visibleNav = NAV_ITEMS.filter((item) => perms.has(item.perm));

  return (
    <div className="admin-shell">
      {/* ── Desktop sidebar ── */}
      <aside className="admin-sidebar">
        <Link className="admin-brand" href="/admin">
          <div className="admin-brand-mark">S</div>
          <span>Sankalpdham</span>
        </Link>

        <p className="admin-nav-section">Menu</p>
        <nav className="admin-nav">
          {visibleNav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`admin-nav-item${activePath === item.href ? " active" : ""}`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="admin-sidebar-footer">
          <div style={{ marginBottom: 10 }}>
            <ThemeToggle />
          </div>
          <div className="admin-sidebar-user">
            <strong>{session.email}</strong>
            <small>{session.roleName}</small>
          </div>
          <form action="/api/admin/auth/logout" className="admin-signout-form" method="post">
            <button type="submit">Sign out</button>
          </form>
        </div>
      </aside>

      {/* ── Mobile header ── */}
      <div className="admin-mobile-header">
        <div className="admin-mobile-header-top">
          <Link className="admin-brand" href="/admin">
            <div className="admin-brand-mark">S</div>
            <span>Sankalpdham</span>
          </Link>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <ThemeToggle />
            <form action="/api/admin/auth/logout" method="post">
              <button className="admin-btn-secondary" type="submit" style={{ height: 32, fontSize: 12 }}>
                Sign out
              </button>
            </form>
          </div>
        </div>
        <nav className="admin-mobile-nav">
          {visibleNav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`admin-mobile-nav-item${activePath === item.href ? " active" : ""}`}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </div>

      {/* ── Content ── */}
      <main className="admin-content">
        {/* Desktop topbar */}
        <header className="admin-topbar">
          <span className="admin-topbar-breadcrumb">
            Workspace <span style={{ color: "var(--text-xmuted)", margin: "0 6px" }}>/</span>
            <strong>{title}</strong>
          </span>
          <div className="admin-topbar-right" style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <ThemeToggle />
            <div className="admin-topbar-user">
              <span className="admin-topbar-email">{session.email}</span>
              <div className="admin-topbar-avatar">
                {session.email.slice(0, 1).toUpperCase()}
              </div>
            </div>
          </div>
        </header>

        <div className="admin-page">{children}</div>
      </main>
    </div>
  );
}
