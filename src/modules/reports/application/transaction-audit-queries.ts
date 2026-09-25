import { db } from "@/db/client";
import { sql } from "drizzle-orm";
import { requirePermission } from "@/modules/auth/session";
import { resolveBusinessDateBounds } from "@/modules/snapshots/application/preview-service";

export type TransactionAuditMetric =
  | "webLeads"
  | "successLeads"
  | "waitingLeads"
  | "websiteRevenue"
  | "successRevenue"
  | "waitingRevenue"
  | "unattributed";

export type TransactionAuditStatus = "ALL" | "SUCCESS" | "WAITING";
export type AttributionState = "ALL" | "ATTRIBUTED" | "UNATTRIBUTED";

export interface GetTransactionAuditParams {
  landingPageId: string;
  businessDate?: string;
  dateFrom?: string;
  dateTo?: string;
  metric: TransactionAuditMetric;
  status?: TransactionAuditStatus;
  attributionState?: AttributionState;
  metaCampaignId?: string;
  invoiceIdSearch?: string;
  page?: number;
  pageSize?: number;
}

export interface TransactionAuditRow {
  id: string;
  invoiceId: string;
  transactionDate: Date;
  businessDate: string;
  status: "SUCCESS" | "WAITING";
  paymentStatus: string;
  revenue: string;
  landingPageId: string;
  landingPageName: string | null;
  attributionState: "ATTRIBUTED" | "UNATTRIBUTED";
  metaCampaignId: string | null;
  campaignName: string | null;
  adAccountId: string | null;
  adAccountName: string | null;
  attributionMappingId: string | null;
  rawUtmSource: string | null;
  rawUtmMedium: string | null;
  rawUtmCampaign: string | null;
  rawUtmContent: string | null;
  rawUtmTerm: string | null;
  importBatchId: string;
  sourceRowNumber: number;
  sourceExportTimestamp: Date;
}

export interface PaginatedReport<T> {
  rows: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  selectedScope: GetTransactionAuditParams;
}

export class TransactionAuditQueriesService {
  async getTransactionAudit(
    params: GetTransactionAuditParams,
  ): Promise<PaginatedReport<TransactionAuditRow>> {
    await requirePermission("operate:snapshots");

    if (!params.landingPageId) {
      throw new Error("landingPageId is required");
    }

    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(params.landingPageId)) {
      throw new Error("Invalid landingPageId format");
    }

    if (params.metaCampaignId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(params.metaCampaignId)) {
      throw new Error("Invalid metaCampaignId format");
    }

    if (!params.businessDate && (!params.dateFrom || !params.dateTo)) {
      throw new Error("Either businessDate or dateFrom/dateTo is required");
    }
    if (params.businessDate && (params.dateFrom || params.dateTo)) {
      throw new Error("Cannot mix businessDate and dateFrom/dateTo");
    }

    let startInclusive: Date;
    let endExclusive: Date;

    if (params.businessDate) {
      const bounds = resolveBusinessDateBounds(params.businessDate);
      startInclusive = bounds.startInclusive;
      endExclusive = bounds.endExclusive;
    } else {
      const startBounds = resolveBusinessDateBounds(params.dateFrom!);
      const endBounds = resolveBusinessDateBounds(params.dateTo!);
      if (params.dateFrom! > params.dateTo!) {
        throw new Error("dateFrom cannot be greater than dateTo");
      }
      startInclusive = startBounds.startInclusive;
      endExclusive = endBounds.endExclusive;
    }

    let intrinsicStatus: "SUCCESS" | "WAITING" | "BOTH" = "BOTH";
    if (["successLeads", "successRevenue"].includes(params.metric)) {
      intrinsicStatus = "SUCCESS";
    } else if (["waitingLeads", "waitingRevenue"].includes(params.metric)) {
      intrinsicStatus = "WAITING";
    }

    let finalStatus: string[] = [];
    const explicitStatus = params.status || "ALL";

    if (intrinsicStatus === "SUCCESS") {
      if (explicitStatus === "ALL" || explicitStatus === "SUCCESS") finalStatus = ["SUCCESS"];
    } else if (intrinsicStatus === "WAITING") {
      if (explicitStatus === "ALL" || explicitStatus === "WAITING") finalStatus = ["WAITING"];
    } else {
      if (explicitStatus === "ALL") finalStatus = ["SUCCESS", "WAITING"];
      else if (explicitStatus === "SUCCESS") finalStatus = ["SUCCESS"];
      else if (explicitStatus === "WAITING") finalStatus = ["WAITING"];
    }

    let intrinsicAttribution: "UNATTRIBUTED" | "BOTH" = "BOTH";
    if (params.metric === "unattributed") {
      intrinsicAttribution = "UNATTRIBUTED";
    }

    const explicitAttribution = params.attributionState || "ALL";
    let finalAttribution: "ATTRIBUTED" | "UNATTRIBUTED" | "BOTH" | "NONE" = "BOTH";
    
    if (intrinsicAttribution === "UNATTRIBUTED") {
       if (explicitAttribution === "ATTRIBUTED") finalAttribution = "NONE";
       else finalAttribution = "UNATTRIBUTED";
    } else {
       if (explicitAttribution === "ALL") finalAttribution = "BOTH";
       else finalAttribution = explicitAttribution as "ATTRIBUTED" | "UNATTRIBUTED";
    }

    if (params.metaCampaignId && finalAttribution === "UNATTRIBUTED") {
      finalAttribution = "NONE";
    }

    const invoiceSearch = params.invoiceIdSearch?.trim() || "";

    const page = Math.max(1, params.page || 1);
    const pageSize = Math.min(100, Math.max(1, params.pageSize || 20));
    const offset = (page - 1) * pageSize;

    const whereClauses = [
      sql`ib.landing_page_id = ${params.landingPageId}`,
      sql`wt.transaction_date >= ${startInclusive.toISOString()}`,
      sql`wt.transaction_date < ${endExclusive.toISOString()}`,
    ];

    if (finalStatus.length === 0 || finalAttribution === "NONE") {
      whereClauses.push(sql`1 = 0`);
    } else {
      if (finalStatus.length === 1) {
        whereClauses.push(sql`wt.status = ${finalStatus[0]}`);
      } else {
         whereClauses.push(sql`wt.status IN ('SUCCESS', 'WAITING')`);
      }

      if (finalAttribution === "ATTRIBUTED") {
        whereClauses.push(sql`wt.meta_campaign_id IS NOT NULL`);
      } else if (finalAttribution === "UNATTRIBUTED") {
        whereClauses.push(sql`wt.meta_campaign_id IS NULL`);
      }

      if (params.metaCampaignId) {
        whereClauses.push(sql`wt.meta_campaign_id = ${params.metaCampaignId}`);
      }

      if (invoiceSearch) {
        whereClauses.push(sql`wt.invoice_id ILIKE ${'%' + invoiceSearch + '%'}`);
      }
    }

    const whereSql = sql.join(whereClauses, sql` AND `);

    const fromSql = sql`
      website_transactions wt
      JOIN import_batches ib ON wt.import_batch_id = ib.id
      LEFT JOIN landing_pages lp ON ib.landing_page_id = lp.id
      LEFT JOIN meta_campaigns mc ON wt.meta_campaign_id = mc.id
      LEFT JOIN ad_accounts aa ON mc.ad_account_id = aa.id
    `;

    const countResult = (await db.execute(sql`
      SELECT COUNT(*) as count
      FROM ${fromSql}
      WHERE ${whereSql}
    `)) as unknown as Array<{ count: string }>;

    const total = parseInt(countResult[0].count, 10);
    const totalPages = total === 0 ? 0 : Math.ceil(total / pageSize);

    let rows: TransactionAuditRow[] = [];

    if (total > 0) {
      const dataResult = (await db.execute(sql`
        SELECT
          wt.id,
          wt.invoice_id,
          wt.transaction_date,
          TO_CHAR(wt.transaction_date AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD') as business_date,
          wt.status,
          wt.raw_payment_status,
          wt.revenue::text as revenue,
          ib.landing_page_id,
          lp.name as landing_page_name,
          wt.meta_campaign_id,
          mc.name as campaign_name,
          mc.ad_account_id,
          aa.name as ad_account_name,
          wt.attribution_mapping_id,
          wt.raw_utm_source,
          wt.raw_utm_medium,
          wt.raw_utm_campaign,
          wt.raw_utm_content,
          wt.raw_utm_term,
          wt.import_batch_id,
          wt.source_row_number,
          wt.source_export_timestamp
        FROM ${fromSql}
        WHERE ${whereSql}
        ORDER BY wt.transaction_date DESC, wt.id DESC
        LIMIT ${pageSize} OFFSET ${offset}
      `)) as unknown as Array<{
        id: string;
        invoice_id: string;
        transaction_date: Date;
        business_date: string;
        status: "SUCCESS" | "WAITING";
        raw_payment_status: string;
        revenue: string;
        landing_page_id: string;
        landing_page_name: string | null;
        meta_campaign_id: string | null;
        campaign_name: string | null;
        ad_account_id: string | null;
        ad_account_name: string | null;
        attribution_mapping_id: string | null;
        raw_utm_source: string | null;
        raw_utm_medium: string | null;
        raw_utm_campaign: string | null;
        raw_utm_content: string | null;
        raw_utm_term: string | null;
        import_batch_id: string;
        source_row_number: number;
        source_export_timestamp: Date;
      }>;

      rows = dataResult.map((row) => ({
        id: row.id,
        invoiceId: row.invoice_id,
        transactionDate: row.transaction_date,
        businessDate: row.business_date,
        status: row.status,
        paymentStatus: row.raw_payment_status,
        revenue: row.revenue,
        landingPageId: row.landing_page_id,
        landingPageName: row.landing_page_name,
        attributionState: row.meta_campaign_id ? "ATTRIBUTED" : "UNATTRIBUTED",
        metaCampaignId: row.meta_campaign_id,
        campaignName: row.campaign_name,
        adAccountId: row.ad_account_id,
        adAccountName: row.ad_account_name,
        attributionMappingId: row.attribution_mapping_id,
        rawUtmSource: row.raw_utm_source,
        rawUtmMedium: row.raw_utm_medium,
        rawUtmCampaign: row.raw_utm_campaign,
        rawUtmContent: row.raw_utm_content,
        rawUtmTerm: row.raw_utm_term,
        importBatchId: row.import_batch_id,
        sourceRowNumber: row.source_row_number,
        sourceExportTimestamp: row.source_export_timestamp,
      }));
    }

    return {
      rows,
      page,
      pageSize,
      total,
      totalPages,
      selectedScope: params,
    };
  }
}
