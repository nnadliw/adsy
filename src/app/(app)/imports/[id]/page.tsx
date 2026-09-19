import { getCurrentSession } from "@/modules/auth/session";
import { redirect } from "next/navigation";
import {
  StagedDataSchema,
  ReconciliationOutcomesSchema,
} from "@/modules/imports/domain/staging-schema";
import {
  getLifecycleLabel,
  getOutcomeLabel,
} from "@/modules/imports/presentation/labels";
import Link from "next/link";
import { ConfirmForm } from "./confirm-form";
import { ImportQueriesService } from "@/modules/imports/application/queries";

export default async function BatchDetailPage({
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

  const queries = new ImportQueriesService();
  const batch = await queries.getBatchDetail(session.user.id, id);

  if (!batch) {
    redirect("/imports");
  }

  // Parse stagedData with strict Zod decoder
  const stagedDataResult = StagedDataSchema.safeParse(batch.stagedData);
  if (!stagedDataResult.success) {
    return (
      <div className="p-6 max-w-5xl mx-auto space-y-4">
        <Link
          href="/imports"
          className="text-sm text-indigo-600 hover:underline"
        >
          &larr; Kembali ke Riwayat
        </Link>
        <div className="p-6 text-red-600 bg-red-50 rounded-md border border-red-200">
          <strong>Error:</strong> Data staged tidak valid atau corrupt.
        </div>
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
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }).format(date) + " WIB"
    );
  };

  const fmtDateOnly = (d: string | null) => {
    if (!d) return "-";
    // d is expected to be a YYYY-MM-DD string from the database
    const parts = d.split("-");
    if (parts.length === 3) {
      return `${parts[2]}-${parts[1]}-${parts[0]}`;
    }
    const date = new Date(d);
    const day = date.getDate().toString().padStart(2, "0");
    const month = (date.getMonth() + 1).toString().padStart(2, "0");
    const year = date.getFullYear();
    return `${day}-${month}-${year}`;
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Detail Import</h1>
          <div className="flex gap-4 text-sm text-slate-500 mt-1">
            <Link href="/imports" className="hover:underline">
              Riwayat Import
            </Link>
            <span>/</span>
            <span className="font-medium text-slate-700">{batch.fileName}</span>
          </div>
        </div>
        <div className="flex gap-3 items-center">
          {batch.status === "PENDING_REVIEW" && (
            <ConfirmForm batchId={batch.id} />
          )}
        </div>
      </div>

      {batch.status === "PENDING_REVIEW" && (
        <div className="p-4 bg-yellow-50 border border-yellow-200 rounded-lg text-yellow-800 text-sm">
          <strong>Perhatian:</strong> File sudah diproses dan divalidasi. Data
          valid siap dikonfirmasi. Data yang ditolak tidak akan direkonsiliasi.
          Data transaksi website belum berubah sebelum konfirmasi dilakukan.
        </div>
      )}

      {batch.status === "ABORTED" && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-red-800 text-sm">
          <strong>Dibatalkan:</strong> Batch ini tidak dilanjutkan ke proses
          rekonsiliasi.
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-lg shadow-sm border border-slate-200">
          <div className="text-xs text-slate-500 font-semibold uppercase">
            Status
          </div>
          <div className="mt-1 flex items-center gap-2">
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                batch.status === "CONFIRMED"
                  ? "bg-green-100 text-green-800"
                  : batch.status === "PENDING_REVIEW"
                    ? "bg-yellow-100 text-yellow-800"
                    : "bg-red-100 text-red-800"
              }`}
            >
              {getLifecycleLabel(batch.status)}
            </span>
          </div>
        </div>
        <div className="bg-white p-4 rounded-lg shadow-sm border border-slate-200">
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
        <div className="bg-white p-4 rounded-lg shadow-sm border border-slate-200">
          <div className="text-xs text-slate-500 font-semibold uppercase">
            Cakupan Data
          </div>
          <div className="mt-1 text-sm font-medium">
            {fmtDateOnly(batch.coverageBusinessDate)}
          </div>
        </div>
        <div className="bg-white p-4 rounded-lg shadow-sm border border-slate-200">
          <div className="text-xs text-slate-500 font-semibold uppercase">
            Waktu Export Source
          </div>
          <div className="mt-1 text-sm font-medium">
            {fmtDate(batch.fileTimestamp)}
          </div>
        </div>
        <div className="bg-white p-4 rounded-lg shadow-sm border border-slate-200">
          <div className="text-xs text-slate-500 font-semibold uppercase">
            Waktu Diunggah
          </div>
          <div className="mt-1 text-sm font-medium">
            {fmtDate(batch.createdAt)}
          </div>
        </div>
        <div className="bg-white p-4 rounded-lg shadow-sm border border-slate-200">
          <div className="text-xs text-slate-500 font-semibold uppercase">
            Landing Page
          </div>
          <div className="mt-1 text-sm font-medium">
            {batch.landingPageName || (
              <span className="text-red-500 font-bold">
                [Integritas Data Gagal] Landing Page tidak ditemukan
              </span>
            )}
          </div>
        </div>
        <div className="bg-white p-4 rounded-lg shadow-sm border border-slate-200">
          <div className="text-xs text-slate-500 font-semibold uppercase">
            Uploader
          </div>
          <div
            className="mt-1 text-sm font-medium truncate"
            title={batch.uploadedByEmail || ""}
          >
            {batch.uploadedByEmail}
          </div>
        </div>
        <div className="bg-white p-4 rounded-lg shadow-sm border border-slate-200">
          <div className="text-xs text-slate-500 font-semibold uppercase">
            Data Valid
          </div>
          <div className="mt-1 text-2xl font-bold text-green-600">
            {batch.validCount}
          </div>
        </div>
        <div className="bg-white p-4 rounded-lg shadow-sm border border-slate-200">
          <div className="text-xs text-slate-500 font-semibold uppercase">
            Data Ditolak
          </div>
          <div className="mt-1 text-2xl font-bold text-red-600">
            {batch.rejectedCount}
          </div>
        </div>

        {batch.status === "CONFIRMED" && (
          <>
            <div className="bg-white p-4 rounded-lg shadow-sm border border-slate-200">
              <div className="text-xs text-slate-500 font-semibold uppercase">
                {getOutcomeLabel("INSERTED")}
              </div>
              <div className="mt-1 text-xl font-bold text-green-600">
                {batch.insertedCount}
              </div>
            </div>
            <div className="bg-white p-4 rounded-lg shadow-sm border border-slate-200">
              <div className="text-xs text-slate-500 font-semibold uppercase">
                {getOutcomeLabel("UPDATED")}
              </div>
              <div className="mt-1 text-xl font-bold text-blue-600">
                {batch.updatedCount}
              </div>
            </div>
            <div className="bg-white p-4 rounded-lg shadow-sm border border-slate-200">
              <div className="text-xs text-slate-500 font-semibold uppercase">
                {getOutcomeLabel("UNCHANGED")}
              </div>
              <div className="mt-1 text-xl font-bold text-slate-600">
                {batch.unchangedCount}
              </div>
            </div>
            <div className="bg-white p-4 rounded-lg shadow-sm border border-slate-200">
              <div className="text-xs text-slate-500 font-semibold uppercase">
                {getOutcomeLabel("STALE")}
              </div>
              <div className="mt-1 text-xl font-bold text-orange-600">
                {batch.staleCount}
              </div>
            </div>
            <div className="bg-white p-4 rounded-lg shadow-sm border border-slate-200">
              <div className="text-xs text-slate-500 font-semibold uppercase">
                {getOutcomeLabel("CONFLICT")}
              </div>
              <div className="mt-1 text-xl font-bold text-red-600">
                {batch.conflictCount}
              </div>
            </div>
          </>
        )}
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="px-4 py-3 text-left font-semibold">Baris</th>
                <th className="px-4 py-3 text-left font-semibold">
                  Invoice ID
                </th>
                <th className="px-4 py-3 text-left font-semibold">
                  Tanggal Transaksi
                </th>
                <th className="px-4 py-3 text-left font-semibold">Status</th>
                <th className="px-4 py-3 text-left font-semibold">
                  Revenue (Rp)
                </th>
                <th className="px-4 py-3 text-left font-semibold">
                  UTM Source
                </th>
                <th className="px-4 py-3 text-left font-semibold">
                  UTM Medium
                </th>
                <th className="px-4 py-3 text-left font-semibold">
                  UTM Campaign
                </th>
                <th className="px-4 py-3 text-left font-semibold">UTM Term</th>
                <th className="px-4 py-3 text-left font-semibold">
                  UTM Content
                </th>
                <th className="px-4 py-3 text-left font-semibold">UTM ID</th>
                <th className="px-4 py-3 text-left font-semibold">Validasi</th>
                {batch.status === "CONFIRMED" && (
                  <th className="px-4 py-3 text-left font-semibold">
                    Hasil Rekonsiliasi
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {stagedData.rows.map((row, i) => (
                <tr key={i} className={row.isValid ? "" : "bg-red-50/50"}>
                  <td className="px-4 py-3 text-slate-500">
                    {row.sourceRowNumber}
                  </td>
                  <td className="px-4 py-3 font-medium">
                    {row.invoiceId || "-"}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {row.transactionDate ? fmtDate(row.transactionDate) : "-"}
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
                    className="px-4 py-3 truncate max-w-[150px]"
                    title={row.rawUtmSource || ""}
                  >
                    {row.rawUtmSource || "-"}
                  </td>
                  <td
                    className="px-4 py-3 truncate max-w-[150px]"
                    title={row.rawUtmMedium || ""}
                  >
                    {row.rawUtmMedium || "-"}
                  </td>
                  <td
                    className="px-4 py-3 truncate max-w-[150px]"
                    title={row.rawUtmCampaign || ""}
                  >
                    {row.rawUtmCampaign || "-"}
                  </td>
                  <td
                    className="px-4 py-3 truncate max-w-[150px]"
                    title={row.rawUtmTerm || ""}
                  >
                    {row.rawUtmTerm || "-"}
                  </td>
                  <td
                    className="px-4 py-3 truncate max-w-[150px]"
                    title={row.rawUtmContent || ""}
                  >
                    {row.rawUtmContent || "-"}
                  </td>
                  <td
                    className="px-4 py-3 truncate max-w-[150px]"
                    title={row.rawUtmId || ""}
                  >
                    {row.rawUtmId || "-"}
                  </td>
                  <td className="px-4 py-3 max-w-xs">
                    {row.isValid ? (
                      <span className="text-green-600 font-medium text-xs">
                        Valid
                      </span>
                    ) : (
                      <div className="flex flex-col gap-1">
                        <span className="text-red-600 font-medium text-xs">
                          Ditolak
                        </span>
                        {row.reasons.map((r, idx) => (
                          <span
                            key={idx}
                            className="text-[10px] text-red-500 leading-tight"
                          >
                            • {r}
                          </span>
                        ))}
                      </div>
                    )}
                  </td>
                  {batch.status === "CONFIRMED" && (
                    <td className="px-4 py-3 max-w-[250px]">
                      {(() => {
                        if (!row.isValid)
                          return <span className="text-slate-400">-</span>;
                        const parsedOutcomes =
                          ReconciliationOutcomesSchema.safeParse(
                            batch.reconciliationOutcomes,
                          );
                        if (!parsedOutcomes.success)
                          return (
                            <span
                              className="text-red-500 font-bold"
                              title="Malformed outcome data"
                            >
                              ERR
                            </span>
                          );
                        const outcomes = parsedOutcomes.data;
                        const res = outcomes.rows.find(
                          (r) =>
                            r.sourceRowNumber === row.sourceRowNumber &&
                            r.invoiceId === row.invoiceId,
                        );
                        if (!res)
                          return <span className="text-slate-400">-</span>;

                        if (res.outcome === "CONFLICT") {
                          return (
                            <div className="flex flex-col gap-1">
                              <span className="text-red-600 font-medium text-xs">
                                {getOutcomeLabel("CONFLICT")}
                              </span>
                              <span className="text-[10px] text-red-500 leading-tight">
                                Waktu export source identik dengan data saat
                                ini, namun konten transaksi berbeda. Tidak ada
                                perubahan yang disimpan.
                              </span>
                            </div>
                          );
                        }
                        if (res.outcome === "STALE") {
                          return (
                            <div className="flex flex-col gap-1">
                              <span className="text-orange-600 font-medium text-xs">
                                {getOutcomeLabel("STALE")}
                              </span>
                              <span className="text-[10px] text-orange-500 leading-tight">
                                Data yang diunggah lebih usang dari data saat
                                ini. Tidak ada perubahan yang disimpan.
                              </span>
                            </div>
                          );
                        }

                        const colorMap: Record<string, string> = {
                          INSERTED: "text-green-600",
                          UPDATED: "text-blue-600",
                          UNCHANGED: "text-slate-600",
                        };
                        return (
                          <span
                            className={`font-medium text-xs ${colorMap[res.outcome] || "text-slate-600"}`}
                          >
                            {getOutcomeLabel(res.outcome)}
                          </span>
                        );
                      })()}
                    </td>
                  )}
                </tr>
              ))}
              {stagedData.rows.length === 0 && (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-8 text-center text-slate-500"
                  >
                    Tidak ada baris transaksi yang ditemukan.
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
