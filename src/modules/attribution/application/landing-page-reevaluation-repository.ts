import { randomUUID } from "node:crypto";

import { asc, and, eq, gt } from "drizzle-orm";

import { db } from "@/db/client";
import { auditLogs } from "@/db/schema/audit";
import { importBatches, websiteTransactions } from "@/db/schema/website";

export const MAX_LANDING_PAGE_REEVALUATION_PAGE_SIZE = 100;

export interface LandingPageTransactionReference {
  readonly websiteTransactionId: string;
  readonly importBatchId: string;
}

export interface LandingPageTransactionEnumerationRepository {
  listTransactionPage(input: {
    landingPageId: string;
    cursor: string | null;
    limit: number;
  }): Promise<readonly LandingPageTransactionReference[]>;
}

export interface LandingPageReevaluationAuditWriter {
  recordCompletedRun(input: {
    actorUserId: string;
    landingPageId: string;
    trigger: string;
    total: number;
    changed: number;
    noChange: number;
    skipped: number;
    failed: number;
  }): Promise<void>;
}

export class DrizzleLandingPageReevaluationRepository
  implements
    LandingPageTransactionEnumerationRepository,
    LandingPageReevaluationAuditWriter
{
  async listTransactionPage(input: {
    landingPageId: string;
    cursor: string | null;
    limit: number;
  }): Promise<readonly LandingPageTransactionReference[]> {
    const limit = Math.min(
      MAX_LANDING_PAGE_REEVALUATION_PAGE_SIZE,
      Math.max(1, Math.trunc(input.limit)),
    );

    return db
      .select({
        websiteTransactionId: websiteTransactions.id,
        importBatchId: websiteTransactions.importBatchId,
      })
      .from(websiteTransactions)
      .innerJoin(
        importBatches,
        eq(importBatches.id, websiteTransactions.importBatchId),
      )
      .where(
        and(
          eq(importBatches.landingPageId, input.landingPageId),
          input.cursor ? gt(websiteTransactions.id, input.cursor) : undefined,
        ),
      )
      .orderBy(asc(websiteTransactions.id))
      .limit(limit);
  }

  async recordCompletedRun(input: {
    actorUserId: string;
    landingPageId: string;
    trigger: string;
    total: number;
    changed: number;
    noChange: number;
    skipped: number;
    failed: number;
  }): Promise<void> {
    await db.insert(auditLogs).values({
      id: randomUUID(),
      actorUserId: input.actorUserId,
      action: "LANDING_PAGE_ATTRIBUTION_REEVALUATED",
      entityType: "LANDING_PAGE",
      entityId: input.landingPageId,
      metadata: {
        trigger: input.trigger,
        total: input.total,
        changed: input.changed,
        noChange: input.noChange,
        skipped: input.skipped,
        failed: input.failed,
      },
    });
  }
}
