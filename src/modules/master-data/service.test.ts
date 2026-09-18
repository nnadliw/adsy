import { describe, it, expect, beforeEach } from "vitest";
import { MasterDataService } from "./service";
import type { MasterDataRepository, AuditWrite } from "./ports";
import type {
  AdAccountRecord,
  AttributionMappingRecord,
  EntityStatus,
  LandingPageRecord,
  MetaCampaignRecord,
  Actor,
} from "./domain";
import {
  exactSignatureMatches,
  buildExactSignature,
  type ExactSignatureInput,
} from "../attribution/domain/signature";
import { mappingsOverlap } from "../attribution/domain/overlap";
import { ApplicationError } from "@/lib/errors";

// Mock repository for testing business logic
class MockRepository implements MasterDataRepository {
  adAccounts: AdAccountRecord[] = [];
  landingPages: LandingPageRecord[] = [];
  metaCampaigns: MetaCampaignRecord[] = [];
  mappings: AttributionMappingRecord[] = [];

  async listAdAccounts() {
    return this.adAccounts;
  }
  async getAdAccount(id: string) {
    return this.adAccounts.find((a) => a.id === id) || null;
  }
  async findAdAccountByName(name: string, excludeId?: string) {
    return (
      this.adAccounts.find(
        (a) =>
          a.name.toLowerCase() === name.toLowerCase() && a.id !== excludeId,
      ) || null
    );
  }
  async createAdAccount(name: string) {
    const acc = {
      id: crypto.randomUUID(),
      name,
      status: "ACTIVE" as EntityStatus,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.adAccounts.push(acc);
    return acc;
  }
  async updateAdAccount(id: string, name: string) {
    const idx = this.adAccounts.findIndex((a) => a.id === id);
    this.adAccounts[idx] = { ...this.adAccounts[idx], name };
    return this.adAccounts[idx];
  }
  async setAdAccountStatus(id: string, status: EntityStatus) {
    const idx = this.adAccounts.findIndex((a) => a.id === id);
    this.adAccounts[idx] = { ...this.adAccounts[idx], status };
    return this.adAccounts[idx];
  }

  async listLandingPages() {
    return this.landingPages;
  }
  async getLandingPage(id: string) {
    return this.landingPages.find((a) => a.id === id) || null;
  }
  async findLandingPageByName(name: string, excludeId?: string) {
    return (
      this.landingPages.find(
        (a) =>
          a.name.toLowerCase() === name.toLowerCase() && a.id !== excludeId,
      ) || null
    );
  }
  async createLandingPage(name: string) {
    const p = {
      id: crypto.randomUUID(),
      name,
      status: "ACTIVE" as EntityStatus,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.landingPages.push(p);
    return p;
  }
  async updateLandingPage(id: string, name: string) {
    const idx = this.landingPages.findIndex((a) => a.id === id);
    this.landingPages[idx] = { ...this.landingPages[idx], name };
    return this.landingPages[idx];
  }
  async setLandingPageStatus(id: string, status: EntityStatus) {
    const idx = this.landingPages.findIndex((a) => a.id === id);
    this.landingPages[idx] = { ...this.landingPages[idx], status };
    return this.landingPages[idx];
  }

  async listMetaCampaigns() {
    return [];
  } // unused in tests
  async getMetaCampaign(id: string) {
    return this.metaCampaigns.find((a) => a.id === id) || null;
  }
  async findMetaCampaignByName(
    adAccountId: string,
    name: string,
    excludeId?: string,
  ) {
    return (
      this.metaCampaigns.find(
        (a) =>
          a.adAccountId === adAccountId &&
          a.name.toLowerCase() === name.toLowerCase() &&
          a.id !== excludeId,
      ) || null
    );
  }
  async createMetaCampaign(input: {
    name: string;
    adAccountId: string;
    landingPageId: string;
  }) {
    const c = {
      id: crypto.randomUUID(),
      ...input,
      status: "ACTIVE" as EntityStatus,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.metaCampaigns.push(c);
    return c;
  }
  async updateMetaCampaign(
    id: string,
    input: { name: string; adAccountId: string; landingPageId: string },
  ) {
    const idx = this.metaCampaigns.findIndex((a) => a.id === id);
    this.metaCampaigns[idx] = { ...this.metaCampaigns[idx], ...input };
    return this.metaCampaigns[idx];
  }
  async hasAttributionMappingsForMetaCampaign(id: string) {
    return this.mappings.some((mapping) => mapping.metaCampaignId === id);
  }
  async setMetaCampaignStatus(id: string, status: EntityStatus) {
    const idx = this.metaCampaigns.findIndex((a) => a.id === id);
    this.metaCampaigns[idx] = { ...this.metaCampaigns[idx], status };
    return this.metaCampaigns[idx];
  }

  async listAttributionMappings(mcId: string) {
    return this.mappings.filter((m) => m.metaCampaignId === mcId);
  }
  async getAttributionMapping(id: string) {
    return this.mappings.find((m) => m.id === id) || null;
  }
  async findActiveMappingByHash(hash: string, excludeId?: string) {
    return (
      this.mappings.find(
        (m) =>
          m.signature.hash === hash &&
          m.status === "ACTIVE" &&
          m.id !== excludeId,
      ) || null
    );
  }
  async createAttributionMapping(
    metaCampaignId: string,
    signature: import("../attribution/domain/signature").ExactSignature,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    audit?: AuditWrite,
  ) {
    const mc = this.metaCampaigns.find((c) => c.id === metaCampaignId);
    if (!mc) throw new Error("not found");

    for (const m of this.mappings) {
      if (
        m.status === "ACTIVE" &&
        m.landingPageId === mc.landingPageId &&
        mappingsOverlap(
          { landingPageId: mc.landingPageId, signature },
          {
            landingPageId: m.landingPageId,
            signature:
              m.signature as unknown as import("../attribution/domain/signature").ExactSignature,
          },
        )
      ) {
        throw new ApplicationError({
          code: "ATTRIBUTION_MAPPING_OVERLAP",
          message:
            "Mapping ini tumpang tindih dengan mapping aktif lain pada Halaman Landing yang sama.",
          status: 409,
        });
      }
    }

    const m = {
      id: crypto.randomUUID(),
      metaCampaignId,
      landingPageId: mc.landingPageId,
      signature,
      status: "ACTIVE" as EntityStatus,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.mappings.push(m as unknown as AttributionMappingRecord);
    return m as unknown as AttributionMappingRecord;
  }
  async updateAttributionMapping(
    id: string,
    signature: import("../attribution/domain/signature").ExactSignature,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    audit?: AuditWrite,
  ) {
    const idx = this.mappings.findIndex((a) => a.id === id);
    const current = this.mappings[idx];
    if (current.status === "ACTIVE") {
      for (const mapping of this.mappings) {
        if (
          mapping.id !== id &&
          mapping.status === "ACTIVE" &&
          mapping.landingPageId === current.landingPageId &&
          mappingsOverlap(
            { landingPageId: current.landingPageId, signature },
            {
              landingPageId: mapping.landingPageId,
              signature:
                mapping.signature as unknown as import("../attribution/domain/signature").ExactSignature,
            },
          )
        ) {
          throw new ApplicationError({
            code: "ATTRIBUTION_MAPPING_OVERLAP",
            message:
              "Mapping ini tumpang tindih dengan mapping aktif lain pada Halaman Landing yang sama.",
            status: 409,
          });
        }
      }
    }
    this.mappings[idx] = {
      ...this.mappings[idx],
      signature:
        signature as unknown as import("../attribution/domain/signature").ExactSignatureInput & {
          readonly hash: string;
          readonly normalizationVersion: number;
        },
    };
    return this.mappings[idx];
  }
  async deactivateAttributionMapping(id: string) {
    const idx = this.mappings.findIndex((a) => a.id === id);
    if (this.mappings[idx].status === "INACTIVE") {
      return {
        mapping: this.mappings[idx],
        outcome: "ALREADY_INACTIVE" as const,
      };
    }
    this.mappings[idx] = { ...this.mappings[idx], status: "INACTIVE" };
    return { mapping: this.mappings[idx], outcome: "CHANGED" as const };
  }
  async reactivateAttributionMapping(id: string) {
    const idx = this.mappings.findIndex((a) => a.id === id);
    if (this.mappings[idx].status === "ACTIVE") {
      return {
        mapping: this.mappings[idx],
        outcome: "ALREADY_ACTIVE" as const,
      };
    }
    const current = this.mappings[idx];
    for (const mapping of this.mappings) {
      if (
        mapping.id !== id &&
        mapping.status === "ACTIVE" &&
        mapping.landingPageId === current.landingPageId &&
        mappingsOverlap(
          {
            landingPageId: current.landingPageId,
            signature:
              current.signature as unknown as import("../attribution/domain/signature").ExactSignature,
          },
          {
            landingPageId: mapping.landingPageId,
            signature:
              mapping.signature as unknown as import("../attribution/domain/signature").ExactSignature,
          },
        )
      ) {
        throw new ApplicationError({
          code: "ATTRIBUTION_MAPPING_OVERLAP",
          message:
            "Mapping ini tumpang tindih dengan mapping aktif lain pada Halaman Landing yang sama.",
          status: 409,
        });
      }
    }
    this.mappings[idx] = { ...this.mappings[idx], status: "ACTIVE" };
    return { mapping: this.mappings[idx], outcome: "CHANGED" as const };
  }
}

describe("Master Data Service", () => {
  let repo: MockRepository;
  let service: MasterDataService;

  const admin: Actor = { userId: "1", role: "ADMIN" };
  const operator: Actor = { userId: "2", role: "OPERATOR" };

  beforeEach(() => {
    repo = new MockRepository();
    service = new MasterDataService(repo);
  });

  describe("Authorization", () => {
    it("ADMIN can mutate master data", async () => {
      const acc = await service.createAdAccount(admin, "Test Account");
      expect(acc).toBeDefined();
    });

    it("OPERATOR cannot mutate master data", async () => {
      await expect(
        service.createAdAccount(operator, "Test Account"),
      ).rejects.toThrow(/Role OPERATOR is not authorized/);

      const acc = await service.createAdAccount(admin, "Test Account 2");
      await expect(
        service.updateAdAccount(operator, acc.id, "Changed"),
      ).rejects.toThrow();
    });

    it("keeps all mapping mutations ADMIN-only in the service", async () => {
      const signature = {
        fields: ["utm_source"] as const,
        values: { utm_source: "facebook" },
        utmCampaignCaseInsensitive: false,
      };

      await expect(
        service.createAttributionMapping(operator, {
          metaCampaignId: "campaign-1",
          signature,
        }),
      ).rejects.toThrow(/manage:attribution-mappings/);
      await expect(
        service.updateAttributionMapping(operator, "mapping-1", signature),
      ).rejects.toThrow(/manage:attribution-mappings/);
      await expect(
        service.deactivateAttributionMapping(operator, "mapping-1"),
      ).rejects.toThrow(/manage:attribution-mappings/);
      await expect(
        service.reactivateAttributionMapping(operator, "mapping-1"),
      ).rejects.toThrow(/manage:attribution-mappings/);
    });
  });

  describe("Meta Campaign Relations", () => {
    it("Meta Campaign requires valid Ad Account and Landing Page", async () => {
      await expect(
        service.createMetaCampaign(admin, {
          name: "Camp 1",
          adAccountId: "invalid-acc",
          landingPageId: "invalid-lp",
        }),
      ).rejects.toThrow(/Ad Account tidak ditemukan/);
    });

    it("one Landing Page can have multiple Meta Campaigns", async () => {
      const acc = await service.createAdAccount(admin, "Acc 1");
      const lp = await service.createLandingPage(admin, "LP 1");

      const mc1 = await service.createMetaCampaign(admin, {
        name: "MC 1",
        adAccountId: acc.id,
        landingPageId: lp.id,
      });
      const mc2 = await service.createMetaCampaign(admin, {
        name: "MC 2",
        adAccountId: acc.id,
        landingPageId: lp.id,
      });

      expect(mc1.landingPageId).toBe(lp.id);
      expect(mc2.landingPageId).toBe(lp.id);
    });

    it("rejects a Landing Page change when the campaign has a mapping", async () => {
      const acc = await service.createAdAccount(admin, "Acc 1");
      const lp1 = await service.createLandingPage(admin, "LP 1");
      const lp2 = await service.createLandingPage(admin, "LP 2");
      const campaign = await service.createMetaCampaign(admin, {
        name: "MC 1",
        adAccountId: acc.id,
        landingPageId: lp1.id,
      });
      await service.createAttributionMapping(admin, {
        metaCampaignId: campaign.id,
        signature: {
          fields: ["utm_source"],
          values: { utm_source: "facebook" },
          utmCampaignCaseInsensitive: false,
        },
      });

      await expect(
        service.updateMetaCampaign(admin, campaign.id, {
          name: campaign.name,
          adAccountId: acc.id,
          landingPageId: lp2.id,
        }),
      ).rejects.toMatchObject({
        code: "META_CAMPAIGN_LANDING_PAGE_HAS_MAPPINGS",
      });
    });

    it("preserves Landing Page changes for campaigns without mappings", async () => {
      const acc = await service.createAdAccount(admin, "Acc 1");
      const lp1 = await service.createLandingPage(admin, "LP 1");
      const lp2 = await service.createLandingPage(admin, "LP 2");
      const campaign = await service.createMetaCampaign(admin, {
        name: "MC 1",
        adAccountId: acc.id,
        landingPageId: lp1.id,
      });

      const updated = await service.updateMetaCampaign(admin, campaign.id, {
        name: campaign.name,
        adAccountId: acc.id,
        landingPageId: lp2.id,
      });

      expect(updated.landingPageId).toBe(lp2.id);
    });
  });

  describe("Status and Historical References", () => {
    it("inactive Master Data remains historically referenceable", async () => {
      const acc = await service.createAdAccount(admin, "Acc 1");
      const lp = await service.createLandingPage(admin, "LP 1");
      await service.createMetaCampaign(admin, {
        name: "MC 1",
        adAccountId: acc.id,
        landingPageId: lp.id,
      });

      await service.setAdAccountStatus(admin, acc.id, "INACTIVE");
      const fetchedAcc = await repo.getAdAccount(acc.id);
      expect(fetchedAcc?.status).toBe("INACTIVE");

      // Inactive ad account still exists and can be queried for historical snapshots.
      expect(fetchedAcc).toBeDefined();
    });
  });

  describe("Attribution Mapping", () => {
    it("creates ACTIVE mappings and derives Landing Page from the campaign", async () => {
      const acc = await service.createAdAccount(admin, "Acc 1");
      const lp = await service.createLandingPage(admin, "LP 1");
      const campaign = await service.createMetaCampaign(admin, {
        name: "MC 1",
        adAccountId: acc.id,
        landingPageId: lp.id,
      });

      const mapping = await service.createAttributionMapping(admin, {
        metaCampaignId: campaign.id,
        signature: {
          fields: ["utm_source"],
          values: { utm_source: "facebook" },
          utmCampaignCaseInsensitive: false,
        },
      });

      expect(mapping.status).toBe("ACTIVE");
      expect(mapping.landingPageId).toBe(lp.id);
    });

    it("rejects an INACTIVE target campaign for create and reactivation", async () => {
      const acc = await service.createAdAccount(admin, "Acc 1");
      const lp = await service.createLandingPage(admin, "LP 1");
      const campaign = await service.createMetaCampaign(admin, {
        name: "MC 1",
        adAccountId: acc.id,
        landingPageId: lp.id,
      });
      const mapping = await service.createAttributionMapping(admin, {
        metaCampaignId: campaign.id,
        signature: {
          fields: ["utm_source"],
          values: { utm_source: "facebook" },
          utmCampaignCaseInsensitive: false,
        },
      });
      await service.deactivateAttributionMapping(admin, mapping.id);
      await service.setMetaCampaignStatus(admin, campaign.id, "INACTIVE");

      await expect(
        service.createAttributionMapping(admin, {
          metaCampaignId: campaign.id,
          signature: {
            fields: ["utm_source"],
            values: { utm_source: "google" },
            utmCampaignCaseInsensitive: false,
          },
        }),
      ).rejects.toMatchObject({
        code: "INACTIVE_ATTRIBUTION_TARGET_CAMPAIGN",
      });
      await expect(
        service.reactivateAttributionMapping(admin, mapping.id),
      ).rejects.toMatchObject({
        code: "INACTIVE_ATTRIBUTION_TARGET_CAMPAIGN",
      });
    });

    it("keeps target campaign and Landing Page immutable on signature update", async () => {
      const acc = await service.createAdAccount(admin, "Acc 1");
      const lp = await service.createLandingPage(admin, "LP 1");
      const campaign = await service.createMetaCampaign(admin, {
        name: "MC 1",
        adAccountId: acc.id,
        landingPageId: lp.id,
      });
      const mapping = await service.createAttributionMapping(admin, {
        metaCampaignId: campaign.id,
        signature: {
          fields: ["utm_source"],
          values: { utm_source: "facebook" },
          utmCampaignCaseInsensitive: false,
        },
      });

      const updated = await service.updateAttributionMapping(
        admin,
        mapping.id,
        {
          fields: ["utm_source"],
          values: { utm_source: "google" },
          utmCampaignCaseInsensitive: false,
        },
      );

      expect(updated.metaCampaignId).toBe(campaign.id);
      expect(updated.landingPageId).toBe(lp.id);
    });
    it("conflicting active attribution mapping is rejected", async () => {
      const acc = await service.createAdAccount(admin, "Acc 1");
      const lp = await service.createLandingPage(admin, "LP 1");
      const mc1 = await service.createMetaCampaign(admin, {
        name: "MC 1",
        adAccountId: acc.id,
        landingPageId: lp.id,
      });
      const mc2 = await service.createMetaCampaign(admin, {
        name: "MC 2",
        adAccountId: acc.id,
        landingPageId: lp.id,
      });

      const signature = {
        fields: ["utm_source", "utm_campaign"] as const,
        values: { utm_source: "fb", utm_campaign: "promo" },
        utmCampaignCaseInsensitive: false,
      };

      await service.createAttributionMapping(admin, {
        metaCampaignId: mc1.id,
        signature,
      });

      await expect(
        service.createAttributionMapping(admin, {
          metaCampaignId: mc2.id,
          signature: signature as unknown as ExactSignatureInput,
        }),
      ).rejects.toThrow(/tumpang tindih dengan mapping aktif lain/);
    });

    it("inactive mapping does not create an active-signature conflict", async () => {
      const acc = await service.createAdAccount(admin, "Acc 1");
      const lp = await service.createLandingPage(admin, "LP 1");
      const mc1 = await service.createMetaCampaign(admin, {
        name: "MC 1",
        adAccountId: acc.id,
        landingPageId: lp.id,
      });
      const mc2 = await service.createMetaCampaign(admin, {
        name: "MC 2",
        adAccountId: acc.id,
        landingPageId: lp.id,
      });

      const signature = {
        fields: ["utm_source", "utm_campaign"] as const,
        values: { utm_source: "fb", utm_campaign: "promo" },
        utmCampaignCaseInsensitive: false,
      };

      const first = await service.createAttributionMapping(admin, {
        metaCampaignId: mc1.id,
        signature,
      });
      await service.deactivateAttributionMapping(admin, first.id);

      const second = await service.createAttributionMapping(admin, {
        metaCampaignId: mc2.id,
        signature: signature as unknown as ExactSignatureInput,
      });

      expect(second).toBeDefined();
    });

    it("validates ACTIVE updates, excludes self, and defers INACTIVE overlap until reactivation", async () => {
      const acc = await service.createAdAccount(admin, "Acc 1");
      const lp = await service.createLandingPage(admin, "LP 1");
      const campaign1 = await service.createMetaCampaign(admin, {
        name: "MC 1",
        adAccountId: acc.id,
        landingPageId: lp.id,
      });
      const campaign2 = await service.createMetaCampaign(admin, {
        name: "MC 2",
        adAccountId: acc.id,
        landingPageId: lp.id,
      });
      const facebookSignature = {
        fields: ["utm_source"] as const,
        values: { utm_source: "facebook" },
        utmCampaignCaseInsensitive: false,
      };
      const googleSignature = {
        fields: ["utm_source"] as const,
        values: { utm_source: "google" },
        utmCampaignCaseInsensitive: false,
      };
      const first = await service.createAttributionMapping(admin, {
        metaCampaignId: campaign1.id,
        signature: facebookSignature,
      });
      const second = await service.createAttributionMapping(admin, {
        metaCampaignId: campaign2.id,
        signature: googleSignature,
      });

      await expect(
        service.updateAttributionMapping(admin, first.id, facebookSignature),
      ).resolves.toBeDefined();
      await expect(
        service.updateAttributionMapping(admin, second.id, facebookSignature),
      ).rejects.toMatchObject({ code: "ATTRIBUTION_MAPPING_OVERLAP" });

      await service.deactivateAttributionMapping(admin, second.id);
      await expect(
        service.updateAttributionMapping(admin, second.id, facebookSignature),
      ).resolves.toBeDefined();
      await expect(
        service.reactivateAttributionMapping(admin, second.id),
      ).rejects.toMatchObject({ code: "ATTRIBUTION_MAPPING_OVERLAP" });
    });

    it("returns deterministic lifecycle no-ops", async () => {
      const acc = await service.createAdAccount(admin, "Acc 1");
      const lp = await service.createLandingPage(admin, "LP 1");
      const campaign = await service.createMetaCampaign(admin, {
        name: "MC 1",
        adAccountId: acc.id,
        landingPageId: lp.id,
      });
      const mapping = await service.createAttributionMapping(admin, {
        metaCampaignId: campaign.id,
        signature: {
          fields: ["utm_source"],
          values: { utm_source: "facebook" },
          utmCampaignCaseInsensitive: false,
        },
      });

      await expect(
        service.reactivateAttributionMapping(admin, mapping.id),
      ).resolves.toMatchObject({ outcome: "ALREADY_ACTIVE" });
      await service.deactivateAttributionMapping(admin, mapping.id);
      await expect(
        service.deactivateAttributionMapping(admin, mapping.id),
      ).resolves.toMatchObject({ outcome: "ALREADY_INACTIVE" });
    });

    it("no fuzzy attribution behavior is introduced", () => {
      // Direct unit test of signature matching logic
      const realMapping = buildExactSignature({
        fields: ["utm_source", "utm_campaign"],
        values: { utm_source: "fb", utm_campaign: "promo" },
        utmCampaignCaseInsensitive: false,
      });

      expect(
        exactSignatureMatches(realMapping, {
          utm_source: "fb",
          utm_campaign: "promo",
          utm_content: "ignored",
        }),
      ).toBe(true);
      expect(
        exactSignatureMatches(realMapping, {
          utm_source: "FB",
          utm_campaign: "promo",
        }),
      ).toBe(false); // Case sensitive! No fuzzy matching.
      expect(
        exactSignatureMatches(realMapping, {
          utm_source: "fb ",
          utm_campaign: "promo",
        }),
      ).toBe(true); // Trimming is allowed, but not fuzzy.
      expect(
        exactSignatureMatches(realMapping, {
          utm_source: "fb",
          utm_campaign: "Promo",
        }),
      ).toBe(false);
    });
  });
});
