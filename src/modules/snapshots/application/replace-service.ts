import { db } from "@/db/client";
import { eq, sql } from "drizzle-orm";
import { getAdvisoryLockId } from "@/modules/attribution/infrastructure/locks";
import { pixelSnapshots } from "@/db/schema/snapshots";
import { auditLogs } from "@/db/schema/audit";
import crypto from "crypto";
import {
  captureAndPersistSnapshotInTransaction,
  PixelSnapshotItemInput,
} from "./save-service";

export interface ReplacePixelSnapshotRequest {
  readonly targetSnapshotId: string;
  readonly campaignMembershipFingerprint: string;
  readonly reason: string;
  readonly items: readonly PixelSnapshotItemInput[];
}

export interface ReplacePixelSnapshotContext {
  readonly actorUserId: string;
}

export interface ReplacePixelSnapshotResponse {
  readonly oldSnapshotId: string;
  readonly newSnapshotId: string;
  readonly status: string;
  readonly capturedAt: Date;
  readonly landingPageId: string;
  readonly businessDate: string;
  readonly oldSnapshotStatus: string;
}

const DIRECT_REPLACEMENT_UNIQUE_CONSTRAINT =
  "pixel_snapshots_replacement_unique";

function isDirectReplacementUniqueViolation(error: unknown): boolean {
  let current: unknown = error;

  for (let depth = 0; depth < 5 && current; depth += 1) {
    if (typeof current !== "object") return false;

    const databaseError = current as {
      code?: unknown;
      constraint?: unknown;
      constraint_name?: unknown;
      cause?: unknown;
    };
    const constraint =
      databaseError.constraint_name ?? databaseError.constraint;

    if (
      databaseError.code === "23505" &&
      constraint === DIRECT_REPLACEMENT_UNIQUE_CONSTRAINT
    ) {
      return true;
    }

    current = databaseError.cause;
  }

  return false;
}

export async function replacePixelSnapshot(
  request: ReplacePixelSnapshotRequest,
  context: ReplacePixelSnapshotContext,
): Promise<ReplacePixelSnapshotResponse> {
  const { actorUserId } = context;

  if (!request.targetSnapshotId) {
    throw new Error("Missing targetSnapshotId");
  }

  const reason = request.reason?.trim();
  if (!reason) {
    throw new Error("SNAPSHOT_REPLACEMENT_REASON_INVALID");
  }

  const oldSnapshotId = request.targetSnapshotId;
  let newSnapshotId = "";
  let capturedAt: Date;
  let landingPageId = "";
  let businessDate = "";

  // 1. Initial read outside lock ONLY to get candidate LP
  const initialTarget = await db.query.pixelSnapshots.findFirst({
    where: eq(pixelSnapshots.id, request.targetSnapshotId),
    columns: { landingPageId: true },
  });

  if (!initialTarget) {
    throw new Error("SNAPSHOT_NOT_FOUND");
  }

  const candidateLandingPageId = initialTarget.landingPageId;

  try {
    await db.transaction(
      async (tx) => {
        // 2. Acquire Phase 4 shared LP advisory transaction lock
        const lockId = getAdvisoryLockId(candidateLandingPageId);
        await tx.execute(
          sql`SELECT pg_advisory_xact_lock(${lockId[0]}, ${lockId[1]})`,
        );

        // 3. SELECT target snapshot FOR UPDATE
        const [lockedTarget] = await tx
          .select()
          .from(pixelSnapshots)
          .where(eq(pixelSnapshots.id, request.targetSnapshotId))
          .for("update");

        if (!lockedTarget) {
          throw new Error("SNAPSHOT_NOT_FOUND");
        }

        // 4 & 5. Revalidate authoritative locked target LP
        if (lockedTarget.landingPageId !== candidateLandingPageId) {
          throw new Error("SNAPSHOT_REPLACEMENT_TARGET_LP_MISMATCH");
        }

        // 6. Verify VALID
        if (lockedTarget.status !== "VALID") {
          throw new Error("SNAPSHOT_REPLACEMENT_TARGET_NOT_VALID");
        }

        landingPageId = lockedTarget.landingPageId;
        businessDate = lockedTarget.businessDate;

        // 12. Determine whether target already has a direct replacement
        const existingReplacement = await tx
          .select({ id: pixelSnapshots.id })
          .from(pixelSnapshots)
          .where(eq(pixelSnapshots.replacesSnapshotId, lockedTarget.id));
        if (existingReplacement.length > 0) {
          throw new Error("SNAPSHOT_REPLACEMENT_ALREADY_EXISTS");
        }

        // 7 & 8. Run authoritative capture under same LP lock + same transaction
        const captureResult = await captureAndPersistSnapshotInTransaction(
          tx,
          {
            landingPageId,
            businessDate,
            campaignMembershipFingerprint:
              request.campaignMembershipFingerprint,
            items: request.items,
          },
          { actorUserId, replacesSnapshotId: lockedTarget.id },
        );

        newSnapshotId = captureResult.snapshotId;
        capturedAt = captureResult.capturedAt;

        // 9 & 21 & 22. VOID target - ONLY AFTER CAPTURE VALIDATION
        await tx
          .update(pixelSnapshots)
          .set({
            status: "VOID",
            voidedAt: sql`now()`,
            voidedBy: actorUserId,
            voidReason: reason,
          })
          .where(eq(pixelSnapshots.id, lockedTarget.id));
      },
      { isolationLevel: "repeatable read" },
    );
  } catch (error) {
    if (isDirectReplacementUniqueViolation(error)) {
      throw new Error("SNAPSHOT_REPLACEMENT_ALREADY_EXISTS");
    }
    throw error;
  }

  // 25. Best-effort PIXEL_SNAPSHOT_REPLACED audit
  try {
    await db.insert(auditLogs).values({
      id: crypto.randomUUID(),
      actorUserId,
      action: "PIXEL_SNAPSHOT_REPLACED",
      entityType: "pixel_snapshot",
      entityId: newSnapshotId,
      metadata: {
        oldSnapshotId,
        newSnapshotId,
        landingPageId,
        businessDate,
        reason,
        actorUserId,
      },
    });
  } catch (auditErr) {
    console.error(
      "Best-effort audit logging failed for snapshot replacement",
      auditErr,
    );
  }

  return {
    oldSnapshotId,
    newSnapshotId,
    status: "VALID",
    capturedAt: capturedAt!,
    landingPageId,
    businessDate,
    oldSnapshotStatus: "VOID",
  };
}
