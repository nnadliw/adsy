"use server";

import { z } from "zod";
import { requirePermission } from "@/modules/auth/session";
import { replacePixelSnapshot } from "@/modules/snapshots/application/replace-service";
import { revalidatePath } from "next/cache";

const pixelSnapshotItemSchema = z.object({
  metaCampaignId: z.string().uuid(),
  metaLeads: z.number().int().min(0),
  spend: z.string().regex(/^0$|^[1-9]\d*$/),
  metaConversionValue: z.string().regex(/^0$|^[1-9]\d*$/),
});

const replacePixelSnapshotSchema = z.object({
  targetSnapshotId: z.string().uuid(),
  campaignMembershipFingerprint: z.string().min(1),
  reason: z.string().trim().min(1),
  items: z.array(pixelSnapshotItemSchema).min(1),
});

export async function replacePixelSnapshotAction(
  input: z.infer<typeof replacePixelSnapshotSchema>,
) {
  const session = await requirePermission("manage:snapshots");

  const parsed = replacePixelSnapshotSchema.parse(input);

  const result = await replacePixelSnapshot(
    {
      targetSnapshotId: parsed.targetSnapshotId,
      campaignMembershipFingerprint: parsed.campaignMembershipFingerprint,
      reason: parsed.reason,
      items: parsed.items,
    },
    { actorUserId: session.user.id },
  );

  revalidatePath("/snapshots");
  revalidatePath(`/snapshots/${result.newSnapshotId}`);
  revalidatePath(`/snapshots/${result.oldSnapshotId}`);

  return result;
}
