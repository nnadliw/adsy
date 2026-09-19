"use server";

import { requirePermission } from "@/modules/auth/session";
import { createPixelSnapshot } from "@/modules/snapshots/application/save-service";
import type { PixelSnapshotItemInput } from "@/modules/snapshots/application/save-service";

export interface CreateSnapshotActionInput {
  readonly landingPageId: string;
  readonly businessDate: string;
  readonly campaignMembershipFingerprint: string;
  readonly items: readonly PixelSnapshotItemInput[];
}

export async function createPixelSnapshotAction(input: CreateSnapshotActionInput) {
  const session = await requirePermission("operate:snapshots");
  
  return createPixelSnapshot(input, {
    actorUserId: session.user.id,
  });
}
