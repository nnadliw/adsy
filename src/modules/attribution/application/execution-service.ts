import { randomUUID } from "node:crypto";
import { db } from "@/db/client";
import { eq, and, inArray, sql } from "drizzle-orm";
import {
  importBatches,
  transactionAttributionTriggerEnum,
  websiteTransactions,
  websiteTransactionVersions,
  transactionAttributionHistory,
} from "@/db/schema/website";
import { auditLogs } from "@/db/schema/audit";
import { attributionMappings } from "@/db/schema/master-data";
import { ApplicationError } from "@/lib/errors";
import { getAdvisoryLockId } from "../infrastructure/locks";
import { evaluateAttribution } from "../domain/matcher";
import type { Actor } from "@/modules/master-data/domain";
import type {
  NormalizedUtmSignature,
  RawUtmSignature,
  UtmField,
} from "../domain/signature";

export type AttributionBatchResult = {
  processed: number;
  changed: number;
  noChange: number;
  skipped: number;
  failed: number;
  errors: Array<{ invoiceId: string; error: string }>;
};

export type AttributionExecutionTrigger =
  (typeof transactionAttributionTriggerEnum.enumValues)[number];

export class AttributionExecutionService {
  async evaluateTransactionAttribution(
    websiteTransactionId: string,
    trigger: AttributionExecutionTrigger,
    expectedBatchId?: string,
  ): Promise<
    | "ATTRIBUTED_CHANGED"
    | "UNATTRIBUTED_CHANGED"
    | "NO_CHANGE"
    | "SKIPPED_SUPERSEDED"
  > {
    return db.transaction(async (tx) => {
      // 1. Initial dirty read for landing page
      const [dirtyTx] = await tx
        .select({ importBatchId: websiteTransactions.importBatchId })
        .from(websiteTransactions)
        .where(eq(websiteTransactions.id, websiteTransactionId));
      if (!dirtyTx) {
        throw new ApplicationError({
          code: "NOT_FOUND",
          message: "Transaction not found",
          status: 404,
        });
      }

      const [dirtyBatch] = await tx
        .select({ landingPageId: importBatches.landingPageId })
        .from(importBatches)
        .where(eq(importBatches.id, dirtyTx.importBatchId));
      if (!dirtyBatch) throw new Error("Batch not found for tx");

      const dirtyLandingPageId = dirtyBatch.landingPageId;

      // 2. Lock LP
      const [lock1, lock2] = getAdvisoryLockId(dirtyLandingPageId);
      await tx.execute(sql`SELECT pg_advisory_xact_lock(${lock1}, ${lock2})`);

      // 3. Lock Transaction
      const [lockedTx] = await tx
        .select()
        .from(websiteTransactions)
        .where(eq(websiteTransactions.id, websiteTransactionId))
        .for("update");
      if (!lockedTx) {
        throw new ApplicationError({
          code: "NOT_FOUND",
          message: "Transaction not found during lock",
          status: 404,
        });
      }

      // 4. Check superseded for import orchestration
      if (expectedBatchId && lockedTx.importBatchId !== expectedBatchId) {
        return "SKIPPED_SUPERSEDED";
      }

      // 5. Check provenance change (Manual re-evaluation protection)
      const [lockedBatch] = await tx
        .select({ landingPageId: importBatches.landingPageId })
        .from(importBatches)
        .where(eq(importBatches.id, lockedTx.importBatchId));
      if (!lockedBatch) throw new Error("Locked batch not found");

      if (lockedBatch.landingPageId !== dirtyLandingPageId) {
        throw new ApplicationError({
          code: "PROVENANCE_CHANGED_RETRY_REQUIRED",
          message: "Landing page changed",
          status: 409,
        });
      }

      // 6. Resolve version
      const versions = await tx
        .select()
        .from(websiteTransactionVersions)
        .where(
          and(
            eq(
              websiteTransactionVersions.websiteTransactionId,
              websiteTransactionId,
            ),
            eq(
              websiteTransactionVersions.importBatchId,
              lockedTx.importBatchId,
            ),
          ),
        );

      if (versions.length === 0) {
        throw new ApplicationError({
          code: "ATTRIBUTION_VERSION_PROVENANCE_INVALID",
          message: "No version found",
          status: 409,
        });
      }
      if (versions.length > 1) {
        throw new ApplicationError({
          code: "ATTRIBUTION_VERSION_PROVENANCE_INVALID",
          message: "Multiple versions found",
          status: 409,
        });
      }

      const version = versions[0];

      // 7. Load Active Mappings
      const mappingsRows = await tx
        .select()
        .from(attributionMappings)
        .where(
          and(
            eq(attributionMappings.landingPageId, dirtyLandingPageId),
            eq(attributionMappings.status, "ACTIVE"),
          ),
        );

      const mappings = mappingsRows.map((m) => ({
        mappingId: m.id,
        metaCampaignId: m.metaCampaignId,
        landingPageId: m.landingPageId,
        signature: {
          fields: m.signatureFields as unknown as readonly UtmField[],
          raw: m.rawSignature as unknown as RawUtmSignature,
          normalized:
            m.normalizedSignature as unknown as NormalizedUtmSignature,
          hash: m.signatureHash,
          normalizationVersion: m.normalizationVersion,
          utmCampaignCaseInsensitive: m.utmCampaignCaseInsensitive,
        },
      }));

      // 8. Evaluate
      const input = {
        landingPageId: dirtyLandingPageId,
        rawUtmSource: version.rawUtmSource,
        rawUtmMedium: version.rawUtmMedium,
        rawUtmCampaign: version.rawUtmCampaign,
        rawUtmTerm: version.rawUtmTerm,
        rawUtmContent: version.rawUtmContent,
        rawUtmId: version.rawUtmId,
      };

      const result = evaluateAttribution(input, mappings);

      let targetMetaCampaignId: string | null = null;
      let targetMappingId: string | null = null;
      if (result.status === "ATTRIBUTED") {
        const matchedMapping = mappingsRows.find(
          (m) => m.id === result.mappingId,
        );
        if (
          !matchedMapping ||
          matchedMapping.landingPageId !== dirtyLandingPageId
        ) {
          throw new ApplicationError({
            code: "ATTRIBUTION_LP_PERSISTENCE_INVARIANT",
            message:
              "Matched mapping does not belong to the authoritative Landing Page",
            status: 500,
          });
        }

        targetMetaCampaignId = result.metaCampaignId;
        targetMappingId = result.mappingId;
      }

      // 9. Compare
      if (
        lockedTx.metaCampaignId === targetMetaCampaignId &&
        lockedTx.attributionMappingId === targetMappingId
      ) {
        return "NO_CHANGE";
      }

      // 10. Mutate
      await tx
        .update(websiteTransactions)
        .set({
          metaCampaignId: targetMetaCampaignId,
          attributionMappingId: targetMappingId,
        })
        .where(eq(websiteTransactions.id, websiteTransactionId));

      await tx.insert(transactionAttributionHistory).values({
        websiteTransactionId,
        transactionVersionId: version.id,
        fromMetaCampaignId: lockedTx.metaCampaignId,
        toMetaCampaignId: targetMetaCampaignId,
        attributionMappingId: targetMappingId,
        trigger,
      });

      return result.status === "ATTRIBUTED"
        ? "ATTRIBUTED_CHANGED"
        : "UNATTRIBUTED_CHANGED";
    });
  }

  async runAttributionForConfirmedImport(
    batchId: string,
    actor: Actor,
  ): Promise<AttributionBatchResult> {
    const [batch] = await db
      .select({
        status: importBatches.status,
        outcomes: importBatches.reconciliationOutcomes,
      })
      .from(importBatches)
      .where(eq(importBatches.id, batchId));

    if (!batch) throw new Error("Batch not found");
    if (batch.status !== "CONFIRMED") throw new Error("Batch not confirmed");

    const outcomes = batch.outcomes as {
      rows?: Array<{ invoiceId: string; outcome: string }>;
    } | null;

    if (!outcomes || !outcomes.rows) {
      return {
        processed: 0,
        changed: 0,
        noChange: 0,
        skipped: 0,
        failed: 0,
        errors: [],
      };
    }

    const targetInvoices: { invoiceId: string; outcome: string }[] = [];
    for (const r of outcomes.rows) {
      if (r.outcome === "INSERTED" || r.outcome === "UPDATED") {
        targetInvoices.push({ invoiceId: r.invoiceId, outcome: r.outcome });
      }
    }

    if (targetInvoices.length === 0) {
      return {
        processed: 0,
        changed: 0,
        noChange: 0,
        skipped: 0,
        failed: 0,
        errors: [],
      };
    }

    const txs = await db
      .select({
        id: websiteTransactions.id,
        invoiceId: websiteTransactions.invoiceId,
      })
      .from(websiteTransactions)
      .where(
        inArray(
          websiteTransactions.invoiceId,
          targetInvoices.map((t) => t.invoiceId),
        ),
      );

    const invoiceToId = new Map(txs.map((t) => [t.invoiceId, t.id]));

    let processed = 0;
    let changed = 0;
    let noChange = 0;
    let skipped = 0;
    let failed = 0;
    const errors: Array<{ invoiceId: string; error: string }> = [];

    for (const { invoiceId, outcome } of targetInvoices) {
      processed++;
      const id = invoiceToId.get(invoiceId);
      if (!id) {
        failed++;
        errors.push({ invoiceId, error: "Transaction not found" });
        continue;
      }

      try {
        const trigger =
          outcome === "INSERTED" ? "IMPORT_EVALUATION" : "TRANSACTION_UPDATED";
        const res = await this.evaluateTransactionAttribution(
          id,
          trigger,
          batchId,
        );

        if (res === "SKIPPED_SUPERSEDED") {
          skipped++;
        } else if (res === "NO_CHANGE") {
          noChange++;
        } else {
          changed++;
        }
      } catch (err: unknown) {
        failed++;
        const message = err instanceof Error ? err.message : "Unknown error";
        errors.push({ invoiceId, error: message });
      }
    }

    try {
      await db.insert(auditLogs).values({
        id: randomUUID(),
        actorUserId: actor.userId,
        action: "IMPORT_ATTRIBUTION_EVALUATED",
        entityType: "IMPORT_BATCH",
        entityId: batchId,
        metadata: {
          processed,
          changed,
          noChange,
          skipped,
          failed,
        },
      });
    } catch (auditErr) {
      console.error(
        "Best-effort audit logging failed for attribution evaluation",
        auditErr,
      );
    }

    return { processed, changed, noChange, skipped, failed, errors };
  }
}
