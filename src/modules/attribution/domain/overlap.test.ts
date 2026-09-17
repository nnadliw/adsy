import { describe, it, expect } from "vitest";
import { mappingsOverlap, MappingForOverlap } from "./overlap";
import { buildExactSignature } from "./signature";

describe("mappingsOverlap", () => {
  const lp1 = "lp-1";
  const lp2 = "lp-2";

  function createMapping(
    landingPageId: string,
    fields: string[],
    values: Record<string, string>,
    ci = false,
  ): MappingForOverlap {
    return {
      landingPageId,
      signature: buildExactSignature({
        fields: fields as unknown as readonly import("./signature").UtmField[],
        values,
        utmCampaignCaseInsensitive: ci,
      }),
    };
  }

  it("returns false for different Landing Pages", () => {
    const a = createMapping(lp1, ["utm_source"], { utm_source: "facebook" });
    const b = createMapping(lp2, ["utm_source"], { utm_source: "facebook" });
    expect(mappingsOverlap(a, b)).toBe(false);
  });

  it("source=facebook vs source=google -> no overlap", () => {
    const a = createMapping(lp1, ["utm_source"], { utm_source: "facebook" });
    const b = createMapping(lp1, ["utm_source"], { utm_source: "google" });
    expect(mappingsOverlap(a, b)).toBe(false);
  });

  it("source=facebook vs campaign=sudan -> overlap", () => {
    const a = createMapping(lp1, ["utm_source"], { utm_source: "facebook" });
    const b = createMapping(lp1, ["utm_campaign"], { utm_campaign: "sudan" });
    expect(mappingsOverlap(a, b)).toBe(true);
  });

  it("campaign=sudan vs source=facebook + campaign=sudan -> overlap", () => {
    const a = createMapping(lp1, ["utm_campaign"], { utm_campaign: "sudan" });
    const b = createMapping(lp1, ["utm_source", "utm_campaign"], {
      utm_source: "facebook",
      utm_campaign: "sudan",
    });
    expect(mappingsOverlap(a, b)).toBe(true);
  });

  it("source=facebook + campaign=sudan vs source=facebook + campaign=gaza -> no overlap", () => {
    const a = createMapping(lp1, ["utm_source", "utm_campaign"], {
      utm_source: "facebook",
      utm_campaign: "sudan",
    });
    const b = createMapping(lp1, ["utm_source", "utm_campaign"], {
      utm_source: "facebook",
      utm_campaign: "gaza",
    });
    expect(mappingsOverlap(a, b)).toBe(false);
  });

  it("same mapping signature across different Landing Pages -> no overlap", () => {
    const a = createMapping(lp1, ["utm_source", "utm_campaign"], {
      utm_source: "facebook",
      utm_campaign: "sudan",
    });
    const b = createMapping(lp2, ["utm_source", "utm_campaign"], {
      utm_source: "facebook",
      utm_campaign: "sudan",
    });
    expect(mappingsOverlap(a, b)).toBe(false);
  });

  it("CI Sudan vs CS SUDAN -> overlap", () => {
    const a = createMapping(
      lp1,
      ["utm_campaign"],
      { utm_campaign: "Sudan" },
      true,
    );
    const b = createMapping(
      lp1,
      ["utm_campaign"],
      { utm_campaign: "SUDAN" },
      false,
    );
    expect(mappingsOverlap(a, b)).toBe(true);
  });

  it("CI Sudan vs CS sudan -> overlap", () => {
    const a = createMapping(
      lp1,
      ["utm_campaign"],
      { utm_campaign: "Sudan" },
      true,
    );
    const b = createMapping(
      lp1,
      ["utm_campaign"],
      { utm_campaign: "sudan" },
      false,
    );
    expect(mappingsOverlap(a, b)).toBe(true);
  });

  it("CI Sudan vs CS Sudan -> overlap", () => {
    const a = createMapping(
      lp1,
      ["utm_campaign"],
      { utm_campaign: "Sudan" },
      true,
    );
    const b = createMapping(
      lp1,
      ["utm_campaign"],
      { utm_campaign: "Sudan" },
      false,
    );
    expect(mappingsOverlap(a, b)).toBe(true);
  });

  it("CI Sudan vs CI SUDAN -> overlap", () => {
    const a = createMapping(
      lp1,
      ["utm_campaign"],
      { utm_campaign: "Sudan" },
      true,
    );
    const b = createMapping(
      lp1,
      ["utm_campaign"],
      { utm_campaign: "SUDAN" },
      true,
    );
    expect(mappingsOverlap(a, b)).toBe(true);
  });

  it("CS Sudan vs CS SUDAN -> no overlap", () => {
    const a = createMapping(
      lp1,
      ["utm_campaign"],
      { utm_campaign: "Sudan" },
      false,
    );
    const b = createMapping(
      lp1,
      ["utm_campaign"],
      { utm_campaign: "SUDAN" },
      false,
    );
    expect(mappingsOverlap(a, b)).toBe(false);
  });

  it("CI sudan vs CS Egypt -> no overlap", () => {
    const a = createMapping(
      lp1,
      ["utm_campaign"],
      { utm_campaign: "sudan" },
      true,
    );
    const b = createMapping(
      lp1,
      ["utm_campaign"],
      { utm_campaign: "Egypt" },
      false,
    );
    expect(mappingsOverlap(a, b)).toBe(false);
  });

  it("no shared fields -> overlap", () => {
    const a = createMapping(lp1, ["utm_source"], { utm_source: "facebook" });
    const b = createMapping(lp1, ["utm_medium"], { utm_medium: "cpc" });
    expect(mappingsOverlap(a, b)).toBe(true);
  });
});
