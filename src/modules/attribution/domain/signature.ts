import { createHash } from "node:crypto";

import { ApplicationError } from "@/lib/errors";

export const UTM_FIELDS = [
  "utm_source",
  "utm_medium",
  "utm_content",
  "utm_campaign",
  "utm_term",
  "utm_id",
] as const;

export type UtmField = (typeof UTM_FIELDS)[number];
export type RawUtmSignature = Readonly<Partial<Record<UtmField, string>>>;
export type NormalizedUtmSignature = Readonly<
  Partial<Record<UtmField, string>>
>;

export const ATTRIBUTION_NORMALIZATION_VERSION = 1;

export interface ExactSignatureInput {
  readonly fields: readonly UtmField[];
  readonly values: RawUtmSignature;
  readonly utmCampaignCaseInsensitive: boolean;
}

export interface ExactSignature {
  readonly fields: readonly UtmField[];
  readonly raw: RawUtmSignature;
  readonly normalized: NormalizedUtmSignature;
  readonly hash: string;
  readonly normalizationVersion: number;
  readonly utmCampaignCaseInsensitive: boolean;
}

export function normalizeValue(
  field: UtmField,
  rawValue: string | undefined,
  utmCampaignCaseInsensitive: boolean,
): string | null {
  if (rawValue === undefined) {
    return null;
  }

  const trimmed = rawValue.trim();
  if (trimmed.length === 0) {
    return null;
  }

  if (field === "utm_campaign" && utmCampaignCaseInsensitive) {
    return trimmed.toLocaleLowerCase("en-US");
  }

  return trimmed;
}

export function buildExactSignature(
  input: ExactSignatureInput,
): ExactSignature {
  const uniqueFields = UTM_FIELDS.filter((field) =>
    input.fields.includes(field),
  );

  if (uniqueFields.length === 0) {
    throw new ApplicationError({
      code: "EMPTY_ATTRIBUTION_SIGNATURE",
      message: "Pilih minimal satu field UTM untuk attribution mapping.",
    });
  }

  if (
    input.utmCampaignCaseInsensitive &&
    !uniqueFields.includes("utm_campaign")
  ) {
    throw new ApplicationError({
      code: "INVALID_CAMPAIGN_COMPARISON_MODE",
      message:
        "Case-insensitive hanya dapat digunakan ketika utm_campaign dipilih.",
    });
  }

  const raw: Partial<Record<UtmField, string>> = {};
  const normalized: Partial<Record<UtmField, string>> = {};

  for (const field of uniqueFields) {
    const rawValue = input.values[field];
    const normalizedValue = normalizeValue(
      field,
      rawValue,
      input.utmCampaignCaseInsensitive,
    );

    if (normalizedValue === null) {
      throw new ApplicationError({
        code: "MISSING_ATTRIBUTION_SIGNATURE_VALUE",
        message: `Nilai ${field} wajib diisi karena field tersebut dipilih.`,
        details: { field },
      });
    }

    raw[field] = rawValue ?? "";
    normalized[field] = normalizedValue;
  }

  const canonical = JSON.stringify({
    version: ATTRIBUTION_NORMALIZATION_VERSION,
    fields: uniqueFields,
    values: normalized,
    utmCampaignCaseInsensitive: input.utmCampaignCaseInsensitive,
  });

  return {
    fields: uniqueFields,
    raw,
    normalized,
    hash: createHash("sha256").update(canonical).digest("hex"),
    normalizationVersion: ATTRIBUTION_NORMALIZATION_VERSION,
    utmCampaignCaseInsensitive: input.utmCampaignCaseInsensitive,
  };
}

export function exactSignatureMatches(
  mapping: ExactSignature,
  candidateValues: RawUtmSignature,
): boolean {
  try {
    const candidate = buildExactSignature({
      fields: mapping.fields,
      values: candidateValues,
      utmCampaignCaseInsensitive: mapping.utmCampaignCaseInsensitive,
    });

    return candidate.hash === mapping.hash;
  } catch {
    return false;
  }
}
