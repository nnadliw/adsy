import { describe, expect, it } from "vitest";

import { buildExactSignature } from "./signature";

describe("buildExactSignature validation", () => {
  it("requires at least one selected field", () => {
    expect(() =>
      buildExactSignature({
        fields: [],
        values: {},
        utmCampaignCaseInsensitive: false,
      }),
    ).toThrowError(
      expect.objectContaining({ code: "EMPTY_ATTRIBUTION_SIGNATURE" }),
    );
  });

  it.each([undefined, "", "   "])(
    "rejects a selected missing or blank value (%s)",
    (value) => {
      expect(() =>
        buildExactSignature({
          fields: ["utm_source"],
          values: { utm_source: value as string | undefined },
          utmCampaignCaseInsensitive: false,
        }),
      ).toThrowError(
        expect.objectContaining({
          code: "MISSING_ATTRIBUTION_SIGNATURE_VALUE",
        }),
      );
    },
  );

  it("requires utm_campaign for campaign case-insensitive behavior", () => {
    expect(() =>
      buildExactSignature({
        fields: ["utm_source"],
        values: { utm_source: "facebook" },
        utmCampaignCaseInsensitive: true,
      }),
    ).toThrowError(
      expect.objectContaining({ code: "INVALID_CAMPAIGN_COMPARISON_MODE" }),
    );
  });
});
