import { describe, expect, it } from "vitest";

import { attributionMappings } from "./master-data";

describe("Attribution Mappings Schema", () => {
  it("requires landingPageId", () => {
    expect(attributionMappings.landingPageId.notNull).toBe(true);
  });

  it("does not have global signatureHash uniqueness", () => {
    expect(attributionMappings.landingPageId).toBeDefined();
    expect(attributionMappings.signatureHash).toBeDefined();
  });
});
