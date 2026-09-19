import { db } from "@/db/client";
import { and, asc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { createHash } from "crypto";

import {
  landingPages,
  metaCampaigns,
  adAccounts,
} from "@/db/schema/master-data";
import { websiteTransactions, importBatches } from "@/db/schema/website";

export interface PixelSnapshotPreviewRequest {
  readonly landingPageId: string;
  readonly businessDate: string; // YYYY-MM-DD
}

export function resolveBusinessDateBounds(businessDate: string): {
  startInclusive: Date;
  endExclusive: Date;
} {
  const dateMatch = businessDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!dateMatch) {
    throw new Error("Invalid businessDate format. Must be YYYY-MM-DD.");
  }

  const [, yearStr, monthStr, dayStr] = dateMatch;
  const year = parseInt(yearStr, 10);
  const month = parseInt(monthStr, 10);
  const day = parseInt(dayStr, 10);

  const d = new Date(Date.UTC(year, month - 1, day));
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() + 1 !== month ||
    d.getUTCDate() !== day
  ) {
    throw new Error("Invalid calendar date.");
  }

  const startInclusiveStr = `${businessDate}T00:00:00+07:00`;
  const startInclusive = new Date(startInclusiveStr);
  const endExclusive = new Date(startInclusive);
  endExclusive.setDate(endExclusive.getDate() + 1);

  if (isNaN(startInclusive.getTime())) {
    throw new Error("Invalid business date bounds");
  }

  return { startInclusive, endExclusive };
}

export function computeCampaignMembershipFingerprint(
  campaignIds: string[],
): string {
  const canonicalIds = [...campaignIds].sort();
  const fingerprintInput = JSON.stringify(canonicalIds);
  return createHash("sha256").update(fingerprintInput).digest("hex");
}


export type WebsiteDataStatus = "AVAILABLE" | "UNKNOWN" | "NOT_IMPORTED";

export interface PreviewCampaignRow {
  readonly metaCampaignId: string;
  readonly metaCampaignName: string;
  readonly adAccountId: string;
  readonly adAccountName: string;
  readonly websiteLeads: number | null;
}

export interface PixelSnapshotPreview {
  readonly landingPage: {
    readonly id: string;
    readonly name: string;
  };
  readonly businessDate: string;
  readonly websiteDataStatus: WebsiteDataStatus;
  readonly campaignMembershipFingerprint: string;
  readonly rows: readonly PreviewCampaignRow[];
  readonly diagnostics: {
    readonly totalWebsiteLeads: number | null;
    readonly unattributedWebsiteLeads: number | null;
    readonly inactiveCampaignWebsiteLeads: number | null;
  };
}

export async function getPixelSnapshotPreview(
  request: PixelSnapshotPreviewRequest,
): Promise<PixelSnapshotPreview> {
  // 1. Validate date format and real calendar date
  const { startInclusive, endExclusive } = resolveBusinessDateBounds(
    request.businessDate,
  );

  // 2. Fetch authoritative LP
  const lp = await db.query.landingPages.findFirst({
    where: eq(landingPages.id, request.landingPageId),
  });

  if (!lp) {
    throw new Error(`Landing Page not found: ${request.landingPageId}`);
  }

  // 3. Date Boundaries in Asia/Jakarta (already resolved in step 1)

  // 4. Fetch Active Campaigns with Deterministic Ordering
  const activeCampaigns = await db
    .select({
      metaCampaignId: metaCampaigns.id,
      metaCampaignName: metaCampaigns.name,
      adAccountId: adAccounts.id,
      adAccountName: adAccounts.name,
    })
    .from(metaCampaigns)
    .innerJoin(adAccounts, eq(metaCampaigns.adAccountId, adAccounts.id))
    .where(
      and(
        eq(metaCampaigns.landingPageId, request.landingPageId),
        eq(metaCampaigns.status, "ACTIVE"),
      ),
    )
    .orderBy(
      asc(adAccounts.name),
      asc(adAccounts.id),
      asc(metaCampaigns.name),
      asc(metaCampaigns.id),
    );

  // 5. Generate Fingerprint
  const campaignIds = activeCampaigns.map((c) => c.metaCampaignId);
  const campaignMembershipFingerprint =
    computeCampaignMembershipFingerprint(campaignIds);

  // 6. Grouped Website Query
  // Check if there's any website data at all for this LP/Date (regardless of SUCCESS/WAITING or attribution)
  const totalAnyTx = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(websiteTransactions)
    .innerJoin(
      importBatches,
      eq(websiteTransactions.importBatchId, importBatches.id),
    )
    .where(
      and(
        eq(importBatches.landingPageId, request.landingPageId),
        gte(websiteTransactions.transactionDate, startInclusive),
        lt(websiteTransactions.transactionDate, endExclusive),
      ),
    );

  const hasAnyTx = totalAnyTx[0].count > 0;
  // Because Phase 3 does not persist an authoritative import coverage window for zero transactions,
  // we must return UNKNOWN instead of NOT_IMPORTED when count is 0.
  const websiteDataStatus: WebsiteDataStatus = hasAnyTx
    ? "AVAILABLE"
    : "UNKNOWN";

  // Grouped query for actual leads
  const websiteStats = await db
    .select({
      metaCampaignId: websiteTransactions.metaCampaignId,
      count: sql<number>`count(*)::int`,
    })
    .from(websiteTransactions)
    .innerJoin(
      importBatches,
      eq(websiteTransactions.importBatchId, importBatches.id),
    )
    .where(
      and(
        eq(importBatches.landingPageId, request.landingPageId),
        gte(websiteTransactions.transactionDate, startInclusive),
        lt(websiteTransactions.transactionDate, endExclusive),
        inArray(websiteTransactions.status, ["SUCCESS", "WAITING"]),
      ),
    )
    .groupBy(websiteTransactions.metaCampaignId);

  // 7. Aggregate
  let totalWebsiteLeads = 0;
  let unattributedWebsiteLeads = 0;
  let inactiveCampaignWebsiteLeads = 0;
  const activeCampaignCounts = new Map<string, number>();

  const activeIdsSet = new Set(campaignIds);

  for (const row of websiteStats) {
    totalWebsiteLeads += row.count;

    // Relying on pair-null DB invariant: if metaCampaignId is null, attributionMappingId is null.
    if (row.metaCampaignId === null) {
      unattributedWebsiteLeads += row.count;
    } else if (!activeIdsSet.has(row.metaCampaignId)) {
      inactiveCampaignWebsiteLeads += row.count;
    } else {
      const current = activeCampaignCounts.get(row.metaCampaignId) ?? 0;
      activeCampaignCounts.set(row.metaCampaignId, current + row.count);
    }
  }

  // 8. Map to rows
  const rows: PreviewCampaignRow[] = activeCampaigns.map((c) => ({
    ...c,
    websiteLeads:
      websiteDataStatus === "AVAILABLE"
        ? (activeCampaignCounts.get(c.metaCampaignId) ?? 0)
        : null,
  }));

  return {
    landingPage: {
      id: lp.id,
      name: lp.name,
    },
    businessDate: request.businessDate,
    websiteDataStatus,
    campaignMembershipFingerprint,
    rows,
    diagnostics: {
      totalWebsiteLeads:
        websiteDataStatus === "AVAILABLE" ? totalWebsiteLeads : null,
      unattributedWebsiteLeads:
        websiteDataStatus === "AVAILABLE" ? unattributedWebsiteLeads : null,
      inactiveCampaignWebsiteLeads:
        websiteDataStatus === "AVAILABLE" ? inactiveCampaignWebsiteLeads : null,
    },
  };
}
