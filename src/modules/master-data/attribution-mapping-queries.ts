import { and, asc, desc, eq, ilike, or, sql } from "drizzle-orm";

import { db } from "@/db/client";
import {
  adAccounts,
  attributionMappings,
  landingPages,
  metaCampaigns,
} from "@/db/schema/master-data";
import type {
  RawUtmSignature,
  UtmField,
} from "@/modules/attribution/domain/signature";
import type { EntityStatus } from "./domain";

export const ATTRIBUTION_MAPPING_PAGE_SIZE = 20;
export const MAX_ATTRIBUTION_MAPPING_PAGE_SIZE = 50;
export const MAX_ACTIVE_CAMPAIGN_OPTIONS = 100;

export type AttributionMappingStatusFilter = "ALL" | EntityStatus;

export interface AttributionMappingAdminRow {
  readonly id: string;
  readonly landingPageId: string;
  readonly landingPageName: string;
  readonly landingPageStatus: EntityStatus;
  readonly metaCampaignId: string;
  readonly metaCampaignName: string;
  readonly metaCampaignStatus: EntityStatus;
  readonly adAccountName: string;
  readonly status: EntityStatus;
  readonly signature: {
    readonly fields: readonly UtmField[];
    readonly values: RawUtmSignature;
    readonly utmCampaignCaseInsensitive: boolean;
  };
  readonly updatedAt: Date;
}

export interface ActiveMetaCampaignOption {
  readonly id: string;
  readonly name: string;
  readonly adAccountName: string;
  readonly landingPageId: string;
}

export interface AttributionMappingPageOptions {
  readonly page: number;
  readonly pageSize?: number;
  readonly landingPageId?: string;
  readonly status?: AttributionMappingStatusFilter;
  readonly search?: string;
}

export interface AttributionMappingPageResult {
  readonly data: readonly AttributionMappingAdminRow[];
  readonly total: number;
  readonly totalPages: number;
  readonly page: number;
}

function boundedPositiveInteger(value: number, maximum: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(maximum, Math.max(1, Math.trunc(value)));
}

export class AttributionMappingQueries {
  async getPage(
    options: AttributionMappingPageOptions,
  ): Promise<AttributionMappingPageResult> {
    const page = boundedPositiveInteger(options.page, Number.MAX_SAFE_INTEGER);
    const pageSize = boundedPositiveInteger(
      options.pageSize ?? ATTRIBUTION_MAPPING_PAGE_SIZE,
      MAX_ATTRIBUTION_MAPPING_PAGE_SIZE,
    );
    const conditions = [];

    if (options.landingPageId) {
      conditions.push(
        eq(attributionMappings.landingPageId, options.landingPageId),
      );
    }
    if (options.status && options.status !== "ALL") {
      conditions.push(eq(attributionMappings.status, options.status));
    }
    const search = options.search?.trim();
    if (search) {
      const pattern = `%${search}%`;
      conditions.push(
        or(
          ilike(metaCampaigns.name, pattern),
          sql`exists (
            select 1
            from jsonb_each_text(${attributionMappings.rawSignature}) as signature_value(key, value)
            where signature_value.value ilike ${pattern}
          )`,
        ),
      );
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined;
    const [countRow] = await db
      .select({ count: sql<number>`cast(count(*) as integer)` })
      .from(attributionMappings)
      .innerJoin(
        metaCampaigns,
        eq(metaCampaigns.id, attributionMappings.metaCampaignId),
      )
      .where(where);
    const total = countRow?.count ?? 0;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));

    if (total === 0) return { data: [], total, totalPages, page };

    const records = await db
      .select({
        id: attributionMappings.id,
        landingPageId: attributionMappings.landingPageId,
        landingPageName: landingPages.name,
        landingPageStatus: landingPages.status,
        metaCampaignId: attributionMappings.metaCampaignId,
        metaCampaignName: metaCampaigns.name,
        metaCampaignStatus: metaCampaigns.status,
        adAccountName: adAccounts.name,
        status: attributionMappings.status,
        signatureFields: attributionMappings.signatureFields,
        rawSignature: attributionMappings.rawSignature,
        utmCampaignCaseInsensitive:
          attributionMappings.utmCampaignCaseInsensitive,
        updatedAt: attributionMappings.updatedAt,
      })
      .from(attributionMappings)
      .innerJoin(
        metaCampaigns,
        eq(metaCampaigns.id, attributionMappings.metaCampaignId),
      )
      .innerJoin(
        landingPages,
        eq(landingPages.id, attributionMappings.landingPageId),
      )
      .innerJoin(adAccounts, eq(adAccounts.id, metaCampaigns.adAccountId))
      .where(where)
      .orderBy(
        asc(landingPages.name),
        asc(landingPages.id),
        desc(attributionMappings.updatedAt),
        asc(attributionMappings.id),
      )
      .limit(pageSize)
      .offset((page - 1) * pageSize);

    return {
      data: records.map((record) => ({
        id: record.id,
        landingPageId: record.landingPageId,
        landingPageName: record.landingPageName,
        landingPageStatus: record.landingPageStatus,
        metaCampaignId: record.metaCampaignId,
        metaCampaignName: record.metaCampaignName,
        metaCampaignStatus: record.metaCampaignStatus,
        adAccountName: record.adAccountName,
        status: record.status,
        signature: {
          fields: record.signatureFields,
          values: record.rawSignature,
          utmCampaignCaseInsensitive: record.utmCampaignCaseInsensitive,
        },
        updatedAt: record.updatedAt,
      })),
      total,
      totalPages,
      page,
    };
  }

  async listActiveCampaignOptions(
    landingPageId: string,
  ): Promise<readonly ActiveMetaCampaignOption[]> {
    return db
      .select({
        id: metaCampaigns.id,
        name: metaCampaigns.name,
        adAccountName: adAccounts.name,
        landingPageId: metaCampaigns.landingPageId,
      })
      .from(metaCampaigns)
      .innerJoin(adAccounts, eq(adAccounts.id, metaCampaigns.adAccountId))
      .where(
        and(
          eq(metaCampaigns.landingPageId, landingPageId),
          eq(metaCampaigns.status, "ACTIVE"),
        ),
      )
      .orderBy(asc(adAccounts.name), asc(metaCampaigns.name))
      .limit(MAX_ACTIVE_CAMPAIGN_OPTIONS);
  }
}
