import { pixelSnapshotStatusEnum } from "@/db/schema/snapshots";

export type PixelSnapshotStatus =
  (typeof pixelSnapshotStatusEnum.enumValues)[number];

export interface PixelSnapshot {
  readonly id: string;
  readonly landingPageId: string;
  readonly businessDate: string;
  readonly capturedAt: Date;
  readonly status: PixelSnapshotStatus;
  readonly replacesSnapshotId: string | null;
  readonly createdBy: string;
  readonly createdAt: Date;
  readonly voidedAt: Date | null;
  readonly voidedBy: string | null;
  readonly voidReason: string | null;
}

export interface PixelSnapshotItem {
  readonly id: string;
  readonly snapshotId: string;
  readonly metaCampaignId: string;
  readonly metaLeads: number;
  readonly spend: bigint;
  readonly metaConversionValue: bigint;
  readonly websiteLeads: number;
  readonly createdAt: Date;
}

export interface PixelSnapshotMembership {
  readonly id: string;
  readonly snapshotId: string;
  readonly snapshotItemId: string;
  readonly websiteTransactionId: string;
  readonly transactionVersionId: string;
  readonly createdAt: Date;
}
