import { requirePermission } from "@/modules/auth/session";
import { db } from "@/db/client";
import { DailyReportQueriesService } from "@/modules/reports/application/daily-report-queries";
import type {
  DailyReportRow,
  PaginatedReport,
} from "@/modules/reports/application/daily-report-queries";
import { HimpunanReportClient } from "./client";
import { resolveBusinessDateBounds } from "@/modules/snapshots/application/preview-service";

const UUID_REGEX =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

export default async function HimpunanAllReportPage({
  searchParams,
}: {
  searchParams:
    | Promise<{
        lp?: string;
        dateFrom?: string;
        dateTo?: string;
        page?: string;
      }>
    | {
        lp?: string;
        dateFrom?: string;
        dateTo?: string;
        page?: string;
      };
}) {
  await requirePermission("operate:snapshots");
  const params = await searchParams;

  let allLandingPages: Array<{ id: string; name: string; status: string }> = [];
  try {
    allLandingPages = await db.query.landingPages.findMany({
      orderBy: (landingPages, { asc }) => [asc(landingPages.name)],
    });
  } catch {
    // If master data query fails, default to empty list safely
    allLandingPages = [];
  }

  const rawLp =
    typeof params.lp === "string" && params.lp.trim()
      ? params.lp.trim()
      : undefined;
  const rawDateFrom =
    typeof params.dateFrom === "string" && params.dateFrom.trim()
      ? params.dateFrom.trim()
      : undefined;
  const rawDateTo =
    typeof params.dateTo === "string" && params.dateTo.trim()
      ? params.dateTo.trim()
      : undefined;

  const parsedPage = Number(params.page);
  const page = Number.isInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;

  let validationError: string | null = null;
  let validLp: string | undefined = undefined;

  if (rawLp) {
    if (!UUID_REGEX.test(rawLp)) {
      validationError = "Landing Page tidak valid.";
    } else {
      validLp = rawLp;
    }
  }

  let validDateFrom: string | undefined = undefined;
  let validDateTo: string | undefined = undefined;

  if (rawDateFrom) {
    try {
      resolveBusinessDateBounds(rawDateFrom);
      validDateFrom = rawDateFrom;
    } catch {
      validationError = "Format tanggal dari tidak valid.";
    }
  }

  if (rawDateTo) {
    try {
      resolveBusinessDateBounds(rawDateTo);
      validDateTo = rawDateTo;
    } catch {
      validationError = "Format tanggal sampai tidak valid.";
    }
  }

  if (validDateFrom && validDateTo && validDateFrom > validDateTo) {
    validationError =
      "Tanggal Dari tidak boleh lebih besar dari Tanggal Sampai.";
  }

  let reportData: PaginatedReport<DailyReportRow> = {
    rows: [],
    page: 1,
    pageSize: 20,
    total: 0,
    totalPages: 0,
  };
  let error: string | null = validationError;

  if (!validationError) {
    try {
      const service = new DailyReportQueriesService();
      reportData = await service.getHimpunanAllReport({
        landingPageId: validLp,
        dateFrom: validDateFrom,
        dateTo: validDateTo,
        page,
        pageSize: 20,
      });
    } catch {
      error =
        "Gagal memuat data laporan Himpunan All. Silakan coba beberapa saat lagi.";
    }
  }

  return (
    <HimpunanReportClient
      landingPages={allLandingPages}
      reportData={reportData}
      error={error}
      filters={{
        lp: rawLp,
        dateFrom: rawDateFrom,
        dateTo: rawDateTo,
        page,
      }}
    />
  );
}
