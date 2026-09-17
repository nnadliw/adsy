import { ExactSignature, normalizeValue, UTM_FIELDS } from "./signature";

export interface MappingForOverlap {
  readonly landingPageId: string;
  readonly signature: ExactSignature;
}

export function mappingsOverlap(
  a: MappingForOverlap,
  b: MappingForOverlap,
): boolean {
  if (a.landingPageId !== b.landingPageId) {
    return false;
  }

  const sharedFields = UTM_FIELDS.filter(
    (field) =>
      a.signature.fields.includes(field) && b.signature.fields.includes(field),
  );

  for (const field of sharedFields) {
    const reqA = a.signature.normalized[field];
    const reqB = b.signature.normalized[field];

    if (reqA === undefined || reqB === undefined) {
      continue;
    }

    if (
      a.signature.utmCampaignCaseInsensitive ===
      b.signature.utmCampaignCaseInsensitive
    ) {
      if (reqA !== reqB) {
        return false;
      }
    } else {
      let csReq: string;
      let ciReq: string;

      if (a.signature.utmCampaignCaseInsensitive) {
        ciReq = reqA;
        csReq = reqB;
      } else {
        csReq = reqA;
        ciReq = reqB;
      }

      const csNormalizedAsCi = normalizeValue(field, csReq, true);
      if (csNormalizedAsCi !== ciReq) {
        return false;
      }
    }
  }

  return true;
}
