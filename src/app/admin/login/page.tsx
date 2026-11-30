import { redirect } from "next/navigation";
import { connection } from "next/server";
import { LoginForm } from "@/components/admin/login-form";
import { ThemeToggle } from "@/components/admin/theme-toggle";
import { getAdminSession } from "@/lib/auth/admin";
import { isSupabasePublicConfigConfigured } from "@/lib/supabase/config";

export const instant = false;

export default async function AdminLoginPage() {
  await connection();

  if (!isSupabasePublicConfigConfigured()) {
    return (
      <main className="admin-auth-page">
        <div className="admin-auth-card">
          <div className="admin-auth-logo">
            <div className="admin-auth-logo-mark">S</div>
            <span className="admin-auth-logo-name">Sankalpdham</span>
          </div>
          <h1 className="admin-auth-title">Setup required</h1>
          <p className="admin-auth-sub">
            Add your Supabase URL and keys to <code>.env.local</code>, then restart the app.
          </p>
        </div>
      </main>
    );
  }

  const session = await getAdminSession();
  if (session?.permissions.includes("dashboard.view")) redirect("/admin");

  return (
    <main className="admin-auth-page">
      <div className="admin-auth-card">
        <div className="admin-auth-logo" style={{ justifyContent: "space-between", width: "100%" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div className="admin-auth-logo-mark">S</div>
            <span className="admin-auth-logo-name">Sankalpdham</span>
          </div>
          <ThemeToggle />
        </div>
        <h1 className="admin-auth-title">Admin sign in</h1>
        <p className="admin-auth-sub">Authorized administrators only.</p>
        <LoginForm />
      </div>
    </main>
  );
}
