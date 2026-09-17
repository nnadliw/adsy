import { db } from "@/db/client";
import { importBatches } from "@/db/schema/website";
import { landingPages } from "@/db/schema/master-data";
import { eq } from "drizzle-orm";
import { getCurrentSession } from "@/modules/auth/session";
import { redirect } from "next/navigation";
import { StagedDataSchema } from "@/modules/imports/domain/staging-schema";
import Link from "next/link";

export default async function PreviewBatchPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getCurrentSession();
  if (
    !session ||
    (session.user.role !== "ADMIN" && session.user.role !== "OPERATOR")
  ) {
    redirect("/dashboard");
  }

  const { id } = await params;

  const batch = await db.query.importBatches.findFirst({
    where: eq(importBatches.id, id),
  });

  if (!batch || batch.status !== "PENDING_REVIEW") {
    redirect("/imports");
  }

  const lp = await db.query.landingPages.findFirst({
    where: eq(landingPages.id, batch.landingPageId),
  });

  // Parse stagedData with strict Zod decoder
  const stagedDataResult = StagedDataSchema.safeParse(batch.stagedData);
  if (!stagedDataResult.success) {
    return (
      <div className="p-6 text-red-600 bg-red-50 rounded-md">
        Failed to parse staged data. The data might be corrupted.
      </div>
    );
  }

  const stagedData = stagedDataResult.data;

  const fmtDate = (d: Date | string | null) => {
    if (!d) return "-";
    const date = new Date(d);
    return (
      new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Jakarta",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }).format(date) + " WIB"
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Import Preview</h1>
          <p className="text-slate-500">
            Review the extracted rows before confirming the import.
          </p>
        </div>
        <div className="flex gap-3">
          <Link
            href="/imports"
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border rounded-md hover:bg-slate-50"
          >
            Cancel
          </Link>
          <button
            disabled
            className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md opacity-50 cursor-not-allowed"
            title="Confirm operation is disabled in Checkpoint 3.3"
          >
            Confirm Import
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-lg shadow-sm border">
          <div className="text-xs text-slate-500 font-semibold uppercase">
            Status
          </div>
          <div className="mt-1 flex items-center gap-2">
            <span className="inline-flex items-center rounded-full bg-yellow-100 px-2.5 py-0.5 text-xs font-medium text-yellow-800">
              PENDING_REVIEW
            </span>
          </div>
        </div>
        <div className="bg-white p-4 rounded-lg shadow-sm border">
          <div className="text-xs text-slate-500 font-semibold uppercase">
            Filename
          </div>
          <div
            className="mt-1 text-sm font-medium truncate"
            title={batch.fileName}
          >
            {batch.fileName}
          </div>
        </div>
        <div className="bg-white p-4 rounded-lg shadow-sm border">
          <div className="text-xs text-slate-500 font-semibold uppercase">
            Export Timestamp
          </div>
          <div className="mt-1 text-sm font-medium">
            {fmtDate(batch.fileTimestamp)}
          </div>
        </div>
        <div className="bg-white p-4 rounded-lg shadow-sm border">
          <div className="text-xs text-slate-500 font-semibold uppercase">
            Landing Page
          </div>
          <div className="mt-1 text-sm font-medium">
            {lp?.name || "Unknown"}
          </div>
        </div>

        <div className="bg-white p-4 rounded-lg shadow-sm border">
          <div className="text-xs text-slate-500 font-semibold uppercase">
            Total Rows
          </div>
          <div className="mt-1 text-2xl font-bold">{batch.totalRows}</div>
        </div>
        <div className="bg-white p-4 rounded-lg shadow-sm border">
          <div className="text-xs text-slate-500 font-semibold uppercase">
            Valid Rows
          </div>
          <div className="mt-1 text-2xl font-bold text-green-600">
            {batch.validCount}
          </div>
        </div>
        <div className="bg-white p-4 rounded-lg shadow-sm border">
          <div className="text-xs text-slate-500 font-semibold uppercase">
            Rejected Rows
          </div>
          <div className="mt-1 text-2xl font-bold text-red-600">
            {batch.rejectedCount}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow-sm border overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="px-4 py-3 text-left font-semibold">Row</th>
                <th className="px-4 py-3 text-left font-semibold">
                  Invoice ID
                </th>
                <th className="px-4 py-3 text-left font-semibold">Date</th>
                <th className="px-4 py-3 text-left font-semibold">Status</th>
                <th className="px-4 py-3 text-left font-semibold">
                  Revenue (Rp)
                </th>
                <th className="px-4 py-3 text-left font-semibold">
                  UTM Campaign
                </th>
                <th className="px-4 py-3 text-left font-semibold">
                  Validation
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {stagedData.rows.map((row, i) => (
                <tr key={i} className={row.isValid ? "" : "bg-red-50/50"}>
                  <td className="px-4 py-3 text-slate-500">
                    {row.sourceRowNumber}
                  </td>
                  <td className="px-4 py-3">{row.invoiceId || "-"}</td>
                  <td className="px-4 py-3">
                    {row.transactionDate
                      ? fmtDate(new Date(row.transactionDate))
                      : "-"}
                  </td>
                  <td className="px-4 py-3">
                    {row.canonicalStatus ? (
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                          row.canonicalStatus === "SUCCESS"
                            ? "bg-green-100 text-green-800"
                            : "bg-yellow-100 text-yellow-800"
                        }`}
                      >
                        {row.canonicalStatus}
                      </span>
                    ) : (
                      <span className="text-slate-500">
                        {row.rawPaymentStatus || "-"}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {row.canonicalRevenue
                      ? row.canonicalRevenue.toLocaleString("id-ID")
                      : "-"}
                  </td>
                  <td
                    className="px-4 py-3 truncate max-w-[200px]"
                    title={row.rawUtmCampaign || ""}
                  >
                    {row.rawUtmCampaign || "-"}
                  </td>
                  <td className="px-4 py-3">
                    {row.isValid ? (
                      <span className="text-green-600 font-medium text-xs">
                        Valid
                      </span>
                    ) : (
                      <div className="flex flex-col gap-1">
                        <span className="text-red-600 font-medium text-xs">
                          Rejected
                        </span>
                        {row.reasons.map((r, idx) => (
                          <span key={idx} className="text-[10px] text-red-500">
                            • {r}
                          </span>
                        ))}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {stagedData.rows.length === 0 && (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-8 text-center text-slate-500"
                  >
                    No transaction rows found
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
