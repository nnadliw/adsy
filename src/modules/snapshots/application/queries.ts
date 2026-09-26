import { db } from "@/db/client";
import {
  pixelSnapshots,
  pixelSnapshotItems,
  pixelSnapshotMemberships,
} from "@/db/schema/snapshots";
import {
  landingPages,
  metaCampaigns,
  adAccounts,
} from "@/db/schema/master-data";
import { users } from "@/db/schema/auth";
import { and, desc, eq, gte, lte, sql, count } from "drizzle-orm";
import { requirePermission } from "@/modules/auth/session";
import { resolveBusinessDateBounds } from "./preview-service";

export interface GetSnapshotHistoryParams {
  landingPageId?: string;
  dateFrom?: string;
  dateTo?: string;
  status?: "VALID" | "VOID";
  page?: number;
  pageSize?: number;
}

export interface SnapshotHistoryRow {
  snapshotId: string;
  landingPageId: string;
  landingPageName: string;
  businessDate: string;
  capturedAt: Date;
  status: "VALID" | "VOID";
  createdBy: {
    userId: string;
    displayIdentifier: string | null;
  };
  itemCount: number;
  membershipCount: number;
  replacesSnapshotId: string | null;
  voidedAt: Date | null;
  voidedBy: string | null;
  voidReason: string | null;
}

export interface Paginated<T> {
  rows: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface SnapshotDetailItem {
  snapshotItemId: string;
  metaCampaignId: string;
  metaCampaignName: string | null;
  adAccountId: string | null;
  adAccountName: string | null;
  metaLeads: number;
  spend: string;
  metaConversionValue: string;
  websiteLeads: number;
  slsh: number;
  roas: string | null;
}

export interface SnapshotDetail {
  snapshotId: string;
  landingPageId: string;
  landingPageName: string;
  businessDate: string;
  capturedAt: Date;
  status: "VALID" | "VOID";
  createdBy: string;
  replacesSnapshotId: string | null;
  replacementSnapshotId: string | null;
  voidedAt: Date | null;
  voidedBy: string | null;
  voidReason: string | null;
  items: SnapshotDetailItem[];
  membershipCount: number;
}

export interface LatestValidSnapshot {
  snapshotId: string;
  landingPageId: string;
  businessDate: string;
  capturedAt: Date;
}

export class SnapshotQueriesService {
  async getSnapshotHistory(
    params: GetSnapshotHistoryParams,
  ): Promise<Paginated<SnapshotHistoryRow>> {
    await requirePermission("operate:snapshots");

    if (params.dateFrom) resolveBusinessDateBounds(params.dateFrom);
    if (params.dateTo) resolveBusinessDateBounds(params.dateTo);
    if (params.dateFrom && params.dateTo && params.dateFrom > params.dateTo) {
      throw new Error("dateFrom cannot be greater than dateTo");
    }

    const conditions = [];
    if (params.landingPageId) {
      conditions.push(eq(pixelSnapshots.landingPageId, params.landingPageId));
    }
    if (params.dateFrom) {
      conditions.push(gte(pixelSnapshots.businessDate, params.dateFrom));
    }
    if (params.dateTo) {
      conditions.push(lte(pixelSnapshots.businessDate, params.dateTo));
    }
    if (params.status) {
      conditions.push(eq(pixelSnapshots.status, params.status));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const page = Math.max(1, params.page || 1);
    const pageSize = Math.min(50, Math.max(1, params.pageSize || 20));
    const offset = (page - 1) * pageSize;

    // We must avoid N+1 and avoid cross join explosions.
    const [{ count: totalCountStr }] = await db
      .select({ count: count() })
      .from(pixelSnapshots)
      .where(whereClause);

    const total = Number(totalCountStr);
    const totalPages = Math.ceil(total / pageSize) || 1;

    if (total === 0) {
      return { rows: [], page, pageSize, total, totalPages };
    }

    const rawRows = await db
      .select({
        snapshot: pixelSnapshots,
        landingPage: {
          id: landingPages.id,
          name: landingPages.name,
        },
        user: {
          id: users.id,
          email: users.email,
        },
        itemCount: sql<number>`(
          SELECT CAST(count(*) AS INTEGER)
          FROM ${pixelSnapshotItems}
          WHERE ${pixelSnapshotItems.snapshotId} = ${pixelSnapshots.id}
        )`,
        membershipCount: sql<number>`(
          SELECT CAST(count(*) AS INTEGER)
          FROM ${pixelSnapshotMemberships}
          WHERE ${pixelSnapshotMemberships.snapshotId} = ${pixelSnapshots.id}
        )`,
      })
      .from(pixelSnapshots)
      .innerJoin(
        landingPages,
        eq(pixelSnapshots.landingPageId, landingPages.id),
      )
      .innerJoin(users, eq(pixelSnapshots.createdBy, users.id))
      .where(whereClause)
      .orderBy(
        desc(pixelSnapshots.businessDate),
        desc(pixelSnapshots.capturedAt),
        desc(pixelSnapshots.id),
      )
      .limit(pageSize)
      .offset(offset);

    const rows: SnapshotHistoryRow[] = rawRows.map((r) => ({
      snapshotId: r.snapshot.id,
      landingPageId: r.snapshot.landingPageId,
      landingPageName: r.landingPage.name,
      businessDate: r.snapshot.businessDate,
      capturedAt: r.snapshot.capturedAt,
      status: r.snapshot.status,
      createdBy: {
        userId: r.user.id,
        displayIdentifier: r.user.email,
      },
      itemCount: r.itemCount,
      membershipCount: r.membershipCount,
      replacesSnapshotId: r.snapshot.replacesSnapshotId,
      voidedAt: r.snapshot.voidedAt,
      voidedBy: r.snapshot.voidedBy,
      voidReason: r.snapshot.voidReason,
    }));

    return { rows, page, pageSize, total, totalPages };
  }

  async getSnapshotDetail(snapshotId: string): Promise<SnapshotDetail> {
    await requirePermission("operate:snapshots");

    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(snapshotId)) {
      throw new Error("SNAPSHOT_NOT_FOUND");
    }

    const snapshotRows = await db
      .select({
        snapshot: pixelSnapshots,
        landingPageName: landingPages.name,
        replacementSnapshotId: sql<string | null>`(
          SELECT id 
          FROM ${pixelSnapshots} AS ps2 
          WHERE ps2.replaces_snapshot_id = ${pixelSnapshots.id}
          LIMIT 1
        )`,
      })
      .from(pixelSnapshots)
      .innerJoin(
        landingPages,
        eq(pixelSnapshots.landingPageId, landingPages.id),
      )
      .where(eq(pixelSnapshots.id, snapshotId));

    if (snapshotRows.length === 0) {
      throw new Error("SNAPSHOT_NOT_FOUND");
    }

    const { snapshot, landingPageName, replacementSnapshotId } =
      snapshotRows[0];

    const rawItems = await db
      .select({
        item: pixelSnapshotItems,
        campaign: metaCampaigns,
        adAccount: adAccounts,
      })
      .from(pixelSnapshotItems)
      .leftJoin(
        metaCampaigns,
        eq(pixelSnapshotItems.metaCampaignId, metaCampaigns.id),
      )
      .leftJoin(adAccounts, eq(metaCampaigns.adAccountId, adAccounts.id))
      .where(eq(pixelSnapshotItems.snapshotId, snapshotId))
      .orderBy(
        sql`COALESCE(${adAccounts.name}, '') ASC`,
        sql`COALESCE(${adAccounts.id}, '00000000-0000-0000-0000-000000000000') ASC`,
        sql`COALESCE(${metaCampaigns.name}, '') ASC`,
        sql`COALESCE(${metaCampaigns.id}, '00000000-0000-0000-0000-000000000000') ASC`,
      );

    const items: SnapshotDetailItem[] = rawItems.map((r) => {
      const slsh = r.item.metaLeads - r.item.websiteLeads;
      let roas: string | null = null;
      // Drizzle parses bigint to BigInt at runtime if mode="bigint" is used.
      // But we will coerce to BigInt to be perfectly safe, as postgres returns string over the wire.
      const spendBn = BigInt(r.item.spend);
      const conversionBn = BigInt(r.item.metaConversionValue);

      if (spendBn !== 0n) {
        // Compute to 4 decimal places natively in BigInt to preserve precision indefinitely
        const roasInt = (conversionBn * 10000n) / spendBn;
        let roasStr = roasInt.toString();
        const isNegative = roasStr.startsWith("-");
        if (isNegative) roasStr = roasStr.slice(1);
        roasStr = roasStr.padStart(5, "0"); // pad to e.g., "00000"

        const intPart = roasStr.slice(0, -4);
        const decPart = roasStr.slice(-4).replace(/0+$/, ""); // remove trailing zeroes

        const absRoas = decPart.length > 0 ? `${intPart}.${decPart}` : intPart;
        roas = isNegative ? `-${absRoas}` : absRoas;
      }

      return {
        snapshotItemId: r.item.id,
        metaCampaignId: r.item.metaCampaignId,
        metaCampaignName: r.campaign?.name || null,
        adAccountId: r.campaign?.adAccountId || null,
        adAccountName: r.adAccount?.name || null,
        metaLeads: r.item.metaLeads,
        spend: r.item.spend.toString(), // ensuring it's a string
        metaConversionValue: r.item.metaConversionValue.toString(),
        websiteLeads: r.item.websiteLeads,
        slsh,
        roas,
      };
    });

    const [{ count: membershipCountStr }] = await db
      .select({ count: count() })
      .from(pixelSnapshotMemberships)
      .where(eq(pixelSnapshotMemberships.snapshotId, snapshotId));

    return {
      snapshotId: snapshot.id,
      landingPageId: snapshot.landingPageId,
      landingPageName,
      businessDate: snapshot.businessDate,
      capturedAt: snapshot.capturedAt,
      status: snapshot.status,
      createdBy: snapshot.createdBy,
      replacesSnapshotId: snapshot.replacesSnapshotId,
      replacementSnapshotId,
      voidedAt: snapshot.voidedAt,
      voidedBy: snapshot.voidedBy,
      voidReason: snapshot.voidReason,
      items,
      membershipCount: Number(membershipCountStr),
    };
  }

  async getLatestValidSnapshot(
    landingPageId: string,
    businessDate: string,
  ): Promise<LatestValidSnapshot | null> {
    await requirePermission("operate:snapshots");

    // validate date
    resolveBusinessDateBounds(businessDate);

    const rows = await db
      .select({
        id: pixelSnapshots.id,
        landingPageId: pixelSnapshots.landingPageId,
        businessDate: pixelSnapshots.businessDate,
        capturedAt: pixelSnapshots.capturedAt,
      })
      .from(pixelSnapshots)
      .where(
        and(
          eq(pixelSnapshots.landingPageId, landingPageId),
          eq(pixelSnapshots.businessDate, businessDate),
          eq(pixelSnapshots.status, "VALID"),
        ),
      )
      .orderBy(desc(pixelSnapshots.capturedAt), desc(pixelSnapshots.id))
      .limit(1);

    if (rows.length === 0) return null;

    return {
      snapshotId: rows[0].id,
      landingPageId: rows[0].landingPageId,
      businessDate: rows[0].businessDate,
      capturedAt: rows[0].capturedAt,
    };
  }
}
