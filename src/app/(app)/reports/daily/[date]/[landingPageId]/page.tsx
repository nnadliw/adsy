import { DailyDetailClient } from "./client";
import { DailyReportQueriesService } from "@/modules/reports/application/daily-report-queries";
import { SnapshotQueriesService } from "@/modules/snapshots/application/queries";
import { requirePermission } from "@/modules/auth/session";

export default async function DailyDetailPage({
  params,
  searchParams,
}: {
  params: { date: string; landingPageId: string };
  searchParams: { [key: string]: string | string[] | undefined };
}) {
  await requirePermission("operate:snapshots");

  const { date, landingPageId } = params;

  // Validate date (YYYY-MM-DD)
  const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
  if (!dateRegex.test(date)) {
    return (
      <div role="alert" className="p-8 text-center text-red-600 font-medium">
        Tanggal tidak valid. Format harus YYYY-MM-DD.
      </div>
    );
  }
  const parsedDate = new Date(date);
  if (
    isNaN(parsedDate.getTime()) ||
    parsedDate.toISOString().slice(0, 10) !== date
  ) {
    return (
      <div role="alert" className="p-8 text-center text-red-600 font-medium">
        Tanggal kalender tidak valid (misal: 29 Februari di tahun bukan
        kabisat).
      </div>
    );
  }

  // Validate UUID
  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(landingPageId)) {
    return (
      <div role="alert" className="p-8 text-center text-red-600 font-medium">
        ID Landing Page tidak valid.
      </div>
    );
  }

  let summaryRow = null;
  let snapshotDetail = null;
  let notFoundState = false;
  let loadError = false;

  try {
    const reportService = new DailyReportQueriesService();
    const himpunanResult = await reportService.getHimpunanAllReport({
      landingPageId,
      dateFrom: date,
      dateTo: date,
      page: 1,
      pageSize: 1,
    });

    if (himpunanResult.rows.length === 0) {
      notFoundState = true;
    } else {
      summaryRow = himpunanResult.rows[0];
      const snapshotService = new SnapshotQueriesService();
      const latestSnapshot = await snapshotService.getLatestValidSnapshot(
        landingPageId,
        date,
      );

      if (latestSnapshot) {
        snapshotDetail = await snapshotService.getSnapshotDetail(
          latestSnapshot.snapshotId,
        );
      }
    }
  } catch (err) {
    console.error("PAGE ERROR:", err);
    loadError = true;
  }

  if (loadError) {
    return (
      <div
        role="alert"
        className="m-8 rounded-md border border-amber-200 bg-amber-50 p-4 text-sm font-medium text-amber-800"
      >
        Gagal memuat data detail. Silakan coba beberapa saat lagi.
      </div>
    );
  }

  if (notFoundState || !summaryRow) {
    return (
      <div className="p-12 text-center">
        <h2 className="text-lg font-semibold text-slate-900">
          Data Tidak Ditemukan
        </h2>
        <p className="mt-2 text-sm text-slate-500">
          Tidak ada data Himpunan All untuk Landing Page dan Tanggal yang
          dipilih.
        </p>
      </div>
    );
  }

  return (
    <DailyDetailClient
      date={date}
      landingPageId={landingPageId}
      summaryRow={summaryRow}
      snapshotDetail={snapshotDetail}
      searchParams={searchParams}
    />
  );
}
