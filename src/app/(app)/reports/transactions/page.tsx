import { requirePermission } from "@/modules/auth/session";
import { db } from "@/db/client";
import { landingPages } from "@/db/schema/master-data";
import { eq } from "drizzle-orm";
import { resolveBusinessDateBounds } from "@/modules/snapshots/application/preview-service";
import {
  TransactionAuditQueriesService,
  type PaginatedReport,
  type TransactionAuditRow,
  type TransactionAuditMetric,
  type TransactionAuditStatus,
  type AttributionState,
} from "@/modules/reports/application/transaction-audit-queries";
import { TransactionAuditClient } from "./client";

const UUID_REGEX =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

const VALID_METRICS: TransactionAuditMetric[] = [
  "webLeads",
  "successLeads",
  "waitingLeads",
  "websiteRevenue",
  "successRevenue",
  "waitingRevenue",
  "unattributed",
];

function getSingleParam(param: string | string[] | undefined): string | undefined {
  if (Array.isArray(param)) return param[0];
  return param;
}

export default async function TransactionAuditPage({
  searchParams,
}: {
  searchParams:
    | Promise<{ [key: string]: string | string[] | undefined }>
    | { [key: string]: string | string[] | undefined };
}) {
  await requirePermission("operate:snapshots");
  const rawParams = await searchParams;

  const rawLandingPageId = getSingleParam(rawParams.landingPageId)?.trim();
  const rawBusinessDate = getSingleParam(rawParams.businessDate)?.trim();
  const rawDateFrom = getSingleParam(rawParams.dateFrom)?.trim();
  const rawDateTo = getSingleParam(rawParams.dateTo)?.trim();
  const rawMetric = getSingleParam(rawParams.metric)?.trim();
  const rawStatus = getSingleParam(rawParams.status)?.trim();
  const rawAttributionState = getSingleParam(rawParams.attributionState)?.trim();
  const rawMetaCampaignId = getSingleParam(rawParams.metaCampaignId)?.trim();
  const rawInvoiceIdSearch = getSingleParam(rawParams.invoiceIdSearch)?.trim();
  const rawPage = getSingleParam(rawParams.page)?.trim();

  let errorType: "missing_landing_page" | "invalid_request" | "backend_failure" | null = null;
  let errorMessage: string | null = null;

  // 1. Landing Page ID validation
  if (!rawLandingPageId) {
    errorType = "missing_landing_page";
    errorMessage = "Landing Page belum dipilih.";
  } else if (!UUID_REGEX.test(rawLandingPageId)) {
    errorType = "invalid_request";
    errorMessage = "ID Landing Page tidak valid. Format harus UUID.";
  }

  // 2. Date validation (only evaluate if not already errored)
  if (!errorType) {
    if (rawBusinessDate && (rawDateFrom || rawDateTo)) {
      errorType = "invalid_request";
      errorMessage = "Tidak dapat menggabungkan businessDate dan dateFrom/dateTo.";
    } else if (!rawBusinessDate && (!rawDateFrom || !rawDateTo)) {
      errorType = "invalid_request";
      errorMessage = "Parameter tanggal (businessDate atau dateFrom dan dateTo) diperlukan.";
    } else if (rawBusinessDate) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(rawBusinessDate)) {
        errorType = "invalid_request";
        errorMessage = "Format businessDate tidak valid. Format harus YYYY-MM-DD.";
      } else {
        try {
          resolveBusinessDateBounds(rawBusinessDate);
        } catch {
          errorType = "invalid_request";
          errorMessage = "Tanggal kalender businessDate tidak valid.";
        }
      }
    } else if (rawDateFrom && rawDateTo) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDateFrom) || !/^\d{4}-\d{2}-\d{2}$/.test(rawDateTo)) {
        errorType = "invalid_request";
        errorMessage = "Format tanggal dateFrom atau dateTo tidak valid. Format harus YYYY-MM-DD.";
      } else if (rawDateFrom > rawDateTo) {
        errorType = "invalid_request";
        errorMessage = "Tanggal Dari tidak boleh lebih besar dari Tanggal Sampai.";
      } else {
        try {
          resolveBusinessDateBounds(rawDateFrom);
          resolveBusinessDateBounds(rawDateTo);
        } catch {
          errorType = "invalid_request";
          errorMessage = "Tanggal kalender dateFrom atau dateTo tidak valid.";
        }
      }
    }
  }

  // 3. Metric validation
  if (!errorType) {
    if (!rawMetric || !VALID_METRICS.includes(rawMetric as TransactionAuditMetric)) {
      errorType = "invalid_request";
      errorMessage = "Parameter metric tidak valid atau belum ditentukan.";
    }
  }

  // 4. Status filter validation
  if (!errorType && rawStatus) {
    if (!["ALL", "SUCCESS", "WAITING"].includes(rawStatus)) {
      errorType = "invalid_request";
      errorMessage = "Parameter status tidak valid.";
    }
  }

  // 5. Attribution filter validation
  if (!errorType && rawAttributionState) {
    if (!["ALL", "ATTRIBUTED", "UNATTRIBUTED"].includes(rawAttributionState)) {
      errorType = "invalid_request";
      errorMessage = "Parameter attributionState tidak valid.";
    }
  }

  // 6. Meta Campaign ID filter validation
  if (!errorType && rawMetaCampaignId) {
    if (!UUID_REGEX.test(rawMetaCampaignId)) {
      errorType = "invalid_request";
      errorMessage = "Parameter metaCampaignId tidak valid.";
    }
  }

  // 7. Page validation
  let page = 1;
  if (rawPage) {
    const parsedPage = parseInt(rawPage, 10);
    if (Number.isInteger(parsedPage) && parsedPage > 0) {
      page = parsedPage;
    }
  }

  let reportData: PaginatedReport<TransactionAuditRow> = {
    rows: [],
    page: 1,
    pageSize: 20,
    total: 0,
    totalPages: 0,
    selectedScope: {
      landingPageId: rawLandingPageId || "",
      metric: (rawMetric as TransactionAuditMetric) || "websiteRevenue",
    },
  };

  let landingPageName: string | null = null;

  if (!errorType && rawLandingPageId) {
    try {
      const lp = await db.query.landingPages.findFirst({
        where: eq(landingPages.id, rawLandingPageId),
      });
      landingPageName = lp ? lp.name : null;
    } catch {
      landingPageName = null;
    }

    try {
      const service = new TransactionAuditQueriesService();
      reportData = await service.getTransactionAudit({
        landingPageId: rawLandingPageId,
        businessDate: rawBusinessDate,
        dateFrom: rawDateFrom,
        dateTo: rawDateTo,
        metric: rawMetric as TransactionAuditMetric,
        status: (rawStatus as TransactionAuditStatus) || undefined,
        attributionState: (rawAttributionState as AttributionState) || undefined,
        metaCampaignId: rawMetaCampaignId || undefined,
        invoiceIdSearch: rawInvoiceIdSearch || undefined,
        page,
        pageSize: 20,
      });
    } catch (err) {
      console.error("TRANSACTION AUDIT FETCH ERROR:", err);
      errorType = "backend_failure";
      errorMessage = "Gagal memuat data audit transaksi. Silakan coba beberapa saat lagi.";
    }
  }

  return (
    <TransactionAuditClient
      reportData={reportData}
      landingPageName={landingPageName}
      landingPageId={rawLandingPageId}
      businessDate={rawBusinessDate}
      dateFrom={rawDateFrom}
      dateTo={rawDateTo}
      metric={rawMetric as TransactionAuditMetric | undefined}
      status={(rawStatus as TransactionAuditStatus) || "ALL"}
      attributionState={(rawAttributionState as AttributionState) || "ALL"}
      invoiceIdSearch={rawInvoiceIdSearch || ""}
      error={errorMessage}
      errorType={errorType}
      searchParams={rawParams}
    />
  );
}
