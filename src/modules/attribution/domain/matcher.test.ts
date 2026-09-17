import { describe, it, expect } from "vitest";
import {
  evaluateAttribution,
  CandidateMapping,
  AttributionTransactionInput,
} from "./matcher";
import { buildExactSignature } from "./signature";

describe("evaluateAttribution (Pure Matching)", () => {
  const lp1 = "lp-1";
  const lp2 = "lp-2";

  const mapping1: CandidateMapping = {
    mappingId: "m1",
    metaCampaignId: "c1",
    landingPageId: lp1,
    signature: buildExactSignature({
      fields: ["utm_source", "utm_campaign"],
      values: { utm_source: "facebook", utm_campaign: "Sudan" },
      utmCampaignCaseInsensitive: false,
    }),
  };

  const mapping2: CandidateMapping = {
    mappingId: "m2",
    metaCampaignId: "c2",
    landingPageId: lp1,
    signature: buildExactSignature({
      fields: ["utm_source", "utm_campaign"],
      values: { utm_source: "facebook", utm_campaign: "Egypt" },
      utmCampaignCaseInsensitive: true,
    }),
  };

  const activeMappings = [mapping1, mapping2];

  it("returns UNATTRIBUTED for all-null/blank transaction", () => {
    const tx: AttributionTransactionInput = {
      landingPageId: lp1,
      rawUtmSource: null,
      rawUtmMedium: "",
      rawUtmContent: "   ",
      rawUtmCampaign: null,
      rawUtmTerm: null,
      rawUtmId: null,
    };
    expect(evaluateAttribution(tx, activeMappings)).toEqual({
      status: "UNATTRIBUTED",
    });
  });

  it("returns UNATTRIBUTED when zero mappings active", () => {
    const tx: AttributionTransactionInput = {
      landingPageId: lp1,
      rawUtmSource: "facebook",
      rawUtmMedium: null,
      rawUtmContent: null,
      rawUtmCampaign: "Sudan",
      rawUtmTerm: null,
      rawUtmId: null,
    };
    expect(evaluateAttribution(tx, [])).toEqual({ status: "UNATTRIBUTED" });
  });

  it("exact selected fields match", () => {
    const tx: AttributionTransactionInput = {
      landingPageId: lp1,
      rawUtmSource: "facebook",
      rawUtmMedium: null,
      rawUtmContent: null,
      rawUtmCampaign: "Sudan",
      rawUtmTerm: null,
      rawUtmId: null,
    };
    expect(evaluateAttribution(tx, activeMappings)).toEqual({
      status: "ATTRIBUTED",
      mappingId: "m1",
      metaCampaignId: "c1",
    });
  });

  it("non-selected fields are ignored", () => {
    const tx: AttributionTransactionInput = {
      landingPageId: lp1,
      rawUtmSource: "facebook",
      rawUtmMedium: "cpc",
      rawUtmContent: "ad1",
      rawUtmCampaign: "Sudan",
      rawUtmTerm: "shoes",
      rawUtmId: "123",
    };
    expect(evaluateAttribution(tx, activeMappings)).toEqual({
      status: "ATTRIBUTED",
      mappingId: "m1",
      metaCampaignId: "c1",
    });
  });

  it("selected field mismatch returns UNATTRIBUTED", () => {
    const tx: AttributionTransactionInput = {
      landingPageId: lp1,
      rawUtmSource: "google",
      rawUtmMedium: null,
      rawUtmContent: null,
      rawUtmCampaign: "Sudan",
      rawUtmTerm: null,
      rawUtmId: null,
    };
    expect(evaluateAttribution(tx, activeMappings)).toEqual({
      status: "UNATTRIBUTED",
    });
  });

  it("different Landing Page returns UNATTRIBUTED", () => {
    const tx: AttributionTransactionInput = {
      landingPageId: lp2,
      rawUtmSource: "facebook",
      rawUtmMedium: null,
      rawUtmContent: null,
      rawUtmCampaign: "Sudan",
      rawUtmTerm: null,
      rawUtmId: null,
    };
    expect(evaluateAttribution(tx, activeMappings)).toEqual({
      status: "UNATTRIBUTED",
    });
  });

  it("null/blank selected transaction value returns UNATTRIBUTED", () => {
    const tx1: AttributionTransactionInput = {
      landingPageId: lp1,
      rawUtmSource: "facebook",
      rawUtmMedium: null,
      rawUtmContent: null,
      rawUtmCampaign: null,
      rawUtmTerm: null,
      rawUtmId: null,
    };
    expect(evaluateAttribution(tx1, activeMappings)).toEqual({
      status: "UNATTRIBUTED",
    });

    const tx2: AttributionTransactionInput = {
      ...tx1,
      rawUtmCampaign: "   ",
    };
    expect(evaluateAttribution(tx2, activeMappings)).toEqual({
      status: "UNATTRIBUTED",
    });
  });

  it("whitespace normalization matches", () => {
    const tx: AttributionTransactionInput = {
      landingPageId: lp1,
      rawUtmSource: " facebook  ",
      rawUtmMedium: null,
      rawUtmContent: null,
      rawUtmCampaign: "  Sudan ",
      rawUtmTerm: null,
      rawUtmId: null,
    };
    expect(evaluateAttribution(tx, activeMappings)).toEqual({
      status: "ATTRIBUTED",
      mappingId: "m1",
      metaCampaignId: "c1",
    });
  });

  it("case-sensitive campaign mismatch", () => {
    const tx: AttributionTransactionInput = {
      landingPageId: lp1,
      rawUtmSource: "facebook",
      rawUtmMedium: null,
      rawUtmContent: null,
      rawUtmCampaign: "SUDAN",
      rawUtmTerm: null,
      rawUtmId: null,
    };
    expect(evaluateAttribution(tx, activeMappings)).toEqual({
      status: "UNATTRIBUTED",
    });
  });

  it("case-insensitive campaign match", () => {
    const tx: AttributionTransactionInput = {
      landingPageId: lp1,
      rawUtmSource: "facebook",
      rawUtmMedium: null,
      rawUtmContent: null,
      rawUtmCampaign: "EGYPT",
      rawUtmTerm: null,
      rawUtmId: null,
    };
    expect(evaluateAttribution(tx, activeMappings)).toEqual({
      status: "ATTRIBUTED",
      mappingId: "m2",
      metaCampaignId: "c2",
    });
  });

  it("throws AMBIGUOUS_ATTRIBUTION_CONFIGURATION if multiple matches", () => {
    // Add an overlapping mapping just for this test
    const mapping3: CandidateMapping = {
      mappingId: "m3",
      metaCampaignId: "c3",
      landingPageId: lp1,
      signature: buildExactSignature({
        fields: ["utm_source"],
        values: { utm_source: "facebook" },
        utmCampaignCaseInsensitive: false,
      }),
    };

    const tx: AttributionTransactionInput = {
      landingPageId: lp1,
      rawUtmSource: "facebook",
      rawUtmMedium: null,
      rawUtmContent: null,
      rawUtmCampaign: "Sudan",
      rawUtmTerm: null,
      rawUtmId: null,
    };

    expect(() =>
      evaluateAttribution(tx, [...activeMappings, mapping3]),
    ).toThrow("Konfigurasi atribusi tumpang tindih untuk transaksi ini.");
  });
});
