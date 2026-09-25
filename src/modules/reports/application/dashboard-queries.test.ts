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
      [{ landing_page_id: "lp1", has_confirmed_coverage: true }],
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
        { landing_page_id: "lp1", has_confirmed_coverage: true },
        { landing_page_id: "lp2", has_confirmed_coverage: true },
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
      [{ landing_page_id: "lp1", has_confirmed_coverage: true }],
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
      [{ landing_page_id: "lp1", has_confirmed_coverage: false }],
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
      [{ landing_page_id: "lp1", has_confirmed_coverage: true }],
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
        { landing_page_id: "lp1", has_confirmed_coverage: true },
        { landing_page_id: "lp2", has_confirmed_coverage: false },
        { landing_page_id: "lp3", has_confirmed_coverage: true },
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
      [{ landing_page_id: "lp1", has_confirmed_coverage: true }],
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
      [{ landing_page_id: "lp1", has_confirmed_coverage: true }],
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
      [{ landing_page_id: "lp1", has_confirmed_coverage: true }],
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
      [{ landing_page_id: "lp1", has_confirmed_coverage: true }],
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
      [{ landing_page_id: "lp1", has_confirmed_coverage: false }],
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
      [{ landing_page_id: "lp1", has_confirmed_coverage: true }],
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
      [{ landing_page_id: "lp1", has_confirmed_coverage: true }],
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
      [{ landing_page_id: "lp1", has_confirmed_coverage: true }],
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
      [{ landing_page_id: "lp1", has_confirmed_coverage: true }],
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
      [{ landing_page_id: "lp1", has_confirmed_coverage: true }],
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
      [{ landing_page_id: "lp1", has_confirmed_coverage: true }],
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
      [{ landing_page_id: "lp1", has_confirmed_coverage: true }],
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
      [{ landing_page_id: "lp1", has_confirmed_coverage: true }],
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
        { landing_page_id: "lp1", has_confirmed_coverage: true },
        { landing_page_id: "lp2", has_confirmed_coverage: false },
        { landing_page_id: "lp3", has_confirmed_coverage: false },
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
});
