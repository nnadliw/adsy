import { ApplicationError } from "@/lib/errors";
import { ExactSignature, exactSignatureMatches, UtmField } from "./signature";

export interface AttributionTransactionInput {
  readonly landingPageId: string;
  readonly rawUtmSource: string | null;
  readonly rawUtmMedium: string | null;
  readonly rawUtmContent: string | null;
  readonly rawUtmCampaign: string | null;
  readonly rawUtmTerm: string | null;
  readonly rawUtmId: string | null;
}

export interface CandidateMapping {
  readonly mappingId: string;
  readonly metaCampaignId: string;
  readonly landingPageId: string;
  readonly signature: ExactSignature;
}

export type AttributionResult =
  | { status: "ATTRIBUTED"; mappingId: string; metaCampaignId: string }
  | { status: "UNATTRIBUTED" };

export function evaluateAttribution(
  transaction: AttributionTransactionInput,
  activeMappings: readonly CandidateMapping[],
): AttributionResult {
  const hasAnyUtm =
    transaction.rawUtmSource ||
    transaction.rawUtmMedium ||
    transaction.rawUtmContent ||
    transaction.rawUtmCampaign ||
    transaction.rawUtmTerm ||
    transaction.rawUtmId;

  if (!hasAnyUtm) {
    return { status: "UNATTRIBUTED" };
  }

  const candidateValues: Partial<Record<UtmField, string>> = {};
  if (transaction.rawUtmSource)
    candidateValues["utm_source"] = transaction.rawUtmSource;
  if (transaction.rawUtmMedium)
    candidateValues["utm_medium"] = transaction.rawUtmMedium;
  if (transaction.rawUtmContent)
    candidateValues["utm_content"] = transaction.rawUtmContent;
  if (transaction.rawUtmCampaign)
    candidateValues["utm_campaign"] = transaction.rawUtmCampaign;
  if (transaction.rawUtmTerm)
    candidateValues["utm_term"] = transaction.rawUtmTerm;
  if (transaction.rawUtmId) candidateValues["utm_id"] = transaction.rawUtmId;

  const matches: CandidateMapping[] = [];

  for (const mapping of activeMappings) {
    if (mapping.landingPageId !== transaction.landingPageId) {
      continue;
    }

    if (exactSignatureMatches(mapping.signature, candidateValues)) {
      matches.push(mapping);
    }
  }

  if (matches.length === 0) {
    return { status: "UNATTRIBUTED" };
  }

  if (matches.length > 1) {
    throw new ApplicationError({
      code: "AMBIGUOUS_ATTRIBUTION_CONFIGURATION",
      message: "Konfigurasi atribusi tumpang tindih untuk transaksi ini.",
    });
  }

  return {
    status: "ATTRIBUTED",
    mappingId: matches[0].mappingId,
    metaCampaignId: matches[0].metaCampaignId,
  };
}
