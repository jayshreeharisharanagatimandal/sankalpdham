import { redirect } from "next/navigation";
import { connection } from "next/server";
import { PageHeading } from "@/components/admin/page-heading";
import { getAdminSession } from "@/lib/auth/admin";

export const instant = false;

export default async function AdminDataEntryPage() {
  await connection();
  const session = await getAdminSession();
  if (!session) redirect("/admin/login");
  if (!session.permissions.includes("data_entry.view")) redirect("/admin");

  const canWrite = session.permissions.includes("data_entry.write");

  return (
    <>
      <PageHeading
        text={`${session.roleName} — ${canWrite ? "read & write access" : "read-only access"}.`}
        title="Data Entry"
      />
      <div className="s-card">
        <h2 className="s-card-title">Ready for data entry modules</h2>
        <p className="s-muted">
          Only users with the <strong>data_entry.view</strong> permission can access
          this workspace. Write actions require <strong>data_entry.write</strong>.
        </p>
      </div>
    </>
  );
}
