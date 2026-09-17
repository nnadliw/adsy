import { eq, ne, and, sql, desc, asc, getTableColumns } from "drizzle-orm";
import { randomUUID } from "node:crypto";

import { db } from "@/db/client";
import { auditLogs } from "@/db/schema/audit";
import {
  adAccounts,
  attributionMappings,
  landingPages,
  metaCampaigns,
} from "@/db/schema/master-data";
import { ApplicationError } from "@/lib/errors";
import type { ExactSignature } from "@/modules/attribution/domain/signature";
import type {
  AdAccountRecord,
  AttributionMappingRecord,
  EntityStatus,
  LandingPageRecord,
  MetaCampaignListItem,
  MetaCampaignRecord,
} from "@/modules/master-data/domain";
import type {
  AuditWrite,
  MasterDataRepository,
} from "@/modules/master-data/ports";

function writeAudit(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  entityId: string,
  audit: AuditWrite,
) {
  return tx.insert(auditLogs).values({
    id: randomUUID(),
    actorUserId: audit.actorUserId,
    action: audit.action,
    entityType: audit.entityType,
    entityId,
    metadata: audit.metadata,
  });
}

export class DrizzleMasterDataRepository implements MasterDataRepository {
  async listAdAccounts(): Promise<readonly AdAccountRecord[]> {
    return db
      .select()
      .from(adAccounts)
      .orderBy(desc(adAccounts.status), asc(adAccounts.name));
  }

  async getAdAccount(id: string): Promise<AdAccountRecord | null> {
    const [record] = await db
      .select()
      .from(adAccounts)
      .where(eq(adAccounts.id, id));
    return record ?? null;
  }

  async findAdAccountByName(
    name: string,
    excludeId?: string,
  ): Promise<AdAccountRecord | null> {
    const query = db
      .select()
      .from(adAccounts)
      .where(
        excludeId
          ? and(
              eq(sql`lower(${adAccounts.name})`, name.toLowerCase()),
              ne(adAccounts.id, excludeId),
            )
          : eq(sql`lower(${adAccounts.name})`, name.toLowerCase()),
      );
    const [record] = await query;
    return record ?? null;
  }

  async createAdAccount(
    name: string,
    audit: AuditWrite,
  ): Promise<AdAccountRecord> {
    return db.transaction(async (tx) => {
      const [record] = await tx.insert(adAccounts).values({ name }).returning();
      await writeAudit(tx, record.id, audit);
      return record;
    });
  }

  async updateAdAccount(
    id: string,
    name: string,
    audit: AuditWrite,
  ): Promise<AdAccountRecord> {
    return db.transaction(async (tx) => {
      const [record] = await tx
        .update(adAccounts)
        .set({ name })
        .where(eq(adAccounts.id, id))
        .returning();
      await writeAudit(tx, record.id, audit);
      return record;
    });
  }

  async setAdAccountStatus(
    id: string,
    status: EntityStatus,
    audit: AuditWrite,
  ): Promise<AdAccountRecord> {
    return db.transaction(async (tx) => {
      const [record] = await tx
        .update(adAccounts)
        .set({ status })
        .where(eq(adAccounts.id, id))
        .returning();
      await writeAudit(tx, record.id, audit);
      return record;
    });
  }

  async listLandingPages(): Promise<readonly LandingPageRecord[]> {
    return db
      .select()
      .from(landingPages)
      .orderBy(desc(landingPages.status), asc(landingPages.name));
  }

  async getLandingPage(id: string): Promise<LandingPageRecord | null> {
    const [record] = await db
      .select()
      .from(landingPages)
      .where(eq(landingPages.id, id));
    return record ?? null;
  }

  async findLandingPageByName(
    name: string,
    excludeId?: string,
  ): Promise<LandingPageRecord | null> {
    const query = db
      .select()
      .from(landingPages)
      .where(
        excludeId
          ? and(
              eq(sql`lower(${landingPages.name})`, name.toLowerCase()),
              ne(landingPages.id, excludeId),
            )
          : eq(sql`lower(${landingPages.name})`, name.toLowerCase()),
      );
    const [record] = await query;
    return record ?? null;
  }

  async createLandingPage(
    name: string,
    audit: AuditWrite,
  ): Promise<LandingPageRecord> {
    return db.transaction(async (tx) => {
      const [record] = await tx
        .insert(landingPages)
        .values({ name })
        .returning();
      await writeAudit(tx, record.id, audit);
      return record;
    });
  }

  async updateLandingPage(
    id: string,
    name: string,
    audit: AuditWrite,
  ): Promise<LandingPageRecord> {
    return db.transaction(async (tx) => {
      const [record] = await tx
        .update(landingPages)
        .set({ name })
        .where(eq(landingPages.id, id))
        .returning();
      await writeAudit(tx, record.id, audit);
      return record;
    });
  }

  async setLandingPageStatus(
    id: string,
    status: EntityStatus,
    audit: AuditWrite,
  ): Promise<LandingPageRecord> {
    return db.transaction(async (tx) => {
      const [record] = await tx
        .update(landingPages)
        .set({ status })
        .where(eq(landingPages.id, id))
        .returning();
      await writeAudit(tx, record.id, audit);
      return record;
    });
  }

  async listMetaCampaigns(): Promise<readonly MetaCampaignListItem[]> {
    const activeMappingCountSubquery = db
      .select({
        metaCampaignId: attributionMappings.metaCampaignId,
        count:
          sql<number>`cast(count(${attributionMappings.id}) as integer)`.as(
            "active_count",
          ),
      })
      .from(attributionMappings)
      .where(eq(attributionMappings.status, "ACTIVE"))
      .groupBy(attributionMappings.metaCampaignId)
      .as("active_mappings");

    const records = await db
      .select({
        ...getTableColumns(metaCampaigns),
        adAccountName: adAccounts.name,
        landingPageName: landingPages.name,
        activeMappingCount: sql<number>`coalesce(${activeMappingCountSubquery.count}, 0)`,
      })
      .from(metaCampaigns)
      .innerJoin(adAccounts, eq(metaCampaigns.adAccountId, adAccounts.id))
      .innerJoin(landingPages, eq(metaCampaigns.landingPageId, landingPages.id))
      .leftJoin(
        activeMappingCountSubquery,
        eq(metaCampaigns.id, activeMappingCountSubquery.metaCampaignId),
      )
      .orderBy(
        desc(metaCampaigns.status),
        asc(adAccounts.name),
        asc(metaCampaigns.name),
      );

    return records.map((r) => ({
      ...r,
      activeMappingCount: Number(r.activeMappingCount),
    }));
  }

  async getMetaCampaign(id: string): Promise<MetaCampaignRecord | null> {
    const [record] = await db
      .select()
      .from(metaCampaigns)
      .where(eq(metaCampaigns.id, id));
    return record ?? null;
  }

  async findMetaCampaignByName(
    adAccountId: string,
    name: string,
    excludeId?: string,
  ): Promise<MetaCampaignRecord | null> {
    const query = db
      .select()
      .from(metaCampaigns)
      .where(
        excludeId
          ? and(
              eq(metaCampaigns.adAccountId, adAccountId),
              eq(sql`lower(${metaCampaigns.name})`, name.toLowerCase()),
              ne(metaCampaigns.id, excludeId),
            )
          : and(
              eq(metaCampaigns.adAccountId, adAccountId),
              eq(sql`lower(${metaCampaigns.name})`, name.toLowerCase()),
            ),
      );
    const [record] = await query;
    return record ?? null;
  }

  async createMetaCampaign(
    input: { name: string; adAccountId: string; landingPageId: string },
    audit: AuditWrite,
  ): Promise<MetaCampaignRecord> {
    return db.transaction(async (tx) => {
      const [record] = await tx.insert(metaCampaigns).values(input).returning();
      await writeAudit(tx, record.id, audit);
      return record;
    });
  }

  async updateMetaCampaign(
    id: string,
    input: { name: string; adAccountId: string; landingPageId: string },
    audit: AuditWrite,
  ): Promise<MetaCampaignRecord> {
    return db.transaction(async (tx) => {
      const [record] = await tx
        .update(metaCampaigns)
        .set(input)
        .where(eq(metaCampaigns.id, id))
        .returning();
      await writeAudit(tx, record.id, audit);
      return record;
    });
  }

  async setMetaCampaignStatus(
    id: string,
    status: EntityStatus,
    audit: AuditWrite,
  ): Promise<MetaCampaignRecord> {
    return db.transaction(async (tx) => {
      const [record] = await tx
        .update(metaCampaigns)
        .set({ status })
        .where(eq(metaCampaigns.id, id))
        .returning();
      await writeAudit(tx, record.id, audit);
      return record;
    });
  }

  async listAttributionMappings(
    metaCampaignId: string,
  ): Promise<readonly AttributionMappingRecord[]> {
    const records = await db
      .select()
      .from(attributionMappings)
      .where(eq(attributionMappings.metaCampaignId, metaCampaignId))
      .orderBy(
        desc(attributionMappings.status),
        desc(attributionMappings.createdAt),
      );

    return records.map((r) => ({
      id: r.id,
      metaCampaignId: r.metaCampaignId,
      landingPageId: r.landingPageId,
      status: r.status,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      signature: {
        fields: r.signatureFields,
        values: r.rawSignature,
        hash: r.signatureHash,
        normalizationVersion: r.normalizationVersion,
        utmCampaignCaseInsensitive: r.utmCampaignCaseInsensitive,
      },
    }));
  }

  async getAttributionMapping(
    id: string,
  ): Promise<AttributionMappingRecord | null> {
    const [r] = await db
      .select()
      .from(attributionMappings)
      .where(eq(attributionMappings.id, id));
    if (!r) return null;
    return {
      id: r.id,
      metaCampaignId: r.metaCampaignId,
      landingPageId: r.landingPageId,
      status: r.status,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      signature: {
        fields: r.signatureFields,
        values: r.rawSignature,
        hash: r.signatureHash,
        normalizationVersion: r.normalizationVersion,
        utmCampaignCaseInsensitive: r.utmCampaignCaseInsensitive,
      },
    };
  }

  async findActiveMappingByHash(
    signatureHash: string,
    excludeId?: string,
  ): Promise<AttributionMappingRecord | null> {
    const query = db
      .select()
      .from(attributionMappings)
      .where(
        excludeId
          ? and(
              eq(attributionMappings.signatureHash, signatureHash),
              eq(attributionMappings.status, "ACTIVE"),
              ne(attributionMappings.id, excludeId),
            )
          : and(
              eq(attributionMappings.signatureHash, signatureHash),
              eq(attributionMappings.status, "ACTIVE"),
            ),
      );
    const [r] = await query;
    if (!r) return null;
    return {
      id: r.id,
      metaCampaignId: r.metaCampaignId,
      landingPageId: r.landingPageId,
      status: r.status,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      signature: {
        fields: r.signatureFields,
        values: r.rawSignature,
        hash: r.signatureHash,
        normalizationVersion: r.normalizationVersion,
        utmCampaignCaseInsensitive: r.utmCampaignCaseInsensitive,
      },
    };
  }

  async createAttributionMapping(
    metaCampaignId: string,
    signature: ExactSignature,
    status: EntityStatus,
    audit: AuditWrite,
  ): Promise<AttributionMappingRecord> {
    return db.transaction(async (tx) => {
      const [campaign] = await tx
        .select({ landingPageId: metaCampaigns.landingPageId })
        .from(metaCampaigns)
        .where(eq(metaCampaigns.id, metaCampaignId));

      if (!campaign) {
        throw new ApplicationError({
          code: "NOT_FOUND",
          message: "Meta Campaign tidak ditemukan.",
        });
      }

      const [r] = await tx
        .insert(attributionMappings)
        .values({
          metaCampaignId,
          landingPageId: campaign.landingPageId,
          status,
          signatureFields: signature.fields,
          rawSignature: signature.raw,
          normalizedSignature: signature.normalized,
          signatureHash: signature.hash,
          normalizationVersion: signature.normalizationVersion,
          utmCampaignCaseInsensitive: signature.utmCampaignCaseInsensitive,
          createdBy: audit.actorUserId,
          updatedBy: audit.actorUserId,
        })
        .returning();

      await writeAudit(tx, r.id, audit);

      return {
        id: r.id,
        metaCampaignId: r.metaCampaignId,
        landingPageId: r.landingPageId,
        status: r.status,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
        signature: {
          fields: r.signatureFields,
          values: r.rawSignature,
          hash: r.signatureHash,
          normalizationVersion: r.normalizationVersion,
          utmCampaignCaseInsensitive: r.utmCampaignCaseInsensitive,
        },
      };
    });
  }

  async updateAttributionMapping(
    id: string,
    signature: ExactSignature,
    audit: AuditWrite,
  ): Promise<AttributionMappingRecord> {
    return db.transaction(async (tx) => {
      const [r] = await tx
        .update(attributionMappings)
        .set({
          signatureFields: signature.fields,
          rawSignature: signature.raw,
          normalizedSignature: signature.normalized,
          signatureHash: signature.hash,
          normalizationVersion: signature.normalizationVersion,
          utmCampaignCaseInsensitive: signature.utmCampaignCaseInsensitive,
          updatedBy: audit.actorUserId,
        })
        .where(eq(attributionMappings.id, id))
        .returning();

      await writeAudit(tx, r.id, audit);

      return {
        id: r.id,
        metaCampaignId: r.metaCampaignId,
        landingPageId: r.landingPageId,
        status: r.status,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
        signature: {
          fields: r.signatureFields,
          values: r.rawSignature,
          hash: r.signatureHash,
          normalizationVersion: r.normalizationVersion,
          utmCampaignCaseInsensitive: r.utmCampaignCaseInsensitive,
        },
      };
    });
  }

  async setAttributionMappingStatus(
    id: string,
    status: EntityStatus,
    audit: AuditWrite,
  ): Promise<AttributionMappingRecord> {
    return db.transaction(async (tx) => {
      const [r] = await tx
        .update(attributionMappings)
        .set({
          status,
          updatedBy: audit.actorUserId,
        })
        .where(eq(attributionMappings.id, id))
        .returning();

      await writeAudit(tx, r.id, audit);

      return {
        id: r.id,
        metaCampaignId: r.metaCampaignId,
        landingPageId: r.landingPageId,
        status: r.status,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
        signature: {
          fields: r.signatureFields,
          values: r.rawSignature,
          hash: r.signatureHash,
          normalizationVersion: r.normalizationVersion,
          utmCampaignCaseInsensitive: r.utmCampaignCaseInsensitive,
        },
      };
    });
  }
}
