import type { ExactSignature } from "@/modules/attribution/domain/signature";
import type {
  AdAccountRecord,
  AttributionMappingRecord,
  AttributionMappingLifecycleResult,
  EntityStatus,
  LandingPageRecord,
  MetaCampaignListItem,
  MetaCampaignRecord,
} from "@/modules/master-data/domain";

export interface AuditWrite {
  readonly actorUserId: string;
  readonly action: string;
  readonly entityType: string;
  readonly metadata?: Readonly<Record<string, unknown>>;
}

export interface MasterDataRepository {
  listAdAccounts(): Promise<readonly AdAccountRecord[]>;
  getAdAccount(id: string): Promise<AdAccountRecord | null>;
  findAdAccountByName(
    name: string,
    excludeId?: string,
  ): Promise<AdAccountRecord | null>;
  createAdAccount(name: string, audit: AuditWrite): Promise<AdAccountRecord>;
  updateAdAccount(
    id: string,
    name: string,
    audit: AuditWrite,
  ): Promise<AdAccountRecord>;
  setAdAccountStatus(
    id: string,
    status: EntityStatus,
    audit: AuditWrite,
  ): Promise<AdAccountRecord>;

  listLandingPages(): Promise<readonly LandingPageRecord[]>;
  getLandingPage(id: string): Promise<LandingPageRecord | null>;
  findLandingPageByName(
    name: string,
    excludeId?: string,
  ): Promise<LandingPageRecord | null>;
  createLandingPage(
    name: string,
    audit: AuditWrite,
  ): Promise<LandingPageRecord>;
  updateLandingPage(
    id: string,
    name: string,
    audit: AuditWrite,
  ): Promise<LandingPageRecord>;
  setLandingPageStatus(
    id: string,
    status: EntityStatus,
    audit: AuditWrite,
  ): Promise<LandingPageRecord>;

  listMetaCampaigns(): Promise<readonly MetaCampaignListItem[]>;
  getMetaCampaign(id: string): Promise<MetaCampaignRecord | null>;
  findMetaCampaignByName(
    adAccountId: string,
    name: string,
    excludeId?: string,
  ): Promise<MetaCampaignRecord | null>;
  createMetaCampaign(
    input: { name: string; adAccountId: string; landingPageId: string },
    audit: AuditWrite,
  ): Promise<MetaCampaignRecord>;
  updateMetaCampaign(
    id: string,
    input: { name: string; adAccountId: string; landingPageId: string },
    audit: AuditWrite,
  ): Promise<MetaCampaignRecord>;
  hasAttributionMappingsForMetaCampaign(id: string): Promise<boolean>;
  setMetaCampaignStatus(
    id: string,
    status: EntityStatus,
    audit: AuditWrite,
  ): Promise<MetaCampaignRecord>;

  listAttributionMappings(
    metaCampaignId: string,
  ): Promise<readonly AttributionMappingRecord[]>;
  getAttributionMapping(id: string): Promise<AttributionMappingRecord | null>;

  createAttributionMapping(
    metaCampaignId: string,
    signature: ExactSignature,
    audit: AuditWrite,
  ): Promise<AttributionMappingRecord>;
  updateAttributionMapping(
    id: string,
    signature: ExactSignature,
    audit: AuditWrite,
  ): Promise<AttributionMappingRecord>;
  deactivateAttributionMapping(
    id: string,
    audit: AuditWrite,
  ): Promise<AttributionMappingLifecycleResult>;
  reactivateAttributionMapping(
    id: string,
    audit: AuditWrite,
  ): Promise<AttributionMappingLifecycleResult>;
}
