import { redirect } from "next/navigation";
import { connection } from "next/server";
import { DonationsManager } from "@/components/admin/donations-manager";
import { PageHeading } from "@/components/admin/page-heading";
import { getAdminSession } from "@/lib/auth/admin";
import { getT } from "@/lib/i18n/server";

export const instant = false;

export default async function AdminDonationsPage(props: PageProps<"/admin/donations">) {
  await connection();
  const session = await getAdminSession();
  if (!session) redirect("/admin/login");
  if (!session.permissions.includes("donations.view")) redirect("/admin");

  const [{ add }, { t }] = await Promise.all([props.searchParams, getT()]);

  return (
    <>
      <PageHeading text={t("donationsSub")} title={t("nav.donations")} />
      <DonationsManager canWrite={session.permissions.includes("donations.write")} startAdding={add === "1"} />
    </>
  );
}
