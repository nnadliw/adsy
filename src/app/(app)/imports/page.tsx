import { db } from "@/db/client";
import { landingPages } from "@/db/schema/master-data";
import { eq } from "drizzle-orm";
import { getCurrentSession } from "@/modules/auth/session";
import { redirect } from "next/navigation";
import { UploadForm } from "./upload-form";
import { ImportQueriesService } from "@/modules/imports/application/queries";
import { Pagination } from "@/components/ui/pagination";
import Link from "next/link";
import { getLifecycleLabel } from "@/modules/imports/presentation/labels";

export default async function ImportWebsitePage({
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

  const activeLandingPages = await db.query.landingPages.findMany({
    where: eq(landingPages.status, "ACTIVE"),
    orderBy: (landingPages, { asc }) => [asc(landingPages.name)],
  });

  const searchParamsObj = await searchParams;
  const pageParam = searchParamsObj.page;
  const page = Array.isArray(pageParam)
    ? parseInt(pageParam[0], 10)
    : parseInt(pageParam || "1", 10);

  const queries = new ImportQueriesService();
  const history = await queries.getImportHistory(session.user.id, {
    page: isNaN(page) ? 1 : page,
    pageSize: 20,
  });

  return (
    <div className="space-y-8 max-w-5xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          Import Website Workbook
        </h1>
        <p className="text-slate-500">
          Upload an operational .xlsx workbook to stage the data for review. No
          transactions will be created until confirmed.
        </p>
      </div>

      <div className="max-w-2xl">
        <UploadForm landingPages={activeLandingPages} />
      </div>

      <div className="pt-8 border-t border-slate-200">
        <h2 className="text-xl font-semibold mb-4">Riwayat Import</h2>

        {history.data.length === 0 ? (
          <div className="text-center p-8 bg-slate-50 rounded-lg border border-slate-200">
            <p className="text-slate-500">Belum ada riwayat import.</p>
          </div>
        ) : (
          <div className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-xs text-slate-500 uppercase bg-slate-50 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3 font-medium">File</th>
                    <th className="px-4 py-3 font-medium">Landing Page</th>
                    <th className="px-4 py-3 font-medium">Waktu Upload</th>
                    <th className="px-4 py-3 font-medium">
                      Waktu Export Source
                    </th>
                    <th className="px-4 py-3 font-medium">Uploader</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium text-right">
                      Valid/Reject
                    </th>
                    <th className="px-4 py-3 font-medium"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {history.data.map((batch) => (
                    <tr key={batch.id} className="hover:bg-slate-50">
                      <td
                        className="px-4 py-3 font-medium text-slate-900 truncate max-w-[200px]"
                        title={batch.fileName}
                      >
                        {batch.fileName}
                      </td>
                      <td className="px-4 py-3">
                        {batch.landingPageName || (
                          <span className="text-slate-400 italic">
                            Unknown Landing Page
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-500">
                        {new Intl.DateTimeFormat("id-ID", {
                          timeZone: "Asia/Jakarta",
                          day: "2-digit",
                          month: "2-digit",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        }).format(new Date(batch.createdAt))}
                      </td>
                      <td className="px-4 py-3 text-slate-500">
                        {batch.fileTimestamp
                          ? new Intl.DateTimeFormat("id-ID", {
                              timeZone: "Asia/Jakarta",
                              day: "2-digit",
                              month: "2-digit",
                              year: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            }).format(new Date(batch.fileTimestamp))
                          : "-"}
                      </td>
                      <td
                        className="px-4 py-3 truncate max-w-[150px]"
                        title={batch.uploadedByEmail || ""}
                      >
                        {batch.uploadedByEmail}
                      </td>
                      <td className="px-4 py-3">
                        {batch.status === "CONFIRMED" && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-green-100 text-green-800">
                            {getLifecycleLabel("CONFIRMED")}
                          </span>
                        )}
                        {batch.status === "PENDING_REVIEW" && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-yellow-100 text-yellow-800">
                            {getLifecycleLabel("PENDING_REVIEW")}
                          </span>
                        )}
                        {batch.status === "ABORTED" && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-red-100 text-red-800">
                            {getLifecycleLabel("ABORTED")}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span className="text-green-600 font-medium">
                          {batch.validCount}
                        </span>
                        <span className="text-slate-300 mx-1">/</span>
                        <span className="text-red-600 font-medium">
                          {batch.rejectedCount}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link
                          href={`/imports/${batch.id}`}
                          className="text-indigo-600 hover:text-indigo-900 font-medium"
                        >
                          Detail
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <Pagination totalPages={history.totalPages} />
          </div>
        )}
      </div>
    </div>
  );
}
