import { db } from "@/db/client";
import { landingPages } from "@/db/schema/master-data";
import { eq } from "drizzle-orm";
import { getCurrentSession } from "@/modules/auth/session";
import { redirect } from "next/navigation";
import { UploadForm } from "./upload-form";

export default async function ImportWebsitePage() {
  const session = await getCurrentSession();
  if (
    !session ||
    (session.user.role !== "ADMIN" && session.user.role !== "OPERATOR")
  ) {
    redirect("/dashboard");
  }

  const activeLandingPages = await db.query.landingPages.findMany({
    where: eq(landingPages.status, "ACTIVE"),
    orderBy: (landingPages, { asc }) => [asc(landingPages.name)],
  });

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          Import Website Workbook
        </h1>
        <p className="text-slate-500">
          Upload an operational .xlsx workbook to stage the data for review. No
          transactions will be created until confirmed.
        </p>
      </div>

      <UploadForm landingPages={activeLandingPages} />
    </div>
  );
}
