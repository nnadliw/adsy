import type {
  ExactSignatureInput,
  RawUtmSignature,
  UtmField,
} from "@/modules/attribution/domain/signature";

export const MAPPING_UTM_FIELDS: readonly UtmField[] = [
  "utm_source",
  "utm_medium",
  "utm_content",
  "utm_campaign",
  "utm_term",
  "utm_id",
];

export function toggleMappingField(
  selectedFields: readonly UtmField[],
  field: UtmField,
  utmCampaignCaseInsensitive: boolean,
): { fields: UtmField[]; utmCampaignCaseInsensitive: boolean } {
  if (!selectedFields.includes(field)) {
    return {
      fields: [...selectedFields, field],
      utmCampaignCaseInsensitive,
    };
  }

  return {
    fields: selectedFields.filter((selected) => selected !== field),
    utmCampaignCaseInsensitive:
      field === "utm_campaign" ? false : utmCampaignCaseInsensitive,
  };
}

export function validateMappingForm(
  selectedFields: readonly UtmField[],
  values: Readonly<Record<string, string>>,
): string | null {
  if (selectedFields.length === 0) return "Pilih minimal satu field UTM.";
  if (selectedFields.some((field) => !values[field]?.trim())) {
    return "Isi nilai untuk setiap field UTM yang dipilih.";
  }
  return null;
}

export function buildMappingSignaturePayload(
  selectedFields: readonly UtmField[],
  values: Readonly<Record<string, string>>,
  utmCampaignCaseInsensitive: boolean,
): ExactSignatureInput {
  const selectedValues: Partial<Record<UtmField, string>> = {};
  for (const field of selectedFields)
    selectedValues[field] = values[field] ?? "";

  return {
    fields: [...selectedFields],
    values: selectedValues as RawUtmSignature,
    utmCampaignCaseInsensitive:
      selectedFields.includes("utm_campaign") && utmCampaignCaseInsensitive,
  };
}
