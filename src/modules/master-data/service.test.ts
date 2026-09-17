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
    status: EntityStatus,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    audit?: AuditWrite,
  ) {
    const mc = this.metaCampaigns.find((c) => c.id === metaCampaignId);
    if (!mc) throw new Error("not found");

    if (status === "ACTIVE") {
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
              "Konfigurasi atribusi tumpang tindih dengan mapping yang sudah ada.",
            status: 409,
          });
        }
      }
    }

    const m = {
      id: crypto.randomUUID(),
      metaCampaignId,
      landingPageId: mc.landingPageId,
      signature,
      status,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.mappings.push(m as unknown as AttributionMappingRecord);
    return m as unknown as AttributionMappingRecord;
  }
  async updateAttributionMapping(
    id: string,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    signature: import("../attribution/domain/signature").ExactSignature,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    audit?: AuditWrite,
  ) {
    const idx = this.mappings.findIndex((a) => a.id === id);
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
  async setAttributionMappingStatus(id: string, status: EntityStatus) {
    const idx = this.mappings.findIndex((a) => a.id === id);
    this.mappings[idx] = { ...this.mappings[idx], status };
    return this.mappings[idx];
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
        status: "ACTIVE",
      });

      await expect(
        service.createAttributionMapping(admin, {
          metaCampaignId: mc2.id,
          signature: signature as unknown as ExactSignatureInput,
          status: "ACTIVE",
        }),
      ).rejects.toThrow(/tumpang tindih dengan mapping yang sudah ada/);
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

      await service.createAttributionMapping(admin, {
        metaCampaignId: mc1.id,
        signature,
        status: "INACTIVE",
      });

      const second = await service.createAttributionMapping(admin, {
        metaCampaignId: mc2.id,
        signature: signature as unknown as ExactSignatureInput,
        status: "ACTIVE",
      });

      expect(second).toBeDefined();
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
