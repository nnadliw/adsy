import { db } from "@/db/client";
import { and, asc, eq, gte, inArray, isNotNull, lt, sql } from "drizzle-orm";
import { getAdvisoryLockId } from "@/modules/attribution/infrastructure/locks";
import {
  landingPages,
  metaCampaigns,
  adAccounts,
} from "@/db/schema/master-data";
import {
  websiteTransactions,
  websiteTransactionVersions,
  importBatches,
} from "@/db/schema/website";
import {
  pixelSnapshots,
  pixelSnapshotItems,
  pixelSnapshotMemberships,
} from "@/db/schema/snapshots";
import { auditLogs } from "@/db/schema/audit";
import crypto from "crypto";
import {
  resolveBusinessDateBounds,
  computeCampaignMembershipFingerprint,
} from "./preview-service";

export type SnapshotTransaction = Parameters<
  Parameters<typeof db.transaction>[0]
>[0];

export interface PixelSnapshotItemInput {
  readonly metaCampaignId: string;
  readonly metaLeads: number;
  readonly spend: string;
  readonly metaConversionValue: string;
}

export interface CreatePixelSnapshotRequest {
  readonly landingPageId: string;
  readonly businessDate: string; // YYYY-MM-DD
  readonly campaignMembershipFingerprint: string;
  readonly items: readonly PixelSnapshotItemInput[];
}

export interface CreatePixelSnapshotContext {
  readonly actorUserId: string;
}

export interface CreatePixelSnapshotResponse {
  readonly snapshotId: string;
  readonly landingPageId: string;
  readonly businessDate: string;
  readonly capturedAt: Date;
  readonly status: string;
  readonly itemCount: number;
  readonly membershipCount: number;
}

function validateSnapshotCaptureRequest(request: CreatePixelSnapshotRequest) {
  if (!request.landingPageId || !request.businessDate) {
    throw new Error("Missing landingPageId or businessDate");
  }

  if (request.items.length === 0) {
    throw new Error("SNAPSHOT_NO_ACTIVE_CAMPAIGNS");
  }

  const uniqueItemIds = new Set<string>();
  for (const item of request.items) {
    if (uniqueItemIds.has(item.metaCampaignId)) {
      throw new Error("SNAPSHOT_DUPLICATE_CAMPAIGN_ITEM");
    }
    uniqueItemIds.add(item.metaCampaignId);

    if (!Number.isSafeInteger(item.metaLeads) || item.metaLeads < 0) {
      throw new Error(`Invalid metaLeads for campaign ${item.metaCampaignId}`);
    }
    if (!/^0$|^[1-9]\d*$/.test(item.spend)) {
      throw new Error(`Invalid spend for campaign ${item.metaCampaignId}`);
    }
    if (BigInt(item.spend) > 9223372036854775807n) {
      throw new Error(`Invalid spend for campaign ${item.metaCampaignId}`);
    }
    if (!/^0$|^[1-9]\d*$/.test(item.metaConversionValue)) {
      throw new Error(
        `Invalid metaConversionValue for campaign ${item.metaCampaignId}`,
      );
    }
    if (BigInt(item.metaConversionValue) > 9223372036854775807n) {
      throw new Error(
        `Invalid metaConversionValue for campaign ${item.metaCampaignId}`,
      );
    }
  }

  return resolveBusinessDateBounds(request.businessDate);
}

export async function captureAndPersistSnapshotInTransaction(
  tx: SnapshotTransaction,
  request: CreatePixelSnapshotRequest,
  context: { actorUserId: string; replacesSnapshotId: string | null },
) {
  const { actorUserId, replacesSnapshotId } = context;
  const { startInclusive, endExclusive } =
    validateSnapshotCaptureRequest(request);

  const snapshotId = crypto.randomUUID();
  let itemCount = 0;
  let membershipCount = 0;

  // 2. Verify Landing Page
  const lp = await tx.query.landingPages.findFirst({
    where: eq(landingPages.id, request.landingPageId),
  });
  if (!lp) {
    throw new Error("Landing Page not found");
  }

  // 3. Re-resolve ACTIVE Meta Campaign membership
  const activeCampaigns = await tx
    .select({
      metaCampaignId: metaCampaigns.id,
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

  if (activeCampaigns.length === 0) {
    throw new Error("SNAPSHOT_NO_ACTIVE_CAMPAIGNS");
  }

  // 4. Validate fingerprint
  const activeCampaignIds = activeCampaigns.map((c) => c.metaCampaignId);
  const computedFingerprint =
    computeCampaignMembershipFingerprint(activeCampaignIds);
  if (computedFingerprint !== request.campaignMembershipFingerprint) {
    throw new Error("SNAPSHOT_CAMPAIGN_MEMBERSHIP_CHANGED");
  }

  // 5. Validate exact submitted item set
  const activeIdsSet = new Set(activeCampaignIds);
  for (const item of request.items) {
    if (!activeIdsSet.has(item.metaCampaignId)) {
      throw new Error("SNAPSHOT_CAMPAIGN_ITEM_SET_MISMATCH");
    }
  }
  if (request.items.length !== activeCampaignIds.length) {
    throw new Error("SNAPSHOT_CAMPAIGN_ITEM_SET_MISMATCH");
  }

  // 6. Establish website data evidence
  const totalAnyTx = await tx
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

  if (totalAnyTx[0].count === 0) {
    throw new Error("SNAPSHOT_WEBSITE_DATA_UNKNOWN");
  }

  // 7. Select authoritative website membership and exact version (set-based)
  const resolvedRows = await tx
    .select({
      websiteTransactionId: websiteTransactions.id,
      transactionVersionId: websiteTransactionVersions.id,
      metaCampaignId: websiteTransactions.metaCampaignId,
      txDate: websiteTransactions.transactionDate,
      txStatus: websiteTransactions.status,
      vDate: websiteTransactionVersions.transactionDate,
      vStatus: websiteTransactionVersions.status,
    })
    .from(websiteTransactions)
    .innerJoin(
      importBatches,
      eq(websiteTransactions.importBatchId, importBatches.id),
    )
    // LEFT JOIN because we must explicitly catch if a transaction misses a version
    .leftJoin(
      websiteTransactionVersions,
      and(
        eq(
          websiteTransactionVersions.websiteTransactionId,
          websiteTransactions.id,
        ),
        eq(
          websiteTransactionVersions.importBatchId,
          websiteTransactions.importBatchId,
        ),
      ),
    )
    .where(
      and(
        eq(importBatches.landingPageId, request.landingPageId),
        gte(websiteTransactions.transactionDate, startInclusive),
        lt(websiteTransactions.transactionDate, endExclusive),
        inArray(websiteTransactions.status, ["SUCCESS", "WAITING"]),
        isNotNull(websiteTransactions.metaCampaignId),
        isNotNull(websiteTransactions.attributionMappingId),
        inArray(websiteTransactions.metaCampaignId, activeCampaignIds),
      ),
    );

  // 8. Validate version cardinality manually to avoid false negatives from inner join filtering
  const versionCardinality = new Map<string, number>();
  for (const row of resolvedRows) {
    const currentCount = versionCardinality.get(row.websiteTransactionId) || 0;
    versionCardinality.set(row.websiteTransactionId, currentCount + 1);
    if (!row.transactionVersionId) {
      throw new Error("SNAPSHOT_TRANSACTION_VERSION_PROVENANCE_INVALID");
    }
    // Current version consistency sanity check
    if (
      row.txDate.getTime() !== row.vDate?.getTime() ||
      row.txStatus !== row.vStatus
    ) {
      throw new Error("SNAPSHOT_TRANSACTION_VERSION_PROVENANCE_INVALID");
    }
  }

  for (const count of versionCardinality.values()) {
    if (count !== 1) {
      throw new Error("SNAPSHOT_TRANSACTION_VERSION_PROVENANCE_INVALID");
    }
  }

  // 9. Compute websiteLeads exclusively from exact selected memberships
  const websiteLeadsByCampaign = new Map<string, number>();
  for (const row of resolvedRows) {
    const campaignId = row.metaCampaignId as string;
    websiteLeadsByCampaign.set(
      campaignId,
      (websiteLeadsByCampaign.get(campaignId) || 0) + 1,
    );
  }

  // 10. Insert VALID snapshot header
  const [insertedHeader] = await tx
    .insert(pixelSnapshots)
    .values({
      id: snapshotId,
      landingPageId: request.landingPageId,
      businessDate: request.businessDate,
      status: "VALID",
      createdBy: actorUserId,
      replacesSnapshotId,
      voidedAt: null,
      voidedBy: null,
      voidReason: null,
    })
    .returning({ capturedAt: pixelSnapshots.capturedAt });

  const capturedAt = insertedHeader.capturedAt;

  // 11. Insert all active-campaign items
  const itemsToInsert = request.items.map((item) => {
    return {
      id: crypto.randomUUID(),
      snapshotId,
      metaCampaignId: item.metaCampaignId,
      metaLeads: item.metaLeads,
      spend: BigInt(item.spend),
      metaConversionValue: BigInt(item.metaConversionValue),
      websiteLeads: websiteLeadsByCampaign.get(item.metaCampaignId) || 0,
    };
  });

  const insertedItems = await tx
    .insert(pixelSnapshotItems)
    .values(itemsToInsert)
    .returning({
      id: pixelSnapshotItems.id,
      metaCampaignId: pixelSnapshotItems.metaCampaignId,
    });

  itemCount = insertedItems.length;

  // 12. Map metaCampaignId -> persisted snapshotItemId
  const itemMap = new Map<string, string>();
  for (const item of insertedItems) {
    itemMap.set(item.metaCampaignId, item.id);
  }

  // 13. Insert memberships
  if (resolvedRows.length > 0) {
    const membershipsToInsert = resolvedRows.map((row) => {
      const snapshotItemId = itemMap.get(row.metaCampaignId as string);
      if (!snapshotItemId) {
        throw new Error("Missing snapshot item id for membership mapping");
      }
      return {
        id: crypto.randomUUID(),
        snapshotId,
        snapshotItemId,
        websiteTransactionId: row.websiteTransactionId,
        transactionVersionId: row.transactionVersionId as string,
      };
    });

    await tx.insert(pixelSnapshotMemberships).values(membershipsToInsert);
    membershipCount = membershipsToInsert.length;
  }

  return {
    snapshotId,
    capturedAt,
    itemCount,
    membershipCount,
  };
}

export async function createPixelSnapshot(
  request: CreatePixelSnapshotRequest,
  context: CreatePixelSnapshotContext,
): Promise<CreatePixelSnapshotResponse> {
  const { actorUserId } = context;

  // Preserve the 5.3 contract: malformed capture input fails before opening
  // the business transaction or taking the Landing Page advisory lock.
  validateSnapshotCaptureRequest(request);

  let capturedAt: Date;
  let itemCount = 0;
  let membershipCount = 0;
  let snapshotId = "";

  // Use repeatable read for coherent MVCC view
  await db.transaction(
    async (tx) => {
      // 1. Acquire existing Phase 4 LP advisory lock
      const lockId = getAdvisoryLockId(request.landingPageId);
      await tx.execute(
        sql`SELECT pg_advisory_xact_lock(${lockId[0]}, ${lockId[1]})`,
      );

      const result = await captureAndPersistSnapshotInTransaction(tx, request, {
        actorUserId,
        replacesSnapshotId: null,
      });

      snapshotId = result.snapshotId;
      capturedAt = result.capturedAt;
      itemCount = result.itemCount;
      membershipCount = result.membershipCount;
    },
    { isolationLevel: "repeatable read" },
  );

  // 14. Best-effort PIXEL_SNAPSHOT_CREATED audit
  try {
    await db.insert(auditLogs).values({
      id: crypto.randomUUID(),
      actorUserId,
      action: "PIXEL_SNAPSHOT_CREATED",
      entityType: "pixel_snapshot",
      entityId: snapshotId,
      metadata: {
        landingPageId: request.landingPageId,
        businessDate: request.businessDate,
        itemCount,
        membershipCount,
      },
    });
  } catch (auditErr) {
    // Audit failure must not roll back the already successful snapshot.
    console.error(
      "Best-effort audit logging failed for snapshot creation",
      auditErr,
    );
  }

  // Definite assignment assertion for capturedAt
  return {
    snapshotId,
    landingPageId: request.landingPageId,
    businessDate: request.businessDate,
    capturedAt: capturedAt!,
    status: "VALID",
    itemCount,
    membershipCount,
  };
}
