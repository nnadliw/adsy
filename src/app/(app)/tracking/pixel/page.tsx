import { requirePermission } from "@/modules/auth/session";
import { db } from "@/db/client";
import { eq, desc } from "drizzle-orm";
import { landingPages } from "@/db/schema/master-data";
import { getPixelSnapshotPreview } from "@/modules/snapshots/application/preview-service";
import { SnapshotQueriesService } from "@/modules/snapshots/application/queries";
import type {
  Paginated,
  SnapshotHistoryRow,
} from "@/modules/snapshots/application/queries";
import { PixelClient } from "./client";
import { SnapshotHistory } from "./snapshot-history";

export default async function TrackingPixelPage({
  searchParams,
}: {
  searchParams:
    | Promise<{
        lp?: string;
        date?: string;
        historyLp?: string;
        dateFrom?: string;
        dateTo?: string;
        status?: string;
        page?: string;
      }>
    | {
        lp?: string;
        date?: string;
        historyLp?: string;
        dateFrom?: string;
        dateTo?: string;
        status?: string;
        page?: string;
      };
}) {
  await requirePermission("operate:snapshots");
  const params = await searchParams;

  const [activeLPs, allLandingPages] = await Promise.all([
    db.query.landingPages.findMany({
      where: eq(landingPages.status, "ACTIVE"),
      orderBy: desc(landingPages.createdAt),
    }),
    db.query.landingPages.findMany({
      orderBy: desc(landingPages.createdAt),
    }),
  ]);

  const lp = params.lp;
  const date = params.date;

  let preview = null;
  let previewError = null;

  const activeLp = activeLPs.find((p) => p.id === lp);

  if (lp && date) {
    if (!activeLp) {
      previewError = "Landing Page tidak aktif atau tidak ditemukan.";
    } else {
      try {
        preview = await getPixelSnapshotPreview({
          landingPageId: lp,
          businessDate: date,
        });
      } catch (error) {
        const e = error as Error;
        if (
          e.message.includes("Invalid date") ||
          e.message.includes("businessDate")
        ) {
          previewError = "Tanggal bisnis tidak valid.";
        } else if (e.message.includes("Landing Page not found")) {
          previewError = "Landing Page tidak ditemukan. Muat ulang halaman.";
        } else {
          previewError = "Gagal memuat data preview.";
        }
      }
    }
  }

  // History query
  const snapshotQueries = new SnapshotQueriesService();
  const parsedPage = Number(params.page);
  const historyPage =
    Number.isInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const historyStatus =
    params.status === "VALID" || params.status === "VOID"
      ? params.status
      : undefined;

  let historyData: Paginated<SnapshotHistoryRow> = {
    rows: [],
    page: 1,
    pageSize: 20,
    total: 0,
    totalPages: 0,
  };
  let historyError: string | null = null;

  try {
    historyData = await snapshotQueries.getSnapshotHistory({
      landingPageId: params.historyLp || undefined,
      dateFrom: params.dateFrom || undefined,
      dateTo: params.dateTo || undefined,
      status: historyStatus,
      page: historyPage,
      pageSize: 20,
    });
  } catch (error) {
    const e = error as Error;
    if (e.message.includes("dateFrom cannot be greater than dateTo")) {
      historyError =
        "Tanggal Dari tidak boleh lebih besar dari Tanggal Sampai.";
    } else if (
      e.message.includes("Invalid calendar date") ||
      e.message.includes("businessDate")
    ) {
      historyError = "Format tanggal filter tidak valid.";
    } else {
      historyError = "Gagal memuat riwayat snapshot.";
    }
  }

  return (
    <div className="space-y-10">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Analisa Pixel</h1>
      </div>

      <PixelClient
        activeLPs={activeLPs}
        initialPreview={preview}
        initialPreviewError={previewError}
        selectedLp={lp}
        selectedDate={date}
      />

      <SnapshotHistory
        landingPages={allLandingPages}
        historyData={historyData}
        historyError={historyError}
        filters={{
          historyLp: params.historyLp,
          dateFrom: params.dateFrom,
          dateTo: params.dateTo,
          status: params.status,
          page: historyPage,
        }}
        operationalParams={{
          lp,
          date,
        }}
      />
    </div>
  );
}
