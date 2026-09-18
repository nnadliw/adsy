import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApplicationError } from "@/lib/errors";

const mocks = vi.hoisted(() => ({
  getCurrentSession: vi.fn(),
  requirePermission: vi.fn(),
  requireSession: vi.fn(),
  revalidatePath: vi.fn(),
  listAttributionMappings: vi.fn(),
  updateMetaCampaign: vi.fn(),
  createAttributionMapping: vi.fn(),
  updateAttributionMapping: vi.fn(),
  deactivateAttributionMapping: vi.fn(),
  reactivateAttributionMapping: vi.fn(),
  reevaluateLandingPageAttribution: vi.fn(),
  listActiveCampaignOptions: vi.fn(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: mocks.revalidatePath,
}));

vi.mock("@/modules/auth/session", () => ({
  getCurrentSession: mocks.getCurrentSession,
  requirePermission: mocks.requirePermission,
  requireSession: mocks.requireSession,
}));

vi.mock("@/modules/master-data/repository", () => ({
  DrizzleMasterDataRepository: class {
    listAttributionMappings = mocks.listAttributionMappings;
  },
}));

vi.mock("@/modules/master-data/attribution-mapping-queries", () => ({
  AttributionMappingQueries: class {
    listActiveCampaignOptions = mocks.listActiveCampaignOptions;
  },
}));

vi.mock("@/modules/master-data/service", () => ({
  MasterDataService: class {
    updateMetaCampaign = mocks.updateMetaCampaign;
    createAttributionMapping = mocks.createAttributionMapping;
    updateAttributionMapping = mocks.updateAttributionMapping;
    deactivateAttributionMapping = mocks.deactivateAttributionMapping;
    reactivateAttributionMapping = mocks.reactivateAttributionMapping;
  },
}));

vi.mock(
  "@/modules/attribution/application/landing-page-reevaluation-service",
  () => ({
    LandingPageReevaluationService: class {
      reevaluateLandingPageAttribution = mocks.reevaluateLandingPageAttribution;
    },
  }),
);

import {
  createAttributionMappingAction,
  deactivateAttributionMappingAction,
  listActiveMetaCampaignOptionsForLandingPageAction,
  listAttributionMappings,
  reactivateAttributionMappingAction,
  runLandingPageReevaluationAction,
  updateMetaCampaignAction,
  updateAttributionMappingAction,
} from "./index";

const signature = {
  fields: ["utm_source"] as const,
  values: { utm_source: "facebook" },
  utmCampaignCaseInsensitive: false,
};

const adminSession = { user: { id: "admin-1", role: "ADMIN" } };
const operatorSession = { user: { id: "operator-1", role: "OPERATOR" } };

describe("mapping actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getCurrentSession.mockResolvedValue(adminSession);
    mocks.requirePermission.mockResolvedValue(adminSession);
    mocks.requireSession.mockResolvedValue(adminSession);
    mocks.listAttributionMappings.mockResolvedValue([]);
    mocks.updateMetaCampaign.mockResolvedValue({ id: "campaign-1" });
    mocks.createAttributionMapping.mockResolvedValue({ id: "mapping-1" });
    mocks.updateAttributionMapping.mockResolvedValue({ id: "mapping-1" });
    mocks.deactivateAttributionMapping.mockResolvedValue({
      outcome: "CHANGED",
    });
    mocks.reactivateAttributionMapping.mockResolvedValue({
      outcome: "CHANGED",
    });
    mocks.reevaluateLandingPageAttribution.mockResolvedValue({
      total: 0,
      processed: 0,
      changed: 0,
      noChange: 0,
      skipped: 0,
      failed: 0,
      errors: [],
    });
    mocks.listActiveCampaignOptions.mockResolvedValue([]);
  });

  it.each([
    ["ADMIN", adminSession],
    ["OPERATOR", operatorSession],
  ])("allows authenticated %s mapping reads", async (_role, session) => {
    mocks.requireSession.mockResolvedValueOnce(session);

    await expect(listAttributionMappings("campaign-1")).resolves.toEqual([]);
    expect(mocks.requireSession).toHaveBeenCalledOnce();
    expect(mocks.listAttributionMappings).toHaveBeenCalledWith("campaign-1");
  });

  it("denies unauthenticated mapping reads", async () => {
    mocks.requireSession.mockRejectedValueOnce(new Error("Unauthenticated"));

    await expect(listAttributionMappings("campaign-1")).rejects.toThrow(
      "Unauthenticated",
    );
    expect(mocks.listAttributionMappings).not.toHaveBeenCalled();
  });

  it("allows ADMIN create and strips an untrusted initial status", async () => {
    const untrustedInput = {
      metaCampaignId: "campaign-1",
      signature,
      status: "INACTIVE",
    } as const;

    const result = await createAttributionMappingAction(untrustedInput);

    expect(result).toMatchObject({ success: true, code: "MAPPING_CREATED" });
    expect(mocks.requirePermission).toHaveBeenCalledWith(
      "manage:attribution-mappings",
    );
    expect(mocks.createAttributionMapping).toHaveBeenCalledWith(
      { userId: "admin-1", role: "ADMIN" },
      { metaCampaignId: "campaign-1", signature },
    );
  });

  it.each([
    [
      "create",
      () => createAttributionMappingAction({ metaCampaignId: "c", signature }),
    ],
    ["update", () => updateAttributionMappingAction("m", signature)],
    ["deactivate", () => deactivateAttributionMappingAction("m")],
    ["reactivate", () => reactivateAttributionMappingAction("m")],
  ])("denies OPERATOR %s", async (_operation, invoke) => {
    mocks.requirePermission.mockRejectedValueOnce(new Error("Forbidden"));

    await expect(invoke()).rejects.toThrow("Forbidden");
  });

  it("denies unauthenticated create", async () => {
    mocks.requirePermission.mockRejectedValueOnce(new Error("Unauthenticated"));

    await expect(
      createAttributionMappingAction({ metaCampaignId: "c", signature }),
    ).rejects.toThrow("Unauthenticated");
  });

  it("allows ADMIN update, deactivate, and reactivate", async () => {
    await expect(
      updateAttributionMappingAction("mapping-1", signature),
    ).resolves.toMatchObject({ success: true, code: "MAPPING_UPDATED" });
    await expect(
      deactivateAttributionMappingAction("mapping-1"),
    ).resolves.toMatchObject({ success: true, code: "MAPPING_DEACTIVATED" });
    await expect(
      reactivateAttributionMappingAction("mapping-1"),
    ).resolves.toMatchObject({ success: true, code: "MAPPING_REACTIVATED" });
  });

  it("returns stable structured overlap feedback", async () => {
    mocks.createAttributionMapping.mockRejectedValueOnce(
      new ApplicationError({
        code: "ATTRIBUTION_MAPPING_OVERLAP",
        message: "internal message",
        status: 409,
      }),
    );

    await expect(
      createAttributionMappingAction({ metaCampaignId: "c", signature }),
    ).resolves.toEqual({
      success: false,
      code: "ATTRIBUTION_MAPPING_OVERLAP",
      message:
        "Mapping ini tumpang tindih dengan mapping aktif lain pada Halaman Landing yang sama.",
    });
  });

  it("returns deterministic lifecycle no-op results", async () => {
    mocks.deactivateAttributionMapping.mockResolvedValueOnce({
      outcome: "ALREADY_INACTIVE",
    });
    mocks.reactivateAttributionMapping.mockResolvedValueOnce({
      outcome: "ALREADY_ACTIVE",
    });

    await expect(
      deactivateAttributionMappingAction("mapping-1"),
    ).resolves.toMatchObject({ success: true, code: "ALREADY_INACTIVE" });
    await expect(
      reactivateAttributionMappingAction("mapping-1"),
    ).resolves.toMatchObject({ success: true, code: "ALREADY_ACTIVE" });
  });

  it("returns a clear expected result when a campaign LP change is blocked", async () => {
    mocks.updateMetaCampaign.mockRejectedValueOnce(
      new ApplicationError({
        code: "META_CAMPAIGN_LANDING_PAGE_HAS_MAPPINGS",
        message: "internal message",
        status: 409,
      }),
    );

    await expect(
      updateMetaCampaignAction("campaign-1", {
        name: "Campaign",
        adAccountId: "account-1",
        landingPageId: "landing-page-2",
      }),
    ).resolves.toEqual({
      success: false,
      code: "META_CAMPAIGN_LANDING_PAGE_HAS_MAPPINGS",
      message:
        "Halaman Landing Meta Campaign tidak dapat diubah selama campaign masih memiliki attribution mapping.",
    });
  });

  it.each([
    ["mappingCreated", "MAPPING_CREATED"],
    ["mappingUpdated", "MAPPING_UPDATED"],
    ["mappingDeactivated", "MAPPING_DEACTIVATED"],
    ["mappingReactivated", "MAPPING_UPDATED"],
    ["manualReevaluation", "MANUAL_REEVALUATION"],
  ] as const)(
    "maps %s to the server-owned %s trigger",
    async (reason, trigger) => {
      const result = await runLandingPageReevaluationAction({
        landingPageId: "lp-1",
        reason,
      });

      expect(result).toMatchObject({ success: true });
      expect(mocks.requirePermission).toHaveBeenCalledWith(
        "manage:attribution-mappings",
      );
      expect(mocks.reevaluateLandingPageAttribution).toHaveBeenCalledWith(
        "lp-1",
        trigger,
        { userId: "admin-1", role: "ADMIN" },
      );
    },
  );

  it.each([
    ["unauthenticated", "Unauthenticated"],
    ["OPERATOR", "Forbidden"],
  ])("denies %s Landing Page reevaluation", async (_label, message) => {
    mocks.requirePermission.mockRejectedValueOnce(new Error(message));

    await expect(
      runLandingPageReevaluationAction({
        landingPageId: "lp-1",
        reason: "mappingUpdated",
      }),
    ).rejects.toThrow(message);
    expect(mocks.reevaluateLandingPageAttribution).not.toHaveBeenCalled();
  });

  it.each(["IMPORT_EVALUATION", "MANUAL_REEVALUATION", "arbitrary-string"])(
    "rejects crafted public reason %s",
    async (reason) => {
      const result = await runLandingPageReevaluationAction({
        landingPageId: "lp-1",
        reason,
      } as never);

      expect(result).toEqual({
        success: false,
        code: "INVALID_REEVALUATION_REQUEST",
        message: "Permintaan evaluasi ulang tidak valid.",
      });
      expect(mocks.reevaluateLandingPageAttribution).not.toHaveBeenCalled();
    },
  );

  it("returns a clean failure when the Landing Page does not exist", async () => {
    mocks.reevaluateLandingPageAttribution.mockRejectedValueOnce(
      new ApplicationError({
        code: "MASTER_DATA_NOT_FOUND",
        message: "Halaman Landing tidak ditemukan.",
        status: 404,
      }),
    );

    await expect(
      runLandingPageReevaluationAction({
        landingPageId: "missing-lp",
        reason: "mappingCreated",
      }),
    ).resolves.toEqual({
      success: false,
      code: "MASTER_DATA_NOT_FOUND",
      message: "Halaman Landing tidak ditemukan.",
    });
  });

  it("loads ACTIVE same-Landing-Page campaign options for ADMIN", async () => {
    mocks.listActiveCampaignOptions.mockResolvedValueOnce([
      {
        id: "campaign-1",
        name: "Campaign",
        adAccountName: "Account",
        landingPageId: "lp-1",
      },
    ]);

    await expect(
      listActiveMetaCampaignOptionsForLandingPageAction("lp-1"),
    ).resolves.toHaveLength(1);
    expect(mocks.requirePermission).toHaveBeenCalledWith(
      "manage:attribution-mappings",
    );
    expect(mocks.listActiveCampaignOptions).toHaveBeenCalledWith("lp-1");
  });

  it("denies OPERATOR campaign-option access", async () => {
    mocks.requirePermission.mockRejectedValueOnce(new Error("Forbidden"));

    await expect(
      listActiveMetaCampaignOptionsForLandingPageAction("lp-1"),
    ).rejects.toThrow("Forbidden");
    expect(mocks.listActiveCampaignOptions).not.toHaveBeenCalled();
  });
});
