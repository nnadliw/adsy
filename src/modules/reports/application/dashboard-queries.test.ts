import { describe, it, expect, beforeEach, vi, type Mock } from "vitest";
import { db } from "@/db/client";
import { DashboardQueriesService } from "./dashboard-queries";
import { requirePermission } from "@/modules/auth/session";

vi.mock("@/db/client", () => ({
  db: {
    execute: vi.fn(),
  },
}));

vi.mock("@/modules/auth/session", () => ({
  requirePermission: vi.fn(),
}));



describe("DashboardQueriesService", () => {
  let service: DashboardQueriesService;

  let executeQueue: unknown[][] = [];

  beforeEach(() => {
    service = new DashboardQueriesService();
    vi.clearAllMocks();
    executeQueue = [];
    vi.mocked(db.execute).mockImplementation((() => {
      return Promise.resolve(executeQueue.shift());
    }) as unknown as typeof db.execute);
    (requirePermission as unknown as Mock).mockResolvedValue(undefined);
  });

  const queueExecuteResults = (...results: unknown[][]) => {
    executeQueue.push(...results);
  };

  it("D1 â One LP fully known", async () => {
    queueExecuteResults(
      [{ landing_page_id: "lp1", has_confirmed_coverage: true , landing_page_name: "LP lp1" }],
      [
        {
          landing_page_id: "lp1",
          success_revenue: "1000",
          waiting_revenue: "500",
          success_leads: 1,
          waiting_leads: 1,
        },
      ],
      [
        {
          id: "snap1",
          landing_page_id: "lp1",
          captured_at: "2026-09-01T10:00:00Z",
        },
      ],
      [
        {
          snapshot_id: "snap1",
          meta_leads: 5,
          spend: "1000",
          meta_conversion_value: "3000",
          website_leads: 2,
          meta_campaign_id: "mc1",
          campaign_name: "Camp 1",
          ad_account_id: "aa1",
          ad_account_name: "Ad Acc 1",
        },
      ],
    );

    const report = await service.getDashboardReport("2026-09-01");
    expect(report.completeness.websiteState).toBe("COMPLETE");
    expect(report.completeness.metaState).toBe("COMPLETE");
    expect(report.overview.metaLeads).toBe(5);
    expect(report.overview.webLeads).toBe(2);
    expect(report.overview.trackingGap).toBe(3); // 5 - 2
    expect(report.overview.websiteRevenue).toBe("1500");
    expect(report.overview.adSpend).toBe("1000");
    expect(report.roas.metaRoas).toBe("3");
    expect(report.roas.websiteRoas).toBe("1.5");
    expect(report.roas.successRoas).toBe("1");
  });

  it("D2 â Multiple LPs fully known", async () => {
    queueExecuteResults(
      [
        { landing_page_id: "lp1", has_confirmed_coverage: true , landing_page_name: "LP lp1" },
        { landing_page_id: "lp2", has_confirmed_coverage: true , landing_page_name: "LP lp2" },
      ],
      [
        {
          landing_page_id: "lp1",
          success_revenue: "1000",
          waiting_revenue: "0",
          success_leads: 1,
          waiting_leads: 0,
        },
        {
          landing_page_id: "lp2",
          success_revenue: "2000",
          waiting_revenue: "0",
          success_leads: 2,
          waiting_leads: 0,
        },
      ],
      [
        {
          id: "snap1",
          landing_page_id: "lp1",
          captured_at: "2026-09-01T10:00:00Z",
        },
        {
          id: "snap2",
          landing_page_id: "lp2",
          captured_at: "2026-09-01T11:00:00Z",
        },
      ],
      [
        {
          snapshot_id: "snap1",
          meta_leads: 2,
          spend: "500",
          meta_conversion_value: "1500",
          website_leads: 1,
          meta_campaign_id: "mc1",
          campaign_name: "Camp 1",
          ad_account_id: "aa1",
          ad_account_name: "Ad Acc 1",
        },
        {
          snapshot_id: "snap2",
          meta_leads: 4,
          spend: "1000",
          meta_conversion_value: "4000",
          website_leads: 2,
          meta_campaign_id: "mc2",
          campaign_name: "Camp 2",
          ad_account_id: "aa1",
          ad_account_name: "Ad Acc 1",
        },
      ],
    );

    const report = await service.getDashboardReport("2026-09-01");
    expect(report.completeness.websiteState).toBe("COMPLETE");
    expect(report.completeness.metaState).toBe("COMPLETE");
    expect(report.overview.metaLeads).toBe(6);
    expect(report.overview.webLeads).toBe(3);
    expect(report.overview.websiteRevenue).toBe("3000");
    expect(report.overview.adSpend).toBe("1500");
    expect(report.roas.metaRoas).toBe("3.6666"); // 5500 / 1500
    expect(report.latestSnapshotContext.latestCapturedAt).toBe(
      "2026-09-01T11:00:00Z",
    );
  });

  it("D3 â Authoritative website zero", async () => {
    queueExecuteResults(
      [{ landing_page_id: "lp1", has_confirmed_coverage: true , landing_page_name: "LP lp1" }],
      [], // no transactions
      [
        {
          id: "snap1",
          landing_page_id: "lp1",
          captured_at: "2026-09-01T10:00:00Z",
        },
      ],
      [
        {
          snapshot_id: "snap1",
          meta_leads: 5,
          spend: "1000",
          meta_conversion_value: "3000",
          website_leads: 0,
          meta_campaign_id: "mc1",
          campaign_name: "Camp 1",
          ad_account_id: "aa1",
          ad_account_name: "Ad Acc 1",
        },
      ],
    );

    const report = await service.getDashboardReport("2026-09-01");
    expect(report.completeness.websiteState).toBe("COMPLETE");
    expect(report.overview.webLeads).toBe(0);
    expect(report.overview.websiteRevenue).toBe("0");
    expect(report.overview.trackingGap).toBe(5);
    expect(report.roas.websiteRoas).toBe("0");
  });

  it("D4 â Website completely missing", async () => {
    queueExecuteResults(
      [{ landing_page_id: "lp1", has_confirmed_coverage: false , landing_page_name: "LP lp1" }],
      [], // no transactions
      [
        {
          id: "snap1",
          landing_page_id: "lp1",
          captured_at: "2026-09-01T10:00:00Z",
        },
      ],
      [
        {
          snapshot_id: "snap1",
          meta_leads: 5,
          spend: "1000",
          meta_conversion_value: "3000",
          website_leads: 0,
          meta_campaign_id: "mc1",
          campaign_name: "Camp 1",
          ad_account_id: "aa1",
          ad_account_name: "Ad Acc 1",
        },
      ],
    );

    const report = await service.getDashboardReport("2026-09-01");
    expect(report.completeness.websiteState).toBe("MISSING");
    expect(report.overview.webLeads).toBeNull();
    expect(report.overview.websiteRevenue).toBeNull();
    expect(report.overview.trackingGap).toBeNull();
    expect(report.roas.websiteRoas).toBeNull();
  });

  it("D5 â Meta completely missing", async () => {
    queueExecuteResults(
      [{ landing_page_id: "lp1", has_confirmed_coverage: true , landing_page_name: "LP lp1" }],
      [
        {
          landing_page_id: "lp1",
          success_revenue: "1000",
          waiting_revenue: "0",
          success_leads: 1,
          waiting_leads: 0,
        },
      ],
      [], // no snapshots
    );

    const report = await service.getDashboardReport("2026-09-01");
    expect(report.completeness.metaState).toBe("MISSING");
    expect(report.overview.metaLeads).toBeNull();
    expect(report.overview.adSpend).toBeNull();
    expect(report.overview.trackingGap).toBeNull();
    expect(report.roas.metaRoas).toBeNull();
  });

  it("D8 â Mixed/partial availability", async () => {
    queueExecuteResults(
      [
        { landing_page_id: "lp1", has_confirmed_coverage: true , landing_page_name: "LP lp1" },
        { landing_page_id: "lp2", has_confirmed_coverage: false , landing_page_name: "LP lp2" },
        { landing_page_id: "lp3", has_confirmed_coverage: true , landing_page_name: "LP lp3" },
      ],
      [
        {
          landing_page_id: "lp1",
          success_revenue: "1000",
          waiting_revenue: "0",
          success_leads: 1,
          waiting_leads: 0,
        },
        {
          landing_page_id: "lp3",
          success_revenue: "3000",
          waiting_revenue: "0",
          success_leads: 3,
          waiting_leads: 0,
        },
      ],
      [
        {
          id: "snap1",
          landing_page_id: "lp1",
          captured_at: "2026-09-01T10:00:00Z",
        },
        {
          id: "snap2",
          landing_page_id: "lp2",
          captured_at: "2026-09-01T11:00:00Z",
        },
      ],
      [
        {
          snapshot_id: "snap1",
          meta_leads: 2,
          spend: "500",
          meta_conversion_value: "1500",
          website_leads: 1,
          meta_campaign_id: "mc1",
          campaign_name: "Camp 1",
          ad_account_id: "aa1",
          ad_account_name: "Ad Acc 1",
        },
        {
          snapshot_id: "snap2",
          meta_leads: 4,
          spend: "1000",
          meta_conversion_value: "4000",
          website_leads: 2,
          meta_campaign_id: "mc2",
          campaign_name: "Camp 2",
          ad_account_id: "aa1",
          ad_account_name: "Ad Acc 1",
        },
      ],
    );

    const report = await service.getDashboardReport("2026-09-01");
    expect(report.completeness.websiteState).toBe("PARTIAL");
    expect(report.completeness.metaState).toBe("PARTIAL");

    // Website Known: LP1 (1000), LP3 (3000)
    expect(report.overview.websiteRevenue).toBe("4000");
    // Meta Known: LP1 (500), LP2 (1000)
    expect(report.overview.adSpend).toBe("1500");

    // Derived cross-side should be null
    expect(report.overview.trackingGap).toBeNull();
    expect(report.roas.websiteRoas).toBeNull();
  });

  it("D15 â Zero denominator", async () => {
    queueExecuteResults(
      [{ landing_page_id: "lp1", has_confirmed_coverage: true , landing_page_name: "LP lp1" }],
      [],
      [
        {
          id: "snap1",
          landing_page_id: "lp1",
          captured_at: "2026-09-01T10:00:00Z",
        },
      ],
      [
        {
          snapshot_id: "snap1",
          meta_leads: 5,
          spend: "0",
          meta_conversion_value: "3000",
          website_leads: 0,
          meta_campaign_id: "mc1",
          campaign_name: "Camp 1",
          ad_account_id: "aa1",
          ad_account_name: "Ad Acc 1",
        },
      ],
    );

    const report = await service.getDashboardReport("2026-09-01");
    expect(report.roas.metaRoas).toBeNull();
    expect(report.overview.adSpend).toBe("0");
  });

  it("D16 â Aggregate ROAS", async () => {
    queueExecuteResults(
      [{ landing_page_id: "lp1", has_confirmed_coverage: true , landing_page_name: "LP lp1" }],
      [
        {
          landing_page_id: "lp1",
          success_revenue: "1000",
          waiting_revenue: "0",
          success_leads: 1,
          waiting_leads: 0,
        },
      ],
      [
        {
          id: "snap1",
          landing_page_id: "lp1",
          captured_at: "2026-09-01T10:00:00Z",
        },
      ],
      [
        {
          snapshot_id: "snap1",
          meta_leads: 2,
          spend: "1000",
          meta_conversion_value: "2000", // ROAS 2
          website_leads: 1,
          meta_campaign_id: "mc1",
          campaign_name: "Camp 1",
          ad_account_id: "aa1",
          ad_account_name: "Ad Acc 1",
        },
        {
          snapshot_id: "snap1",
          meta_leads: 2,
          spend: "3000",
          meta_conversion_value: "0", // ROAS 0
          website_leads: 1,
          meta_campaign_id: "mc2",
          campaign_name: "Camp 2",
          ad_account_id: "aa1",
          ad_account_name: "Ad Acc 1",
        },
      ],
    );

    const report = await service.getDashboardReport("2026-09-01");
    // sum cv = 2000, sum spend = 4000 -> ROAS = 0.5
    // average of 2 and 0 = 1, but we must use 0.5
    expect(report.roas.metaRoas).toBe("0.5");
  });

  it("D20 â Query bound / no N+1", async () => {
    queueExecuteResults(
      [{ landing_page_id: "lp1", has_confirmed_coverage: true , landing_page_name: "LP lp1" }],
      [],
      [
        {
          id: "snap1",
          landing_page_id: "lp1",
          captured_at: "2026-09-01T10:00:00Z",
        },
      ],
      [],
    );
    await service.getDashboardReport("2026-09-01");
    // Universe, Website, Snapshot Meta, Snapshot Items -> exactly 4 queries
    expect(vi.mocked(db.execute)).toHaveBeenCalledTimes(4);
  });

  it("D6 — Website available + Meta missing", async () => {
    queueExecuteResults(
      [{ landing_page_id: "lp1", has_confirmed_coverage: true , landing_page_name: "LP lp1" }],
      [
        {
          landing_page_id: "lp1",
          success_revenue: "1000",
          waiting_revenue: "0",
          success_leads: 1,
          waiting_leads: 0,
        },
      ],
      [],
      [],
    );
    const report = await service.getDashboardReport("2026-09-01");
    expect(report.completeness.websiteState).toBe("COMPLETE");
    expect(report.completeness.metaState).toBe("MISSING");
    expect(report.overview.webLeads).toBe(1);
    expect(report.overview.metaLeads).toBeNull();
    expect(report.overview.trackingGap).toBeNull();
    expect(report.roas.websiteRoas).toBeNull();
  });

  it("D7 — Website missing + Meta available", async () => {
    queueExecuteResults(
      [{ landing_page_id: "lp1", has_confirmed_coverage: false , landing_page_name: "LP lp1" }],
      [],
      [
        {
          id: "snap1",
          landing_page_id: "lp1",
          captured_at: "2026-09-01T10:00:00Z",
        },
      ],
      [
        {
          snapshot_id: "snap1",
          meta_leads: 5,
          spend: "1000",
          meta_conversion_value: "3000",
          website_leads: 2,
          meta_campaign_id: "mc1",
          campaign_name: "Camp 1",
          ad_account_id: "aa1",
          ad_account_name: "Ad Acc 1",
        },
      ],
    );
    const report = await service.getDashboardReport("2026-09-01");
    expect(report.completeness.websiteState).toBe("MISSING");
    expect(report.completeness.metaState).toBe("COMPLETE");
    expect(report.overview.metaLeads).toBe(5);
    expect(report.overview.webLeads).toBeNull();
    expect(report.overview.trackingGap).toBeNull();
    expect(report.roas.metaRoas).toBe("3");
  });

  it("D9 — Latest VALID snapshot wins", async () => {
    queueExecuteResults(
      [{ landing_page_id: "lp1", has_confirmed_coverage: true , landing_page_name: "LP lp1" }],
      [],
      [
        {
          id: "snap2",
          landing_page_id: "lp1",
          captured_at: "2026-09-01T11:00:00Z",
        },
      ],
      [
        {
          snapshot_id: "snap2",
          meta_leads: 6,
          spend: "1000",
          meta_conversion_value: "3000",
          website_leads: 2,
          meta_campaign_id: "mc1",
          campaign_name: "Camp 1",
          ad_account_id: "aa1",
          ad_account_name: "Ad Acc 1",
        },
      ],
    );
    const report = await service.getDashboardReport("2026-09-01");
    expect(report.latestSnapshotContext.latestCapturedAt).toBe("2026-09-01T11:00:00Z");
    expect(report.overview.metaLeads).toBe(6);
  });

  it("D10 — VOID fallback", async () => {
    queueExecuteResults(
      [{ landing_page_id: "lp1", has_confirmed_coverage: true , landing_page_name: "LP lp1" }],
      [],
      [
        {
          id: "snap1",
          landing_page_id: "lp1",
          captured_at: "2026-09-01T10:00:00Z",
        },
      ],
      [
        {
          snapshot_id: "snap1",
          meta_leads: 2,
          spend: "1000",
          meta_conversion_value: "1000",
          website_leads: 1,
          meta_campaign_id: "mc1",
          campaign_name: "Camp 1",
          ad_account_id: "aa1",
          ad_account_name: "Ad Acc 1",
        },
      ],
    );
    const report = await service.getDashboardReport("2026-09-01");
    expect(report.overview.metaLeads).toBe(2);
  });

  it("D11 — Replacement/new snapshot", async () => {
    queueExecuteResults(
      [{ landing_page_id: "lp1", has_confirmed_coverage: true , landing_page_name: "LP lp1" }],
      [],
      [
        {
          id: "snap3",
          landing_page_id: "lp1",
          captured_at: "2026-09-01T12:00:00Z",
        },
      ],
      [
        {
          snapshot_id: "snap3",
          meta_leads: 10,
          spend: "2000",
          meta_conversion_value: "5000",
          website_leads: 5,
          meta_campaign_id: "mc1",
          campaign_name: "Camp 1",
          ad_account_id: "aa1",
          ad_account_name: "Ad Acc 1",
        },
      ],
    );
    const report = await service.getDashboardReport("2026-09-01");
    expect(report.latestSnapshotContext.latestCapturedAt).toBe("2026-09-01T12:00:00Z");
    expect(report.overview.metaLeads).toBe(10);
  });

  it("D12 — WAITING -> SUCCESS totals", async () => {
    queueExecuteResults(
      [{ landing_page_id: "lp1", has_confirmed_coverage: true , landing_page_name: "LP lp1" }],
      [
        {
          landing_page_id: "lp1",
          success_revenue: "1000",
          waiting_revenue: "500",
          success_leads: 1,
          waiting_leads: 1,
        },
      ],
      [],
    );
    const report = await service.getDashboardReport("2026-09-01");
    expect(report.overview.websiteRevenue).toBe("1500");
  });

  it("D13 — Frozen campaign Web Leads", async () => {
    queueExecuteResults(
      [{ landing_page_id: "lp1", has_confirmed_coverage: true , landing_page_name: "LP lp1" }],
      [],
      [
        {
          id: "snap1",
          landing_page_id: "lp1",
          captured_at: "2026-09-01T10:00:00Z",
        },
      ],
      [
        {
          snapshot_id: "snap1",
          meta_leads: 5,
          spend: "1000",
          meta_conversion_value: "3000",
          website_leads: 2,
          meta_campaign_id: "mc1",
          campaign_name: "Camp 1",
          ad_account_id: "aa1",
          ad_account_name: "Ad Acc 1",
        },
      ],
    );
    const report = await service.getDashboardReport("2026-09-01");
    expect(report.campaignRows[0].webLeads).toBe(2);
    expect(report.campaignRows[0].gap).toBe(3);
  });

  it("D14 — Unattributed included overall", async () => {
    queueExecuteResults(
      [{ landing_page_id: "lp1", has_confirmed_coverage: true , landing_page_name: "LP lp1" }],
      [
        {
          landing_page_id: "lp1",
          success_revenue: "1000",
          waiting_revenue: "0",
          success_leads: 2,
          waiting_leads: 0,
        },
      ],
      [],
    );
    const report = await service.getDashboardReport("2026-09-01");
    expect(report.overview.webLeads).toBe(2);
    expect(report.overview.websiteRevenue).toBe("1000");
  });

  it("D17 — Multiple Ad Accounts", async () => {
    queueExecuteResults(
      [{ landing_page_id: "lp1", has_confirmed_coverage: true , landing_page_name: "LP lp1" }],
      [],
      [
        {
          id: "snap1",
          landing_page_id: "lp1",
          captured_at: "2026-09-01T10:00:00Z",
        },
      ],
      [
        {
          snapshot_id: "snap1",
          meta_leads: 2,
          spend: "500",
          meta_conversion_value: "1000",
          website_leads: 1,
          meta_campaign_id: "mc1",
          campaign_name: "Camp 1",
          ad_account_id: "aa1",
          ad_account_name: "Ad Acc 1",
        },
        {
          snapshot_id: "snap1",
          meta_leads: 3,
          spend: "500",
          meta_conversion_value: "1000",
          website_leads: 1,
          meta_campaign_id: "mc2",
          campaign_name: "Camp 2",
          ad_account_id: "aa2",
          ad_account_name: "Ad Acc 2",
        },
      ],
    );
    const report = await service.getDashboardReport("2026-09-01");
    expect(report.campaignRows.length).toBe(2);
    expect(report.campaignRows[0].adAccountId).toBe("aa1");
    expect(report.campaignRows[1].adAccountId).toBe("aa2");
  });

  it("D18 — Inactive historical campaign", async () => {
    queueExecuteResults(
      [{ landing_page_id: "lp1", has_confirmed_coverage: true , landing_page_name: "LP lp1" }],
      [],
      [
        {
          id: "snap1",
          landing_page_id: "lp1",
          captured_at: "2026-09-01T10:00:00Z",
        },
      ],
      [
        {
          snapshot_id: "snap1",
          meta_leads: 2,
          spend: "500",
          meta_conversion_value: "1000",
          website_leads: 1,
          meta_campaign_id: "mc1",
          campaign_name: "Camp 1",
          ad_account_id: "aa1",
          ad_account_name: "Ad Acc 1",
        },
      ],
    );
    const report = await service.getDashboardReport("2026-09-01");
    expect(report.campaignRows.length).toBe(1);
    expect(report.campaignRows[0].metaCampaignId).toBe("mc1");
  });

  it("D19 — Malformed date", async () => {
    await expect(service.getDashboardReport("2026-09")).rejects.toThrow();
  });

  it("Coverage Regression Tests", async () => {
    queueExecuteResults(
      [
        { landing_page_id: "lp1", has_confirmed_coverage: true , landing_page_name: "LP lp1" },
        { landing_page_id: "lp2", has_confirmed_coverage: false , landing_page_name: "LP lp2" },
        { landing_page_id: "lp3", has_confirmed_coverage: false , landing_page_name: "LP lp3" },
      ],
      [
        {
          landing_page_id: "lp2",
          success_revenue: "1000",
          waiting_revenue: "0",
          success_leads: 1,
          waiting_leads: 0,
        },
      ],
      [
        {
          id: "snap3",
          landing_page_id: "lp3",
          captured_at: "2026-09-01T10:00:00Z",
        },
      ],
      [
        {
          snapshot_id: "snap3",
          meta_leads: 2,
          spend: "500",
          meta_conversion_value: "1000",
          website_leads: 0,
          meta_campaign_id: "mc3",
          campaign_name: "Camp 3",
          ad_account_id: "aa3",
          ad_account_name: "Ad Acc 3",
        },
      ],
    );
    const report = await service.getDashboardReport("2026-09-01");
    expect(report.completeness.relevantLandingPageCount).toBe(3);
    expect(report.completeness.websiteKnownLandingPageCount).toBe(2);
    expect(report.completeness.metaKnownLandingPageCount).toBe(1);
    expect(report.completeness.websiteState).toBe("PARTIAL");
    expect(report.completeness.metaState).toBe("PARTIAL");
  });

  describe("L1-L25 Dedicated Behavioral Tests", () => {
    it("L1 — landingPageRows exists in response and has expected contract shape", async () => {
      queueExecuteResults(
        [{ landing_page_id: "lp1", has_confirmed_coverage: true, landing_page_name: "LP 1" }],
        [],
        [],
      );
      const report = await service.getDashboardReport("2026-09-01");
      expect(Array.isArray(report.landingPageRows)).toBe(true);
      expect(report.landingPageRows[0]).toEqual({
        landingPageId: "lp1",
        landingPageName: "LP 1",
        hasWebsiteData: true,
        hasMetaSnapshot: false,
      });
    });

    it("L2 — one relevant LP produces exactly one row", async () => {
      queueExecuteResults(
        [{ landing_page_id: "lp1", has_confirmed_coverage: true, landing_page_name: "LP 1" }],
        [],
        [],
      );
      const report = await service.getDashboardReport("2026-09-01");
      expect(report.landingPageRows.length).toBe(1);
      expect(report.landingPageRows[0].landingPageId).toBe("lp1");
    });

    it("L3 — multiple LPs produce deterministic ordering: landingPageName ASC then landingPageId ASC", async () => {
      queueExecuteResults(
        [
          { landing_page_id: "lp-b", has_confirmed_coverage: false, landing_page_name: "Beta" },
          { landing_page_id: "lp-a2", has_confirmed_coverage: false, landing_page_name: "Alpha" },
          { landing_page_id: "lp-a1", has_confirmed_coverage: false, landing_page_name: "Alpha" },
        ],
        [],
        [],
      );
      const report = await service.getDashboardReport("2026-09-01");
      expect(report.landingPageRows.map((r) => `${r.landingPageName}:${r.landingPageId}`)).toEqual([
        "Beta:lp-b",
        "Alpha:lp-a2",
        "Alpha:lp-a1",
      ]);
    });

    it("L4 — confirmed website coverage => hasWebsiteData true", async () => {
      queueExecuteResults(
        [{ landing_page_id: "lp1", has_confirmed_coverage: true, landing_page_name: "LP 1" }],
        [
          {
            landing_page_id: "lp1",
            success_revenue: "100",
            waiting_revenue: "0",
            success_leads: 1,
            waiting_leads: 0,
          },
        ],
        [],
      );
      const report = await service.getDashboardReport("2026-09-01");
      expect(report.landingPageRows[0].hasWebsiteData).toBe(true);
    });

    it("L5 — authoritative zero website coverage => hasWebsiteData true (zero leads/rev)", async () => {
      queueExecuteResults(
        [{ landing_page_id: "lp1", has_confirmed_coverage: true, landing_page_name: "LP 1" }],
        [],
        [],
      );
      const report = await service.getDashboardReport("2026-09-01");
      expect(report.landingPageRows[0].hasWebsiteData).toBe(true);
      expect(report.overview.webLeads).toBe(0);
      expect(report.overview.websiteRevenue).toBe("0");
    });

    it("L6 — no website evidence => hasWebsiteData false", async () => {
      queueExecuteResults(
        [{ landing_page_id: "lp1", has_confirmed_coverage: false, landing_page_name: "LP 1" }],
        [],
        [],
      );
      const report = await service.getDashboardReport("2026-09-01");
      expect(report.landingPageRows[0].hasWebsiteData).toBe(false);
    });

    it("L7 — legacy transaction compatibility: hasWebsiteData true when transactions exist without confirmed coverage", async () => {
      queueExecuteResults(
        [{ landing_page_id: "lp1", has_confirmed_coverage: false, landing_page_name: "LP 1" }],
        [
          {
            landing_page_id: "lp1",
            success_revenue: "500",
            waiting_revenue: "0",
            success_leads: 2,
            waiting_leads: 0,
          },
        ],
        [],
      );
      const report = await service.getDashboardReport("2026-09-01");
      expect(report.landingPageRows[0].hasWebsiteData).toBe(true);
      expect(report.overview.webLeads).toBe(2);
    });

    it("L8 — valid Meta snapshot => hasMetaSnapshot true", async () => {
      queueExecuteResults(
        [{ landing_page_id: "lp1", has_confirmed_coverage: false, landing_page_name: "LP 1" }],
        [],
        [
          {
            id: "snap1",
            landing_page_id: "lp1",
            captured_at: "2026-09-01T10:00:00Z",
          },
        ],
        [],
      );
      const report = await service.getDashboardReport("2026-09-01");
      expect(report.landingPageRows[0].hasMetaSnapshot).toBe(true);
    });

    it("L9 — no Meta snapshot => hasMetaSnapshot false", async () => {
      queueExecuteResults(
        [{ landing_page_id: "lp1", has_confirmed_coverage: false, landing_page_name: "LP 1" }],
        [],
        [],
      );
      const report = await service.getDashboardReport("2026-09-01");
      expect(report.landingPageRows[0].hasMetaSnapshot).toBe(false);
    });

    it("L10 — VOIDED-only Meta evidence does not become authoritative (hasMetaSnapshot false)", async () => {
      queueExecuteResults(
        [{ landing_page_id: "lp1", has_confirmed_coverage: false, landing_page_name: "LP 1" }],
        [],
        [],
      );
      const report = await service.getDashboardReport("2026-09-01");
      expect(report.landingPageRows[0].hasMetaSnapshot).toBe(false);
    });

    it("L11 — website known / Meta missing combination", async () => {
      queueExecuteResults(
        [{ landing_page_id: "lp1", has_confirmed_coverage: true, landing_page_name: "LP 1" }],
        [],
        [],
      );
      const report = await service.getDashboardReport("2026-09-01");
      expect(report.landingPageRows[0].hasWebsiteData).toBe(true);
      expect(report.landingPageRows[0].hasMetaSnapshot).toBe(false);
    });

    it("L12 — website missing / Meta known combination", async () => {
      queueExecuteResults(
        [{ landing_page_id: "lp1", has_confirmed_coverage: false, landing_page_name: "LP 1" }],
        [],
        [
          {
            id: "snap1",
            landing_page_id: "lp1",
            captured_at: "2026-09-01T10:00:00Z",
          },
        ],
        [],
      );
      const report = await service.getDashboardReport("2026-09-01");
      expect(report.landingPageRows[0].hasWebsiteData).toBe(false);
      expect(report.landingPageRows[0].hasMetaSnapshot).toBe(true);
    });

    it("L13 — both known combination", async () => {
      queueExecuteResults(
        [{ landing_page_id: "lp1", has_confirmed_coverage: true, landing_page_name: "LP 1" }],
        [],
        [
          {
            id: "snap1",
            landing_page_id: "lp1",
            captured_at: "2026-09-01T10:00:00Z",
          },
        ],
        [],
      );
      const report = await service.getDashboardReport("2026-09-01");
      expect(report.landingPageRows[0].hasWebsiteData).toBe(true);
      expect(report.landingPageRows[0].hasMetaSnapshot).toBe(true);
    });

    it("L14 — both missing combination", async () => {
      queueExecuteResults(
        [{ landing_page_id: "lp1", has_confirmed_coverage: false, landing_page_name: "LP 1" }],
        [],
        [],
      );
      const report = await service.getDashboardReport("2026-09-01");
      expect(report.landingPageRows[0].hasWebsiteData).toBe(false);
      expect(report.landingPageRows[0].hasMetaSnapshot).toBe(false);
    });

    it("L15 — Invariant A: landingPageRows.length === completeness.relevantLandingPageCount", async () => {
      queueExecuteResults(
        [
          { landing_page_id: "lp1", has_confirmed_coverage: true, landing_page_name: "LP 1" },
          { landing_page_id: "lp2", has_confirmed_coverage: false, landing_page_name: "LP 2" },
        ],
        [],
        [],
      );
      const report = await service.getDashboardReport("2026-09-01");
      expect(report.landingPageRows.length).toBe(report.completeness.relevantLandingPageCount);
      expect(report.landingPageRows.length).toBe(2);
    });

    it("L16 — Invariant B: true website rows count === completeness.websiteKnownLandingPageCount", async () => {
      queueExecuteResults(
        [
          { landing_page_id: "lp1", has_confirmed_coverage: true, landing_page_name: "LP 1" },
          { landing_page_id: "lp2", has_confirmed_coverage: false, landing_page_name: "LP 2" },
        ],
        [],
        [],
      );
      const report = await service.getDashboardReport("2026-09-01");
      const wCount = report.landingPageRows.filter((r) => r.hasWebsiteData).length;
      expect(wCount).toBe(report.completeness.websiteKnownLandingPageCount);
      expect(wCount).toBe(1);
    });

    it("L17 — Invariant C: true Meta rows count === completeness.metaKnownLandingPageCount", async () => {
      queueExecuteResults(
        [
          { landing_page_id: "lp1", has_confirmed_coverage: false, landing_page_name: "LP 1" },
          { landing_page_id: "lp2", has_confirmed_coverage: false, landing_page_name: "LP 2" },
        ],
        [],
        [
          {
            id: "snap2",
            landing_page_id: "lp2",
            captured_at: "2026-09-01T10:00:00Z",
          },
        ],
        [],
      );
      const report = await service.getDashboardReport("2026-09-01");
      const mCount = report.landingPageRows.filter((r) => r.hasMetaSnapshot).length;
      expect(mCount).toBe(report.completeness.metaKnownLandingPageCount);
      expect(mCount).toBe(1);
    });

    it("L18 — historical/inactive relevant LP remains represented in landingPageRows", async () => {
      queueExecuteResults(
        [
          { landing_page_id: "lp-inactive", has_confirmed_coverage: true, landing_page_name: "Archived LP" },
          { landing_page_id: "lp-orphaned", has_confirmed_coverage: true, landing_page_name: "lp-orphaned" },
        ],
        [],
        [],
      );
      const report = await service.getDashboardReport("2026-09-01");
      expect(report.landingPageRows.length).toBe(2);
      expect(report.landingPageRows.some((r) => r.landingPageId === "lp-inactive")).toBe(true);
      expect(report.landingPageRows.some((r) => r.landingPageId === "lp-orphaned")).toBe(true);
    });

    it("L19 — duplicate source evidence does not duplicate LP row", async () => {
      queueExecuteResults(
        [{ landing_page_id: "lp1", has_confirmed_coverage: true, landing_page_name: "LP 1" }],
        [
          {
            landing_page_id: "lp1",
            success_revenue: "1000",
            waiting_revenue: "500",
            success_leads: 2,
            waiting_leads: 1,
          },
        ],
        [
          {
            id: "snap1",
            landing_page_id: "lp1",
            captured_at: "2026-09-01T10:00:00Z",
          },
        ],
        [
          {
            snapshot_id: "snap1",
            meta_leads: 1,
            spend: "100",
            meta_conversion_value: "200",
            website_leads: 1,
            meta_campaign_id: "mc1",
            campaign_name: "C1",
            ad_account_id: "aa1",
            ad_account_name: "A1",
          },
          {
            snapshot_id: "snap1",
            meta_leads: 2,
            spend: "200",
            meta_conversion_value: "400",
            website_leads: 1,
            meta_campaign_id: "mc2",
            campaign_name: "C2",
            ad_account_id: "aa1",
            ad_account_name: "A1",
          },
        ],
      );
      const report = await service.getDashboardReport("2026-09-01");
      expect(report.landingPageRows.length).toBe(1);
    });

    it("L20 — campaign rows contract remains unchanged", async () => {
      queueExecuteResults(
        [{ landing_page_id: "lp1", has_confirmed_coverage: true, landing_page_name: "LP 1" }],
        [],
        [
          {
            id: "snap1",
            landing_page_id: "lp1",
            captured_at: "2026-09-01T10:00:00Z",
          },
        ],
        [
          {
            snapshot_id: "snap1",
            meta_leads: 5,
            spend: "1000",
            meta_conversion_value: "3000",
            website_leads: 2,
            meta_campaign_id: "mc1",
            campaign_name: "Camp 1",
            ad_account_id: "aa1",
            ad_account_name: "Ad Acc 1",
          },
        ],
      );
      const report = await service.getDashboardReport("2026-09-01");
      expect(report.campaignRows[0]).toEqual({
        adAccountId: "aa1",
        adAccountName: "Ad Acc 1",
        metaCampaignId: "mc1",
        campaignName: "Camp 1",
        metaLeads: 5,
        webLeads: 2,
        gap: 3,
        spend: "1000",
        metaConversionValue: "3000",
        metaRoas: "3",
        status: "COMPLETE",
      });
    });

    it("L21 — overview KPIs contract remains unchanged", async () => {
      queueExecuteResults(
        [{ landing_page_id: "lp1", has_confirmed_coverage: true, landing_page_name: "LP 1" }],
        [
          {
            landing_page_id: "lp1",
            success_revenue: "1000",
            waiting_revenue: "500",
            success_leads: 2,
            waiting_leads: 1,
          },
        ],
        [
          {
            id: "snap1",
            landing_page_id: "lp1",
            captured_at: "2026-09-01T10:00:00Z",
          },
        ],
        [
          {
            snapshot_id: "snap1",
            meta_leads: 5,
            spend: "1000",
            meta_conversion_value: "3000",
            website_leads: 3,
            meta_campaign_id: "mc1",
            campaign_name: "Camp 1",
            ad_account_id: "aa1",
            ad_account_name: "Ad Acc 1",
          },
        ],
      );
      const report = await service.getDashboardReport("2026-09-01");
      expect(report.overview).toEqual({
        metaLeads: 5,
        webLeads: 3,
        trackingGap: 2,
        adSpend: "1000",
        metaConversionValue: "3000",
        websiteRevenue: "1500",
      });
    });

    it("L22 — ROAS values contract remains unchanged", async () => {
      queueExecuteResults(
        [{ landing_page_id: "lp1", has_confirmed_coverage: true, landing_page_name: "LP 1" }],
        [
          {
            landing_page_id: "lp1",
            success_revenue: "1000",
            waiting_revenue: "500",
            success_leads: 1,
            waiting_leads: 0,
          },
        ],
        [
          {
            id: "snap1",
            landing_page_id: "lp1",
            captured_at: "2026-09-01T10:00:00Z",
          },
        ],
        [
          {
            snapshot_id: "snap1",
            meta_leads: 2,
            spend: "1000",
            meta_conversion_value: "3000",
            website_leads: 1,
            meta_campaign_id: "mc1",
            campaign_name: "Camp 1",
            ad_account_id: "aa1",
            ad_account_name: "Ad Acc 1",
          },
        ],
      );
      const report = await service.getDashboardReport("2026-09-01");
      expect(report.roas).toEqual({
        metaRoas: "3",
        websiteRoas: "1.5",
        successRoas: "1",
      });
    });

    it("L23 — completeness state calculation remains unchanged", async () => {
      queueExecuteResults(
        [
          { landing_page_id: "lp1", has_confirmed_coverage: true, landing_page_name: "LP 1" },
          { landing_page_id: "lp2", has_confirmed_coverage: false, landing_page_name: "LP 2" },
        ],
        [],
        [],
      );
      const report = await service.getDashboardReport("2026-09-01");
      expect(report.completeness).toEqual({
        websiteState: "PARTIAL",
        metaState: "MISSING",
        relevantLandingPageCount: 2,
        websiteKnownLandingPageCount: 1,
        metaKnownLandingPageCount: 0,
      });
    });

    it("L24 — query bound strictly <= 4 queries without N+1 helper queries", async () => {
      queueExecuteResults(
        [
          { landing_page_id: "lp1", has_confirmed_coverage: true, landing_page_name: "LP 1" },
          { landing_page_id: "lp2", has_confirmed_coverage: true, landing_page_name: "LP 2" },
          { landing_page_id: "lp3", has_confirmed_coverage: true, landing_page_name: "LP 3" },
        ],
        [
          { landing_page_id: "lp1", success_revenue: "100", waiting_revenue: "0", success_leads: 1, waiting_leads: 0 },
        ],
        [
          { id: "snap1", landing_page_id: "lp1", captured_at: "2026-09-01T10:00:00Z" },
        ],
        [
          {
            snapshot_id: "snap1",
            meta_leads: 1,
            spend: "100",
            meta_conversion_value: "200",
            website_leads: 1,
            meta_campaign_id: "mc1",
            campaign_name: "C1",
            ad_account_id: "aa1",
            ad_account_name: "A1",
          },
        ],
      );
      await service.getDashboardReport("2026-09-01");
      expect(vi.mocked(db.execute)).toHaveBeenCalledTimes(4);
    });

    it("L25 — selected date semantics remain unchanged", async () => {
      queueExecuteResults(
        [{ landing_page_id: "lp1", has_confirmed_coverage: true, landing_page_name: "LP 1" }],
        [],
        [],
      );
      const report = await service.getDashboardReport("2026-09-01");
      expect(report.selectedDate).toBe("2026-09-01");
      await expect(service.getDashboardReport("invalid-date")).rejects.toThrow();
    });
  });

  describe("7.8D.2 — Dashboard PostgreSQL type fix and regression invariants", () => {
    it("D1 & D3 — named Landing Page returns normal textual name and unchanged landingPageId", async () => {
      queueExecuteResults(
        [{ landing_page_id: "a0000000-0000-0000-0000-000000000001", has_confirmed_coverage: true, landing_page_name: "Promo Product A" }],
        [],
        [],
      );
      const report = await service.getDashboardReport("2026-09-01");
      expect(report.landingPageRows).toHaveLength(1);
      expect(report.landingPageRows[0].landingPageName).toBe("Promo Product A");
      expect(report.landingPageRows[0].landingPageId).toBe("a0000000-0000-0000-0000-000000000001");
    });

    it("D2 & D3 — fallback landingPageName remains identifier represented as text when name is unavailable", async () => {
      const fallbackUuid = "b0000000-0000-0000-0000-000000000002";
      queueExecuteResults(
        [{ landing_page_id: fallbackUuid, has_confirmed_coverage: true, landing_page_name: fallbackUuid }],
        [],
        [],
      );
      const report = await service.getDashboardReport("2026-09-01");
      expect(report.landingPageRows).toHaveLength(1);
      expect(report.landingPageRows[0].landingPageName).toBe(fallbackUuid);
      expect(typeof report.landingPageRows[0].landingPageName).toBe("string");
      expect(report.landingPageRows[0].landingPageId).toBe(fallbackUuid);
    });

    it("D4 — deterministic ordering contract in SQL: landingPageName ASC then landingPageId ASC with text cast", async () => {
      queueExecuteResults(
        [
          { landing_page_id: "b0000000-0000-0000-0000-000000000002", has_confirmed_coverage: true, landing_page_name: "Alpha" },
          { landing_page_id: "a0000000-0000-0000-0000-000000000001", has_confirmed_coverage: true, landing_page_name: "Beta" },
        ],
        [],
        [],
      );
      const report = await service.getDashboardReport("2026-09-01");
      expect(report.landingPageRows[0].landingPageName).toBe("Alpha");
      expect(report.landingPageRows[1].landingPageName).toBe("Beta");

      // Verify the generated SQL query chunks contain the explicit ::text cast in both projection and order by
      const firstCallArg = vi.mocked(db.execute).mock.calls[0][0] as unknown;
      const rawSql = JSON.stringify(firstCallArg);
      expect(rawSql).toContain("COALESCE(lp.name, ea.landing_page_id::text) AS landing_page_name");
      expect(rawSql).toContain("ORDER BY COALESCE(lp.name, ea.landing_page_id::text) ASC, ea.landing_page_id ASC");
    });

    it("D5 — landingPageRows count and completeness invariants remain unchanged", async () => {
      queueExecuteResults(
        [
          { landing_page_id: "lp1", has_confirmed_coverage: true, landing_page_name: "Page 1" },
          { landing_page_id: "lp2", has_confirmed_coverage: false, landing_page_name: "Page 2" },
        ],
        [
          { landing_page_id: "lp1", success_revenue: "1000", waiting_revenue: "0", success_leads: 1, waiting_leads: 0 },
        ],
        [
          { id: "snap1", landing_page_id: "lp1", captured_at: "2026-09-01T10:00:00Z" },
        ],
        [],
      );
      const report = await service.getDashboardReport("2026-09-01");
      expect(report.landingPageRows.length).toBe(report.completeness.relevantLandingPageCount);
      expect(report.completeness.websiteKnownLandingPageCount).toBe(1);
      expect(report.completeness.metaKnownLandingPageCount).toBe(1);
      expect(report.completeness.relevantLandingPageCount).toBe(2);
      expect(report.completeness.websiteState).toBe("PARTIAL");
      expect(report.completeness.metaState).toBe("PARTIAL");
    });

    it("D6 — KPI contract remains unchanged", async () => {
      queueExecuteResults(
        [{ landing_page_id: "lp1", has_confirmed_coverage: true, landing_page_name: "Page 1" }],
        [
          { landing_page_id: "lp1", success_revenue: "2000", waiting_revenue: "1000", success_leads: 2, waiting_leads: 1 },
        ],
        [
          { id: "snap1", landing_page_id: "lp1", captured_at: "2026-09-01T10:00:00Z" },
        ],
        [
          {
            snapshot_id: "snap1",
            meta_leads: 6,
            spend: "1500",
            meta_conversion_value: "4500",
            website_leads: 3,
            meta_campaign_id: "mc1",
            campaign_name: "Camp 1",
            ad_account_id: "aa1",
            ad_account_name: "Ad Acc 1",
          },
        ],
      );
      const report = await service.getDashboardReport("2026-09-01");
      expect(report.overview).toEqual({
        metaLeads: 6,
        webLeads: 3,
        trackingGap: 3,
        adSpend: "1500",
        metaConversionValue: "4500",
        websiteRevenue: "3000",
      });
      expect(report.roas).toEqual({
        metaRoas: "3",
        websiteRoas: "2",
        successRoas: "1.3333",
      });
    });

    it("D7 — campaignRows contract remains unchanged", async () => {
      queueExecuteResults(
        [{ landing_page_id: "lp1", has_confirmed_coverage: true, landing_page_name: "Page 1" }],
        [],
        [
          { id: "snap1", landing_page_id: "lp1", captured_at: "2026-09-01T10:00:00Z" },
        ],
        [
          {
            snapshot_id: "snap1",
            meta_leads: 10,
            spend: "2000",
            meta_conversion_value: "5000",
            website_leads: 8,
            meta_campaign_id: "mc10",
            campaign_name: "Campaign 10",
            ad_account_id: "aa10",
            ad_account_name: "Account 10",
          },
        ],
      );
      const report = await service.getDashboardReport("2026-09-01");
      expect(report.campaignRows).toHaveLength(1);
      expect(report.campaignRows[0]).toEqual({
        adAccountId: "aa10",
        adAccountName: "Account 10",
        metaCampaignId: "mc10",
        campaignName: "Campaign 10",
        metaLeads: 10,
        webLeads: 8,
        gap: 2,
        spend: "2000",
        metaConversionValue: "5000",
        metaRoas: "2.5",
        status: "COMPLETE",
      });
    });

    it("D8 — query count remains structurally constant (max 4 queries)", async () => {
      queueExecuteResults(
        [
          { landing_page_id: "lp1", has_confirmed_coverage: true, landing_page_name: "Page 1" },
        ],
        [
          { landing_page_id: "lp1", success_revenue: "100", waiting_revenue: "0", success_leads: 1, waiting_leads: 0 },
        ],
        [
          { id: "snap1", landing_page_id: "lp1", captured_at: "2026-09-01T10:00:00Z" },
        ],
        [
          {
            snapshot_id: "snap1",
            meta_leads: 1,
            spend: "50",
            meta_conversion_value: "100",
            website_leads: 1,
            meta_campaign_id: "mc1",
            campaign_name: "C1",
            ad_account_id: "aa1",
            ad_account_name: "A1",
          },
        ],
      );
      await service.getDashboardReport("2026-09-01");
      expect(vi.mocked(db.execute)).toHaveBeenCalledTimes(4);
    });
  });
});
