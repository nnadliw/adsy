import type { ExactSignatureInput } from "@/modules/attribution/domain/signature";

export const ENTITY_STATUSES = ["ACTIVE", "INACTIVE"] as const;
export type EntityStatus = (typeof ENTITY_STATUSES)[number];

export interface AdAccountRecord {
  readonly id: string;
  readonly name: string;
  readonly status: EntityStatus;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export type LandingPageRecord = AdAccountRecord;

export interface MetaCampaignRecord extends AdAccountRecord {
  readonly adAccountId: string;
  readonly landingPageId: string;
}

export interface MetaCampaignListItem extends MetaCampaignRecord {
  readonly adAccountName: string;
  readonly landingPageName: string;
  readonly activeMappingCount: number;
}

export interface AttributionMappingRecord {
  readonly id: string;
  readonly metaCampaignId: string;
  readonly landingPageId: string;
  readonly signature: ExactSignatureInput & {
    readonly hash: string;
    readonly normalizationVersion: number;
  };
  readonly status: EntityStatus;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export type AttributionMappingLifecycleOutcome =
  "CHANGED" | "ALREADY_INACTIVE" | "ALREADY_ACTIVE";

export interface AttributionMappingLifecycleResult {
  readonly mapping: AttributionMappingRecord;
  readonly outcome: AttributionMappingLifecycleOutcome;
}

export interface Actor {
  readonly userId: string;
  readonly role: "ADMIN" | "OPERATOR";
}
