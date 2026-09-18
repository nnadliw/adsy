import { describe, expect, it } from "vitest";

import {
  buildMappingSignaturePayload,
  toggleMappingField,
  validateMappingForm,
} from "./form-model";

describe("standalone mapping form model", () => {
  it("resets campaign case-insensitive mode when utm_campaign is deselected", () => {
    expect(
      toggleMappingField(["utm_source", "utm_campaign"], "utm_campaign", true),
    ).toEqual({
      fields: ["utm_source"],
      utmCampaignCaseInsensitive: false,
    });
  });

  it("includes exact values for selected fields only", () => {
    expect(
      buildMappingSignaturePayload(
        ["utm_source", "utm_campaign"],
        {
          utm_source: "facebook",
          utm_campaign: "sale",
          utm_content: "must-not-leak",
        },
        true,
      ),
    ).toEqual({
      fields: ["utm_source", "utm_campaign"],
      values: { utm_source: "facebook", utm_campaign: "sale" },
      utmCampaignCaseInsensitive: true,
    });
  });

  it("fails closed to case-sensitive when campaign is not selected", () => {
    expect(
      buildMappingSignaturePayload(
        ["utm_source"],
        { utm_source: "facebook", utm_campaign: "sale" },
        true,
      ).utmCampaignCaseInsensitive,
    ).toBe(false);
  });

  it("returns clear validation for empty fields and missing exact values", () => {
    expect(validateMappingForm([], {})).toBe("Pilih minimal satu field UTM.");
    expect(validateMappingForm(["utm_source"], { utm_source: " " })).toBe(
      "Isi nilai untuk setiap field UTM yang dipilih.",
    );
    expect(
      validateMappingForm(["utm_source"], { utm_source: "facebook" }),
    ).toBeNull();
  });
});
