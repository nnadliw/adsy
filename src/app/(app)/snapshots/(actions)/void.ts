"use server";

import { requirePermission } from "@/modules/auth/session";
import { voidPixelSnapshot } from "@/modules/snapshots/application/void-service";

export interface VoidSnapshotActionInput {
  readonly snapshotId: string;
  readonly reason: string;
}

export async function voidPixelSnapshotAction(input: VoidSnapshotActionInput) {
  const session = await requirePermission("manage:snapshots");

  return voidPixelSnapshot(
    {
      snapshotId: input.snapshotId,
      reason: input.reason,
    },
    {
      actorUserId: session.user.id,
    },
  );
}
