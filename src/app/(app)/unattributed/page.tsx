import { getCurrentSession } from "@/modules/auth/session";
import { redirect } from "next/navigation";
import { db } from "@/db/client";
import { UnattributedQueriesService } from "@/modules/attribution/application/unattributed-queries";
import { UnattributedClient } from "./client";
import { landingPages } from "@/db/schema/master-data";
import { eq } from "drizzle-orm";

export default async function UnattributedPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const session = await getCurrentSession();
  if (
    !session ||
    (session.user.role !== "ADMIN" && session.user.role !== "OPERATOR")
  ) {
    redirect("/dashboard");
  }

  const searchParamsObj = await searchParams;
  const pageParam = searchParamsObj.page;
  const page = Array.isArray(pageParam)
    ? parseInt(pageParam[0], 10)
    : parseInt(pageParam || "1", 10);

  const landingPageIdParam = searchParamsObj.lp;
  const landingPageId =
    typeof landingPageIdParam === "string" ? landingPageIdParam : undefined;

  const invoiceIdParam = searchParamsObj.inv;
  const invoiceIdSearch =
    typeof invoiceIdParam === "string" ? invoiceIdParam : undefined;

  const utmStatusParam = searchParamsObj.utm;
  const utmStatus =
    utmStatusParam === "HAS_UTM" || utmStatusParam === "NO_UTM"
      ? utmStatusParam
      : undefined;

  const queries = new UnattributedQueriesService();
  const { data, totalPages } = await queries.getUnattributedTransactions({
    page: isNaN(page) ? 1 : page,
    pageSize: 20,
    landingPageId,
    invoiceIdSearch,
    utmStatus,
  });

  const activeLandingPages = await db.query.landingPages.findMany({
    where: eq(landingPages.status, "ACTIVE"),
    orderBy: (landingPages, { asc }) => [asc(landingPages.name)],
  });

  return (
    <UnattributedClient
      data={data}
      totalPages={totalPages}

      landingPages={activeLandingPages}
      userRole={session.user.role}
    />
  );
}
