import { db } from "@/db/client";
import {
  websiteTransactions,
  websiteTransactionVersions,
  importBatches,
} from "@/db/schema/website";
import { landingPages, attributionMappings } from "@/db/schema/master-data";
import { eq, and, isNull, sql, inArray, desc, or } from "drizzle-orm";
import {
  UTM_FIELDS,
  normalizeValue,
  type RawUtmSignature,
  type UtmField,
  type NormalizedUtmSignature,
} from "../domain/signature";
import { evaluateAttribution, type CandidateMapping } from "../domain/matcher";
import { ApplicationError } from "@/lib/errors";

export type UnattributedReason =
  | "NO_USABLE_UTM"
  | "NO_ACTIVE_MAPPING_MATCH"
  | "MATCH_AVAILABLE"
  | "ATTRIBUTION_CONFIGURATION_ERROR";

export interface UnattributedTransaction {
  id: string;
  invoiceId: string;
  transactionDate: Date;
  revenue: bigint;
  rawPaymentStatus: string;
  landingPageId: string;
  landingPageName: string;
  rawUtmSource: string | null;
  rawUtmMedium: string | null;
  rawUtmCampaign: string | null;
  rawUtmTerm: string | null;
  rawUtmContent: string | null;
  rawUtmId: string | null;
  reason: UnattributedReason;
}

export interface GetUnattributedOptions {
  page: number;
  pageSize: number;
  landingPageId?: string;
  invoiceIdSearch?: string;
  utmStatus?: "HAS_UTM" | "NO_UTM";
}

function invalidVersionProvenance(found: number): ApplicationError {
  return new ApplicationError({
    code: "ATTRIBUTION_VERSION_PROVENANCE_INVALID",
    message: `Expected exactly 1 current transaction version, found ${found}`,
    status: 409,
  });
}

export class UnattributedQueriesService {
  async getUnattributedTransactions(options: GetUnattributedOptions): Promise<{
    data: UnattributedTransaction[];
    total: number;
    totalPages: number;
  }> {
    const { page, pageSize, landingPageId, invoiceIdSearch, utmStatus } =
      options;
    const offset = (page - 1) * pageSize;

    const baseConditions = [
      isNull(websiteTransactions.metaCampaignId),
      isNull(websiteTransactions.attributionMappingId),
    ];

    if (landingPageId) {
      baseConditions.push(eq(importBatches.landingPageId, landingPageId));
    }

    if (invoiceIdSearch) {
      baseConditions.push(
        sql`${websiteTransactions.invoiceId} ILIKE ${"%" + invoiceIdSearch + "%"}`,
      );
    }

    const hasUsableCurrentVersionUtm = sql`EXISTS (
      SELECT 1
      FROM ${websiteTransactionVersions}
      WHERE ${websiteTransactionVersions.websiteTransactionId} = ${websiteTransactions.id}
        AND ${websiteTransactionVersions.importBatchId} = ${websiteTransactions.importBatchId}
        AND (
          (${websiteTransactionVersions.rawUtmSource} IS NOT NULL AND TRIM(${websiteTransactionVersions.rawUtmSource}) <> '') OR
          (${websiteTransactionVersions.rawUtmMedium} IS NOT NULL AND TRIM(${websiteTransactionVersions.rawUtmMedium}) <> '') OR
          (${websiteTransactionVersions.rawUtmCampaign} IS NOT NULL AND TRIM(${websiteTransactionVersions.rawUtmCampaign}) <> '') OR
          (${websiteTransactionVersions.rawUtmContent} IS NOT NULL AND TRIM(${websiteTransactionVersions.rawUtmContent}) <> '') OR
          (${websiteTransactionVersions.rawUtmTerm} IS NOT NULL AND TRIM(${websiteTransactionVersions.rawUtmTerm}) <> '') OR
          (${websiteTransactionVersions.rawUtmId} IS NOT NULL AND TRIM(${websiteTransactionVersions.rawUtmId}) <> '')
        )
    )`;

    if (utmStatus === "HAS_UTM") {
      baseConditions.push(hasUsableCurrentVersionUtm);
    } else if (utmStatus === "NO_UTM") {
      baseConditions.push(sql`NOT ${hasUsableCurrentVersionUtm}`);
    }

    const [countResult] = await db
      .select({ count: sql<number>`cast(count(*) as integer)` })
      .from(websiteTransactions)
      .innerJoin(
        importBatches,
        eq(importBatches.id, websiteTransactions.importBatchId),
      )
      .innerJoin(landingPages, eq(landingPages.id, importBatches.landingPageId))
      .where(and(...baseConditions));

    const total = countResult?.count ?? 0;
    const totalPages = Math.ceil(total / pageSize) || 1;

    if (total === 0) {
      return { data: [], total: 0, totalPages: 1 };
    }

    const pageRows = await db
      .select({
        id: websiteTransactions.id,
        invoiceId: websiteTransactions.invoiceId,
        importBatchId: websiteTransactions.importBatchId,
        landingPageId: importBatches.landingPageId,
        landingPageName: landingPages.name,
      })
      .from(websiteTransactions)
      .innerJoin(
        importBatches,
        eq(importBatches.id, websiteTransactions.importBatchId),
      )
      .innerJoin(landingPages, eq(landingPages.id, importBatches.landingPageId))
      .where(and(...baseConditions))
      .orderBy(
        desc(websiteTransactions.transactionDate),
        desc(websiteTransactions.id),
      )
      .limit(pageSize)
      .offset(offset);

    if (pageRows.length === 0) {
      return { data: [], total, totalPages };
    }

    const exactVersions = await db
      .select({
        websiteTransactionId: websiteTransactionVersions.websiteTransactionId,
        importBatchId: websiteTransactionVersions.importBatchId,
        transactionDate: websiteTransactionVersions.transactionDate,
        revenue: websiteTransactionVersions.revenue,
        rawPaymentStatus: websiteTransactionVersions.rawPaymentStatus,
        rawUtmSource: websiteTransactionVersions.rawUtmSource,
        rawUtmMedium: websiteTransactionVersions.rawUtmMedium,
        rawUtmCampaign: websiteTransactionVersions.rawUtmCampaign,
        rawUtmTerm: websiteTransactionVersions.rawUtmTerm,
        rawUtmContent: websiteTransactionVersions.rawUtmContent,
        rawUtmId: websiteTransactionVersions.rawUtmId,
      })
      .from(websiteTransactionVersions)
      .where(
        or(
          ...pageRows.map((row) =>
            and(
              eq(websiteTransactionVersions.websiteTransactionId, row.id),
              eq(websiteTransactionVersions.importBatchId, row.importBatchId),
            ),
          ),
        ),
      );

    const versionsByTransactionId = new Map<
      string,
      (typeof exactVersions)[number][]
    >();
    for (const version of exactVersions) {
      const versions =
        versionsByTransactionId.get(version.websiteTransactionId) ?? [];
      versions.push(version);
      versionsByTransactionId.set(version.websiteTransactionId, versions);
    }

    const rows = pageRows.map((row) => {
      const versions = versionsByTransactionId.get(row.id) ?? [];
      if (versions.length !== 1) {
        throw invalidVersionProvenance(versions.length);
      }

      const version = versions[0];
      return {
        id: row.id,
        invoiceId: row.invoiceId,
        landingPageId: row.landingPageId,
        landingPageName: row.landingPageName,
        transactionDate: version.transactionDate,
        revenue: version.revenue,
        rawPaymentStatus: version.rawPaymentStatus,
        rawUtmSource: version.rawUtmSource,
        rawUtmMedium: version.rawUtmMedium,
        rawUtmCampaign: version.rawUtmCampaign,
        rawUtmTerm: version.rawUtmTerm,
        rawUtmContent: version.rawUtmContent,
        rawUtmId: version.rawUtmId,
      };
    });

    const uniqueLandingPageIds = Array.from(
      new Set(rows.map((r) => r.landingPageId)),
    );

    let activeMappingsDb: (typeof attributionMappings.$inferSelect)[] = [];
    if (uniqueLandingPageIds.length > 0) {
      activeMappingsDb = await db.query.attributionMappings.findMany({
        where: and(
          eq(attributionMappings.status, "ACTIVE"),
          inArray(attributionMappings.landingPageId, uniqueLandingPageIds),
        ),
      });
    }

    const activeMappings: CandidateMapping[] = activeMappingsDb.map((m) => ({
      mappingId: m.id,
      metaCampaignId: m.metaCampaignId,
      landingPageId: m.landingPageId,
      signature: {
        fields: m.signatureFields as unknown as readonly UtmField[],
        raw: m.rawSignature as unknown as RawUtmSignature,
        normalized: m.normalizedSignature as unknown as NormalizedUtmSignature,
        hash: m.signatureHash,
        normalizationVersion: m.normalizationVersion ?? 0,
        utmCampaignCaseInsensitive: m.utmCampaignCaseInsensitive ?? false,
      },
    }));

    const mappingsByLp = new Map<string, CandidateMapping[]>();
    for (const mapping of activeMappings) {
      const lp = mapping.landingPageId;
      if (!mappingsByLp.has(lp)) {
        mappingsByLp.set(lp, []);
      }
      mappingsByLp.get(lp)!.push(mapping);
    }

    const resultData: UnattributedTransaction[] = rows.map((row) => {
      const rawUtm: RawUtmSignature = {
        utm_source: row.rawUtmSource ?? undefined,
        utm_medium: row.rawUtmMedium ?? undefined,
        utm_campaign: row.rawUtmCampaign ?? undefined,
        utm_content: row.rawUtmContent ?? undefined,
        utm_term: row.rawUtmTerm ?? undefined,
        utm_id: row.rawUtmId ?? undefined,
      };

      const hasUsableUtm = UTM_FIELDS.some(
        (field) => normalizeValue(field, rawUtm[field], false) !== null,
      );

      let reason: UnattributedReason = "NO_USABLE_UTM";

      if (hasUsableUtm) {
        const lpMappings = mappingsByLp.get(row.landingPageId) ?? [];
        try {
          const txInput = {
            landingPageId: row.landingPageId,
            rawUtmSource: row.rawUtmSource,
            rawUtmMedium: row.rawUtmMedium,
            rawUtmCampaign: row.rawUtmCampaign,
            rawUtmTerm: row.rawUtmTerm,
            rawUtmContent: row.rawUtmContent,
            rawUtmId: row.rawUtmId,
          };
          const evalResult = evaluateAttribution(txInput, lpMappings);
          if (evalResult.status === "UNATTRIBUTED") {
            reason = "NO_ACTIVE_MAPPING_MATCH";
          } else {
            reason = "MATCH_AVAILABLE";
          }
        } catch (error) {
          if (
            error instanceof ApplicationError &&
            error.code === "AMBIGUOUS_ATTRIBUTION_CONFIGURATION"
          ) {
            reason = "ATTRIBUTION_CONFIGURATION_ERROR";
          } else {
            reason = "NO_ACTIVE_MAPPING_MATCH";
          }
        }
      }

      return {
        ...row,
        reason,
      };
    });

    return {
      data: resultData,
      total,
      totalPages,
    };
  }
}
