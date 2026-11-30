import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AnalyticsBoard } from "@/components/admin/analytics-board";
import { PageHeading } from "@/components/admin/page-heading";
import { getAdminSession } from "@/lib/auth/admin";
import { getT } from "@/lib/i18n/server";

export const instant = false;

export default async function AdminAnalyticsPage() {
  await connection();
  const session = await getAdminSession();
  if (!session) redirect("/admin/login");
  if (!session.permissions.includes("analytics.view")) redirect("/admin");
  const { t } = await getT();

  return (
    <>
      <PageHeading text={t("reportsSub")} title={t("nav.reports")} />
      <AnalyticsBoard />
    </>
  );
}
