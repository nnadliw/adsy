import { db } from "@/db/client";
import { sql } from "drizzle-orm";
import { requirePermission } from "@/modules/auth/session";
import { resolveBusinessDateBounds } from "@/modules/snapshots/application/preview-service";

export interface DashboardReport {
  selectedDate: string;
  landingPageRows: Array<{
    landingPageId: string;
    landingPageName: string;
    hasWebsiteData: boolean;
    hasMetaSnapshot: boolean;
  }>;
  completeness: {
    websiteState: "COMPLETE" | "PARTIAL" | "MISSING";
    metaState: "COMPLETE" | "PARTIAL" | "MISSING";
    relevantLandingPageCount: number;
    websiteKnownLandingPageCount: number;
    metaKnownLandingPageCount: number;
  };
  latestSnapshotContext: {
    authoritativeSnapshotCount: number;
    latestCapturedAt: string | null;
  };
  overview: {
    metaLeads: number | null;
    webLeads: number | null;
    trackingGap: number | null;
    adSpend: string | null;
    metaConversionValue: string | null;
    websiteRevenue: string | null;
  };
  roas: {
    metaRoas: string | null;
    websiteRoas: string | null;
    successRoas: string | null;
  };
  campaignRows: Array<{
    adAccountId: string;
    adAccountName: string;
    metaCampaignId: string;
    campaignName: string;
    metaLeads: number;
    webLeads: number;
    gap: number;
    spend: string;
    metaConversionValue: string;
    metaRoas: string | null;
    status: string;
  }>;
}

export class DashboardQueriesService {
  async getDashboardReport(date: string): Promise<DashboardReport> {
    await requirePermission("operate:snapshots");
    resolveBusinessDateBounds(date); // Validates format YYYY-MM-DD

    const universeSql = sql`
      WITH evidence_agg AS (
        SELECT
          evidence.landing_page_id,
          BOOL_OR(evidence.has_confirmed_coverage) AS has_confirmed_coverage
        FROM (
          SELECT
            ib.landing_page_id,
            TRUE AS has_confirmed_coverage
          FROM import_batches ib
          WHERE ib.status = 'CONFIRMED'
            AND ib.coverage_business_date = ${date}
          GROUP BY ib.landing_page_id

          UNION ALL

          SELECT
            ib.landing_page_id,
            FALSE AS has_confirmed_coverage
          FROM website_transactions wt
          JOIN import_batches ib ON wt.import_batch_id = ib.id
          WHERE wt.status IN ('SUCCESS', 'WAITING')
            AND TO_CHAR(wt.transaction_date AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD') = ${date}
          GROUP BY ib.landing_page_id

          UNION ALL

          SELECT
            ps.landing_page_id,
            FALSE AS has_confirmed_coverage
          FROM pixel_snapshots ps
          WHERE ps.status = 'VALID'
            AND TO_CHAR(ps.business_date, 'YYYY-MM-DD') = ${date}
          GROUP BY ps.landing_page_id
        ) AS evidence
        GROUP BY evidence.landing_page_id
      )
      SELECT
        ea.landing_page_id,
        ea.has_confirmed_coverage,
        COALESCE(lp.name, ea.landing_page_id::text) AS landing_page_name
      FROM evidence_agg ea
      LEFT JOIN landing_pages lp ON ea.landing_page_id = lp.id
      ORDER BY COALESCE(lp.name, ea.landing_page_id::text) ASC, ea.landing_page_id ASC
    `;

    const universeRows = (await db.execute(universeSql)) as unknown as Array<{
      landing_page_id: string;
      has_confirmed_coverage: boolean;
      landing_page_name: string;
    }>;

    const relevantLandingPageCount = universeRows.length;

    if (relevantLandingPageCount === 0) {
      return {
        selectedDate: date,
        completeness: {
          websiteState: "MISSING",
          metaState: "MISSING",
          relevantLandingPageCount: 0,
          websiteKnownLandingPageCount: 0,
          metaKnownLandingPageCount: 0,
        },
        latestSnapshotContext: {
          authoritativeSnapshotCount: 0,
          latestCapturedAt: null,
        },
        overview: {
          metaLeads: null,
          webLeads: null,
          trackingGap: null,
          adSpend: null,
          metaConversionValue: null,
          websiteRevenue: null,
        },
        roas: {
          metaRoas: null,
          websiteRoas: null,
          successRoas: null,
        },
        campaignRows: [],
        landingPageRows: [],
      };
    }

    const lpIds = universeRows.map((r) => r.landing_page_id);

    // Query Website Aggregates
    const websiteAggQuery = sql`
      SELECT 
        ib.landing_page_id,
        COALESCE(SUM(wt.revenue) FILTER (WHERE wt.status = 'SUCCESS'), 0)::text AS success_revenue,
        COALESCE(SUM(wt.revenue) FILTER (WHERE wt.status = 'WAITING'), 0)::text AS waiting_revenue,
        COALESCE(COUNT(*) FILTER (WHERE wt.status = 'SUCCESS'), 0)::int AS success_leads,
        COALESCE(COUNT(*) FILTER (WHERE wt.status = 'WAITING'), 0)::int AS waiting_leads
      FROM website_transactions wt
      JOIN import_batches ib ON wt.import_batch_id = ib.id
      WHERE wt.status IN ('SUCCESS', 'WAITING')
        AND ib.landing_page_id IN ${lpIds}
        AND TO_CHAR(wt.transaction_date AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD') = ${date}
      GROUP BY ib.landing_page_id
    `;

    const websiteDataRows = (await db.execute(websiteAggQuery)) as unknown as Array<{
      landing_page_id: string;
      success_revenue: string;
      waiting_revenue: string;
      success_leads: number;
      waiting_leads: number;
    }>;

    const websiteDataMap = new Map<string, (typeof websiteDataRows)[0]>();
    for (const row of websiteDataRows) {
      websiteDataMap.set(row.landing_page_id, row);
    }

    // Query Latest VALID Snapshots
    const latestSnapshotsQuery = sql`
      SELECT DISTINCT ON (ps.landing_page_id)
        ps.id,
        ps.landing_page_id,
        TO_CHAR(ps.captured_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS captured_at
      FROM pixel_snapshots ps
      WHERE ps.status = 'VALID'
        AND ps.landing_page_id IN ${lpIds}
        AND TO_CHAR(ps.business_date, 'YYYY-MM-DD') = ${date}
      ORDER BY ps.landing_page_id, ps.captured_at DESC, ps.id DESC
    `;

    const latestSnapshotRows = (await db.execute(latestSnapshotsQuery)) as unknown as Array<{
      id: string;
      landing_page_id: string;
      captured_at: string;
    }>;

    const latestSnapshotMap = new Map<string, (typeof latestSnapshotRows)[0]>();
    const snapshotIds: string[] = [];
    let latestCapturedAt: string | null = null;

    for (const row of latestSnapshotRows) {
      latestSnapshotMap.set(row.landing_page_id, row);
      snapshotIds.push(row.id);
      if (!latestCapturedAt || row.captured_at > latestCapturedAt) {
        latestCapturedAt = row.captured_at;
      }
    }

    let websiteKnownLandingPageCount = 0;
    let metaKnownLandingPageCount = 0;

    let totalSuccessRevenue = 0n;
    let totalWebsiteRevenue = 0n;
    let totalWebLeads = 0;

    let totalMetaLeads = 0;
    let totalSpend = 0n;
    let totalMetaConversionValue = 0n;

    for (const lpId of lpIds) {
      const uRow = universeRows.find((r) => r.landing_page_id === lpId)!;
      const wRow = websiteDataMap.get(lpId);
      const mRow = latestSnapshotMap.get(lpId);

      const hasConfirmedCoverage = uRow.has_confirmed_coverage;
      const webAggregatePresent = !!wRow;
      const hasWebsiteMetrics = webAggregatePresent || hasConfirmedCoverage;
      const hasMeta = !!mRow;

      if (hasWebsiteMetrics) {
        websiteKnownLandingPageCount++;
        const sRev = webAggregatePresent ? BigInt(wRow.success_revenue) : 0n;
        const wRev = webAggregatePresent ? BigInt(wRow.waiting_revenue) : 0n;
        totalSuccessRevenue += sRev;
        totalWebsiteRevenue += sRev + wRev;
        totalWebLeads += webAggregatePresent ? wRow.success_leads + wRow.waiting_leads : 0;
      }

      if (hasMeta) {
        metaKnownLandingPageCount++;
      }
    }

    const websiteState =
      websiteKnownLandingPageCount === relevantLandingPageCount
        ? "COMPLETE"
        : websiteKnownLandingPageCount === 0
          ? "MISSING"
          : "PARTIAL";

    const metaState =
      metaKnownLandingPageCount === relevantLandingPageCount
        ? "COMPLETE"
        : metaKnownLandingPageCount === 0
          ? "MISSING"
          : "PARTIAL";

    const campaignRows: DashboardReport["campaignRows"] = [];

    if (snapshotIds.length > 0) {
      const campaignItemsQuery = sql`
        SELECT
          psi.snapshot_id,
          psi.meta_leads,
          psi.spend::text AS spend,
          psi.meta_conversion_value::text AS meta_conversion_value,
          psi.website_leads,
          mc.id AS meta_campaign_id,
          mc.name AS campaign_name,
          aa.id AS ad_account_id,
          aa.name AS ad_account_name
        FROM pixel_snapshot_items psi
        JOIN meta_campaigns mc ON psi.meta_campaign_id = mc.id
        JOIN ad_accounts aa ON mc.ad_account_id = aa.id
        WHERE psi.snapshot_id IN ${snapshotIds}
        ORDER BY aa.name ASC, mc.name ASC
      `;

      const items = (await db.execute(campaignItemsQuery)) as unknown as Array<{
        snapshot_id: string;
        meta_leads: number;
        spend: string;
        meta_conversion_value: string;
        website_leads: number;
        meta_campaign_id: string;
        campaign_name: string;
        ad_account_id: string;
        ad_account_name: string;
      }>;

      for (const item of items) {
        totalMetaLeads += item.meta_leads;
        totalSpend += BigInt(item.spend);
        totalMetaConversionValue += BigInt(item.meta_conversion_value);

        const campSpend = BigInt(item.spend);
        const campCv = BigInt(item.meta_conversion_value);
        const campRoas = this.computeRatio(campCv, campSpend);

        campaignRows.push({
          adAccountId: item.ad_account_id,
          adAccountName: item.ad_account_name,
          metaCampaignId: item.meta_campaign_id,
          campaignName: item.campaign_name,
          metaLeads: item.meta_leads,
          webLeads: item.website_leads,
          gap: item.meta_leads - item.website_leads,
          spend: item.spend,
          metaConversionValue: item.meta_conversion_value,
          metaRoas: campRoas,
          status: "COMPLETE", // Snapshot items always have structurally required fields present per schema
        });
      }
    }

    const trackingGap =
      websiteState === "COMPLETE" && metaState === "COMPLETE"
        ? totalMetaLeads - totalWebLeads
        : null;

    const metaRoas =
      metaState === "COMPLETE" ? this.computeRatio(totalMetaConversionValue, totalSpend) : null;
    const websiteRoas =
      websiteState === "COMPLETE" && metaState === "COMPLETE"
        ? this.computeRatio(totalWebsiteRevenue, totalSpend)
        : null;
    const successRoas =
      websiteState === "COMPLETE" && metaState === "COMPLETE"
        ? this.computeRatio(totalSuccessRevenue, totalSpend)
        : null;

    return {
      selectedDate: date,
      completeness: {
        websiteState,
        metaState,
        relevantLandingPageCount,
        websiteKnownLandingPageCount,
        metaKnownLandingPageCount,
      },
      latestSnapshotContext: {
        authoritativeSnapshotCount: snapshotIds.length,
        latestCapturedAt,
      },
      overview: {
        metaLeads: metaState !== "MISSING" ? totalMetaLeads : null,
        webLeads: websiteState !== "MISSING" ? totalWebLeads : null,
        trackingGap,
        adSpend: metaState !== "MISSING" ? totalSpend.toString() : null,
        metaConversionValue: metaState !== "MISSING" ? totalMetaConversionValue.toString() : null,
        websiteRevenue: websiteState !== "MISSING" ? totalWebsiteRevenue.toString() : null,
      },
      roas: {
        metaRoas,
        websiteRoas,
        successRoas,
      },
      campaignRows,
      landingPageRows: universeRows.map((uRow) => {
        const wRow = websiteDataMap.get(uRow.landing_page_id);
        const hasWebsiteMetrics = !!wRow || uRow.has_confirmed_coverage;
        return {
          landingPageId: uRow.landing_page_id,
          landingPageName: uRow.landing_page_name,
          hasWebsiteData: hasWebsiteMetrics,
          hasMetaSnapshot: !!latestSnapshotMap.get(uRow.landing_page_id),
        };
      }),
    };
  }

  private computeRatio(num: bigint | null, den: bigint | null): string | null {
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
  }
}
