import { db } from "@/db/client";
import { pixelSnapshots } from "@/db/schema/snapshots";
import { auditLogs } from "@/db/schema/audit";
import { eq, sql } from "drizzle-orm";

export interface VoidSnapshotInput {
  readonly snapshotId: string;
  readonly reason: string;
}

export interface VoidSnapshotOptions {
  readonly actorUserId: string;
}

export interface VoidSnapshotResult {
  readonly snapshotId: string;
  readonly status: "VOID";
  readonly voidedAt: Date;
  readonly voidedBy: string;
  readonly voidReason: string;
}

export async function voidPixelSnapshot(
  input: VoidSnapshotInput,
  options: VoidSnapshotOptions,
): Promise<VoidSnapshotResult> {
  const trimmedReason = input.reason.trim();
  if (!trimmedReason) {
    throw new Error("SNAPSHOT_VOID_REASON_INVALID");
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.snapshotId)) {
    throw new Error("SNAPSHOT_NOT_FOUND");
  }

  const result = await db.transaction(async (tx) => {
    const rows = await tx
      .select({
        id: pixelSnapshots.id,
        status: pixelSnapshots.status,
        voidedAt: pixelSnapshots.voidedAt,
        voidedBy: pixelSnapshots.voidedBy,
        voidReason: pixelSnapshots.voidReason,
      })
      .from(pixelSnapshots)
      .where(eq(pixelSnapshots.id, input.snapshotId))
      .for("update");

    if (rows.length === 0) {
      throw new Error("SNAPSHOT_NOT_FOUND");
    }

    const target = rows[0];

    if (target.status !== "VALID") {
      throw new Error("SNAPSHOT_ALREADY_VOID");
    }

    const updatedRows = await tx
      .update(pixelSnapshots)
      .set({
        status: "VOID",
        voidedAt: sql`now()`,
        voidedBy: options.actorUserId,
        voidReason: trimmedReason,
      })
      .where(eq(pixelSnapshots.id, target.id))
      .returning({
        id: pixelSnapshots.id,
        status: pixelSnapshots.status,
        voidedAt: pixelSnapshots.voidedAt,
        voidedBy: pixelSnapshots.voidedBy,
        voidReason: pixelSnapshots.voidReason,
      });

    if (updatedRows.length === 0) {
      throw new Error("SNAPSHOT_NOT_FOUND");
    }

    const updated = updatedRows[0];

    // Explicit assertion check as requested by prompt #13 IMMUTABILITY
    // Returning explicit model
    return {
      snapshotId: updated.id,
      status: updated.status as "VOID",
      voidedAt: updated.voidedAt!,
      voidedBy: updated.voidedBy!,
      voidReason: updated.voidReason!,
    };
  });

  try {
    await db.insert(auditLogs).values({
      id: crypto.randomUUID(),
      actorUserId: options.actorUserId,
      action: "PIXEL_SNAPSHOT_VOIDED",
      entityType: "pixel_snapshot",
      entityId: result.snapshotId,
      metadata: {},
      occurredAt: new Date(),
    });
  } catch (auditErr) {
    // Best-effort audit logging failed.
    // Do not fail the successful business transaction.
    console.error("Failed to emit audit log for VOID", auditErr);
  }

  return result;
}
