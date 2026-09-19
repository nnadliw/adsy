import { db } from "@/db/client";
import { sql } from "drizzle-orm";
import { requirePermission } from "@/modules/auth/session";
import { resolveBusinessDateBounds } from "@/modules/snapshots/application/preview-service";

export interface GetDailyReportParams {
  landingPageId?: string;
  dateFrom?: string; // YYYY-MM-DD
  dateTo?: string; // YYYY-MM-DD
  page?: number;
  pageSize?: number;
}

export interface DailyReportRow {
  landingPageId: string;
  landingPageName: string;
  businessDate: string; // YYYY-MM-DD

  // Website Metrics
  successRevenue: string | null;
  waitingRevenue: string | null;
  websiteRevenue: string | null;
  successLeads: number | null;
  waitingLeads: number | null;
  websiteAcquisition: number | null;
  successRevenueRate: string | null;
  successAcquisitionRate: string | null;

  // Meta Metrics
  metaLeads: number | null;
  spend: string | null;
  metaConversionValue: string | null;

  // Reconciled Metrics
  conversionValueGap: string | null;
  acquisitionGap: number | null;
  spendRate: string | null;
  metaRoas: string | null;
  websiteRoas: string | null;
  successRoas: string | null;
}

export interface PaginatedReport<T> {
  rows: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export class DailyReportQueriesService {
  async getHimpunanAllReport(
    params: GetDailyReportParams,
  ): Promise<PaginatedReport<DailyReportRow>> {
    // 14. Security: Enforce operate:snapshots permission server-side
    await requirePermission("operate:snapshots");

    const page = Math.max(1, params.page || 1);
    const pageSize = Math.min(50, Math.max(1, params.pageSize || 20));
    const offset = (page - 1) * pageSize;

    if (params.dateFrom) {
      resolveBusinessDateBounds(params.dateFrom); // validate format and real calendar date
    }
    if (params.dateTo) {
      resolveBusinessDateBounds(params.dateTo); // validate format and real calendar date
    }
    if (params.dateFrom && params.dateTo && params.dateFrom > params.dateTo) {
      throw new Error("dateFrom cannot be greater than dateTo");
    }

    let coverageFilters = sql``;
    if (params.landingPageId) {
      coverageFilters = sql`${coverageFilters} AND ib.landing_page_id = ${params.landingPageId}`;
    }
    if (params.dateFrom) {
      coverageFilters = sql`${coverageFilters} AND ib.coverage_business_date >= ${params.dateFrom}`;
    }
    if (params.dateTo) {
      coverageFilters = sql`${coverageFilters} AND ib.coverage_business_date <= ${params.dateTo}`;
    }

    let webFilters = sql``;
    if (params.landingPageId) {
      webFilters = sql`${webFilters} AND ib.landing_page_id = ${params.landingPageId}`;
    }
    if (params.dateFrom) {
      webFilters = sql`${webFilters} AND TO_CHAR(wt.transaction_date AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD') >= ${params.dateFrom}`;
    }
    if (params.dateTo) {
      webFilters = sql`${webFilters} AND TO_CHAR(wt.transaction_date AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD') <= ${params.dateTo}`;
    }

    let metaFilters = sql``;
    if (params.landingPageId) {
      metaFilters = sql`${metaFilters} AND ps.landing_page_id = ${params.landingPageId}`;
    }
    if (params.dateFrom) {
      metaFilters = sql`${metaFilters} AND TO_CHAR(ps.business_date, 'YYYY-MM-DD') >= ${params.dateFrom}`;
    }
    if (params.dateTo) {
      metaFilters = sql`${metaFilters} AND TO_CHAR(ps.business_date, 'YYYY-MM-DD') <= ${params.dateTo}`;
    }

    const universeSql = sql`
      SELECT
        evidence.landing_page_id,
        evidence.business_date,
        BOOL_OR(evidence.has_confirmed_coverage) AS has_confirmed_coverage
      FROM (
        SELECT
          ib.landing_page_id,
          TO_CHAR(ib.coverage_business_date, 'YYYY-MM-DD') AS business_date,
          TRUE AS has_confirmed_coverage
        FROM import_batches ib
        WHERE ib.status = 'CONFIRMED'
          AND ib.coverage_business_date IS NOT NULL
          ${coverageFilters}
        GROUP BY ib.landing_page_id, ib.coverage_business_date

        UNION ALL

        SELECT
          ib.landing_page_id,
          TO_CHAR(wt.transaction_date AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD') AS business_date,
          FALSE AS has_confirmed_coverage
        FROM website_transactions wt
        JOIN import_batches ib ON wt.import_batch_id = ib.id
        WHERE wt.status IN ('SUCCESS', 'WAITING') ${webFilters}
        GROUP BY ib.landing_page_id, TO_CHAR(wt.transaction_date AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD')

        UNION ALL

        SELECT
          ps.landing_page_id,
          TO_CHAR(ps.business_date, 'YYYY-MM-DD') AS business_date,
          FALSE AS has_confirmed_coverage
        FROM pixel_snapshots ps
        WHERE ps.status = 'VALID' ${metaFilters}
        GROUP BY ps.landing_page_id, TO_CHAR(ps.business_date, 'YYYY-MM-DD')
      ) AS evidence
      GROUP BY evidence.landing_page_id, evidence.business_date
    `;

    const countQuery = sql`SELECT COUNT(*)::int as total FROM (${universeSql}) AS count_sq`;
    const countResult = (await db.execute(countQuery)) as unknown as Array<{
      total: number;
    }>;
    const total = countResult[0]?.total ?? 0;
    const totalPages = Math.ceil(total / pageSize) || 1;

    if (total === 0) {
      return { rows: [], page, pageSize, total: 0, totalPages: 1 };
    }

    const paginatedQuery = sql`
      SELECT 
        u.landing_page_id,
        lp.name AS landing_page_name,
        u.business_date,
        u.has_confirmed_coverage
      FROM (${universeSql}) AS u
      JOIN landing_pages lp ON u.landing_page_id = lp.id
      ORDER BY u.business_date DESC, lp.name ASC, u.landing_page_id ASC
      LIMIT ${pageSize} OFFSET ${offset}
    `;

    const universeRows = (await db.execute(
      paginatedQuery,
    )) as unknown as Array<{
      landing_page_id: string;
      landing_page_name: string;
      business_date: string;
      has_confirmed_coverage: boolean;
    }>;

    const lpIds = Array.from(
      new Set(universeRows.map((r) => r.landing_page_id)),
    );
    const dates = Array.from(new Set(universeRows.map((r) => r.business_date)));

    // Bounded Query 3: Website metrics aggregated for the page's LP/Date pairs
    const websiteAggQuery = sql`
      SELECT 
        ib.landing_page_id,
        TO_CHAR(wt.transaction_date AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD') AS business_date,
        COALESCE(SUM(wt.revenue) FILTER (WHERE wt.status = 'SUCCESS'), 0)::text AS success_revenue,
        COALESCE(SUM(wt.revenue) FILTER (WHERE wt.status = 'WAITING'), 0)::text AS waiting_revenue,
        COALESCE(COUNT(*) FILTER (WHERE wt.status = 'SUCCESS'), 0)::int AS success_leads,
        COALESCE(COUNT(*) FILTER (WHERE wt.status = 'WAITING'), 0)::int AS waiting_leads
      FROM website_transactions wt
      JOIN import_batches ib ON wt.import_batch_id = ib.id
      WHERE wt.status IN ('SUCCESS', 'WAITING')
        AND ib.landing_page_id IN ${lpIds}
        AND TO_CHAR(wt.transaction_date AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD') IN ${dates}
      GROUP BY ib.landing_page_id, TO_CHAR(wt.transaction_date AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD')
    `;

    const websiteDataRows = (await db.execute(
      websiteAggQuery,
    )) as unknown as Array<{
      landing_page_id: string;
      business_date: string;
      success_revenue: string;
      waiting_revenue: string;
      success_leads: number;
      waiting_leads: number;
    }>;

    const websiteDataMap = new Map<string, (typeof websiteDataRows)[0]>();
    for (const row of websiteDataRows) {
      websiteDataMap.set(`${row.landing_page_id}_${row.business_date}`, row);
    }

    // Bounded Query 4: Set-wise latest VALID snapshot for the page's LP/Date pairs
    const latestSnapshotsQuery = sql`
      SELECT DISTINCT ON (ps.landing_page_id, TO_CHAR(ps.business_date, 'YYYY-MM-DD'))
        ps.id,
        ps.landing_page_id,
        TO_CHAR(ps.business_date, 'YYYY-MM-DD') AS business_date
      FROM pixel_snapshots ps
      WHERE ps.status = 'VALID'
        AND ps.landing_page_id IN ${lpIds}
        AND TO_CHAR(ps.business_date, 'YYYY-MM-DD') IN ${dates}
      ORDER BY ps.landing_page_id, TO_CHAR(ps.business_date, 'YYYY-MM-DD'), ps.captured_at DESC, ps.id DESC
    `;

    const latestSnapshotRows = (await db.execute(
      latestSnapshotsQuery,
    )) as unknown as Array<{
      id: string;
      landing_page_id: string;
      business_date: string;
    }>;

    const latestSnapshotMap = new Map<string, string>();
    const snapshotIds: string[] = [];
    for (const row of latestSnapshotRows) {
      latestSnapshotMap.set(
        `${row.landing_page_id}_${row.business_date}`,
        row.id,
      );
      snapshotIds.push(row.id);
    }

    // Bounded Query 5: Snapshot items aggregated for the selected snapshots
    const metaDataMap = new Map<
      string,
      {
        snapshot_id: string;
        meta_leads: number;
        spend: string;
        meta_conversion_value: string;
      }
    >();

    if (snapshotIds.length > 0) {
      const metaAggQuery = sql`
        SELECT
          psi.snapshot_id,
          COALESCE(SUM(psi.meta_leads), 0)::int AS meta_leads,
          COALESCE(SUM(psi.spend), 0)::text AS spend,
          COALESCE(SUM(psi.meta_conversion_value), 0)::text AS meta_conversion_value
        FROM pixel_snapshot_items psi
        WHERE psi.snapshot_id IN ${snapshotIds}
        GROUP BY psi.snapshot_id
      `;

      const metaRows = (await db.execute(metaAggQuery)) as unknown as Array<{
        snapshot_id: string;
        meta_leads: number;
        spend: string;
        meta_conversion_value: string;
      }>;

      for (const row of metaRows) {
        metaDataMap.set(row.snapshot_id, row);
      }
    }

    // Combine into final rows
    const rows: DailyReportRow[] = universeRows.map((r) => {
      const key = `${r.landing_page_id}_${r.business_date}`;
      const web = websiteDataMap.get(key);
      const snapId = latestSnapshotMap.get(key);
      const meta = snapId ? metaDataMap.get(snapId) : null;

      const webAggregatePresent = !!web;
      const hasConfirmedCoverage = r.has_confirmed_coverage;
      const hasWebsiteMetrics = webAggregatePresent || hasConfirmedCoverage;
      const hasMeta = !!snapId;

      // Website core metrics
      const successRevenue = webAggregatePresent
        ? BigInt(web.success_revenue)
        : hasConfirmedCoverage
          ? 0n
          : null;
      const waitingRevenue = webAggregatePresent
        ? BigInt(web.waiting_revenue)
        : hasConfirmedCoverage
          ? 0n
          : null;
      const websiteRevenue = hasWebsiteMetrics
        ? successRevenue! + waitingRevenue!
        : null;
      const successLeads = webAggregatePresent
        ? web.success_leads
        : hasConfirmedCoverage
          ? 0
          : null;
      const waitingLeads = webAggregatePresent
        ? web.waiting_leads
        : hasConfirmedCoverage
          ? 0
          : null;
      const websiteAcquisition = hasWebsiteMetrics
        ? successLeads! + waitingLeads!
        : null;

      // Meta core metrics (if snapshot exists but no items, defaults to 0)
      const metaLeads = hasMeta ? (meta ? meta.meta_leads : 0) : null;
      const spend = hasMeta ? BigInt(meta ? meta.spend : "0") : null;
      const metaConversionValue = hasMeta
        ? BigInt(meta ? meta.meta_conversion_value : "0")
        : null;

      // Ratio computation function (matches Phase 5 convention: up to 4 decimals, BigInt safe)
      const computeRatio = (
        num: bigint | null,
        den: bigint | null,
      ): string | null => {
        if (num === null || den === null || den === 0n) return null;
        const ratio = (num * 10000n) / den;
        let roasStr = ratio.toString();
        const isNegative = roasStr.startsWith("-");
        if (isNegative) roasStr = roasStr.slice(1);
        roasStr = roasStr.padStart(5, "0");
        const intPart = roasStr.slice(0, -4);
        const decPart = roasStr.slice(-4).replace(/0+$/, "");
        const absVal = decPart.length > 0 ? `${intPart}.${decPart}` : intPart;
        return isNegative ? `-${absVal}` : absVal;
      };

      const computeRatioNum = (
        num: number | null,
        den: number | null,
      ): string | null => {
        if (num === null || den === null || den === 0) return null;
        return computeRatio(BigInt(num), BigInt(den));
      };

      const conversionValueGap =
        hasMeta && hasWebsiteMetrics
          ? (metaConversionValue! - websiteRevenue!).toString()
          : null;
      const acquisitionGap =
        hasMeta && hasWebsiteMetrics ? metaLeads! - websiteAcquisition! : null;
      const successRevenueRate = computeRatio(successRevenue, websiteRevenue);
      const successAcquisitionRate = computeRatioNum(
        successLeads,
        websiteAcquisition,
      );

      const spendRate = computeRatio(spend, websiteRevenue);
      const metaRoas = computeRatio(metaConversionValue, spend);
      const websiteRoas = computeRatio(websiteRevenue, spend);
      const successRoas = computeRatio(successRevenue, spend);

      return {
        landingPageId: r.landing_page_id,
        landingPageName: r.landing_page_name,
        businessDate: r.business_date,

        successRevenue: successRevenue?.toString() ?? null,
        waitingRevenue: waitingRevenue?.toString() ?? null,
        websiteRevenue: websiteRevenue?.toString() ?? null,
        successLeads,
        waitingLeads,
        websiteAcquisition,
        successRevenueRate,
        successAcquisitionRate,

        metaLeads,
        spend: spend?.toString() ?? null,
        metaConversionValue: metaConversionValue?.toString() ?? null,

        conversionValueGap,
        acquisitionGap,
        spendRate,
        metaRoas,
        websiteRoas,
        successRoas,
      };
    });

    return {
      rows,
      page,
      pageSize,
      total,
      totalPages,
    };
  }
}
