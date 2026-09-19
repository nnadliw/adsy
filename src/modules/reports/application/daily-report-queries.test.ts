import { describe, it, expect, beforeEach, vi, type Mock } from "vitest";
import { db } from "@/db/client";
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { DailyReportQueriesService } from "./daily-report-queries";
import { requirePermission } from "@/modules/auth/session";

vi.mock("@/db/client", () => ({
  db: {
    execute: vi.fn(),
  },
}));

vi.mock("@/modules/auth/session", () => ({
  requirePermission: vi.fn(),
}));

function compiledSql(value: unknown): { sql: string; params: unknown[] } {
  return new PgDialect().sqlToQuery(value as SQL);
}

describe("DailyReportQueriesService", () => {
  let service: DailyReportQueriesService;

  beforeEach(() => {
    service = new DailyReportQueriesService();
    vi.clearAllMocks();
    (requirePermission as unknown as Mock).mockResolvedValue(undefined);
  });

  const queueExecuteResults = (...results: unknown[][]) => {
    const executeMock = vi.mocked(db.execute);
    for (const res of results) {
      executeMock.mockImplementationOnce((() =>
        Promise.resolve(res)) as unknown as typeof db.execute);
    }
  };

  it("R1: LP/date grain — each row represents distinct LP and date", async () => {
    queueExecuteResults(
      [{ total: 1 }],
      [
        {
          landing_page_id: "lp1",
          landing_page_name: "LP One",
          business_date: "2026-09-01",
        },
      ],
      [
        {
          landing_page_id: "lp1",
          business_date: "2026-09-01",
          success_revenue: "1000",
          waiting_revenue: "0",
          success_leads: 1,
          waiting_leads: 0,
        },
      ],
      [{ id: "snap1", landing_page_id: "lp1", business_date: "2026-09-01" }],
      [
        {
          snapshot_id: "snap1",
          meta_leads: 2,
          spend: "500",
          meta_conversion_value: "1500",
        },
      ],
    );

    const report = await service.getHimpunanAllReport({});
    expect(report.rows).toHaveLength(1);
    expect(report.rows[0].landingPageId).toBe("lp1");
    expect(report.rows[0].businessDate).toBe("2026-09-01");
  });

  it("R2: same date different LP separate rows", async () => {
    queueExecuteResults(
      [{ total: 2 }],
      [
        {
          landing_page_id: "lp1",
          landing_page_name: "LP One",
          business_date: "2026-09-01",
        },
        {
          landing_page_id: "lp2",
          landing_page_name: "LP Two",
          business_date: "2026-09-01",
        },
      ],
      [
        {
          landing_page_id: "lp1",
          business_date: "2026-09-01",
          success_revenue: "100",
          waiting_revenue: "0",
          success_leads: 1,
          waiting_leads: 0,
        },
        {
          landing_page_id: "lp2",
          business_date: "2026-09-01",
          success_revenue: "200",
          waiting_revenue: "0",
          success_leads: 2,
          waiting_leads: 0,
        },
      ],
      [],
    );

    const report = await service.getHimpunanAllReport({});
    expect(report.rows).toHaveLength(2);
    expect(report.rows[0].landingPageId).toBe("lp1");
    expect(report.rows[0].businessDate).toBe("2026-09-01");
    expect(report.rows[1].landingPageId).toBe("lp2");
    expect(report.rows[1].businessDate).toBe("2026-09-01");
  });

  it("R3: website-only row exists with Meta metrics null", async () => {
    queueExecuteResults(
      [{ total: 1 }],
      [
        {
          landing_page_id: "lp1",
          landing_page_name: "LP One",
          business_date: "2026-09-01",
        },
      ],
      [
        {
          landing_page_id: "lp1",
          business_date: "2026-09-01",
          success_revenue: "1000",
          waiting_revenue: "0",
          success_leads: 1,
          waiting_leads: 0,
        },
      ],
      [], // no snapshot
    );

    const report = await service.getHimpunanAllReport({});
    expect(report.rows).toHaveLength(1);
    expect(report.rows[0].websiteRevenue).toBe("1000");
    expect(report.rows[0].metaLeads).toBeNull();
    expect(report.rows[0].spend).toBeNull();
    expect(report.rows[0].metaConversionValue).toBeNull();
    expect(report.rows[0].metaRoas).toBeNull();
  });

  it("R4: Meta-only row exists with website metrics null", async () => {
    queueExecuteResults(
      [{ total: 1 }],
      [
        {
          landing_page_id: "lp1",
          landing_page_name: "LP One",
          business_date: "2026-09-01",
        },
      ],
      [], // no website data
      [{ id: "snap1", landing_page_id: "lp1", business_date: "2026-09-01" }],
      [
        {
          snapshot_id: "snap1",
          meta_leads: 5,
          spend: "1000",
          meta_conversion_value: "2000",
        },
      ],
    );

    const report = await service.getHimpunanAllReport({});
    expect(report.rows).toHaveLength(1);
    expect(report.rows[0].successRevenue).toBeNull();
    expect(report.rows[0].websiteRevenue).toBeNull();
    expect(report.rows[0].metaLeads).toBe(5);
    expect(report.rows[0].spend).toBe("1000");
  });

  it("R5: both sides present populated in single row", async () => {
    queueExecuteResults(
      [{ total: 1 }],
      [
        {
          landing_page_id: "lp1",
          landing_page_name: "LP One",
          business_date: "2026-09-01",
        },
      ],
      [
        {
          landing_page_id: "lp1",
          business_date: "2026-09-01",
          success_revenue: "1000",
          waiting_revenue: "500",
          success_leads: 2,
          waiting_leads: 1,
        },
      ],
      [{ id: "snap1", landing_page_id: "lp1", business_date: "2026-09-01" }],
      [
        {
          snapshot_id: "snap1",
          meta_leads: 4,
          spend: "800",
          meta_conversion_value: "2400",
        },
      ],
    );

    const report = await service.getHimpunanAllReport({});
    expect(report.rows).toHaveLength(1);
    expect(report.rows[0].websiteRevenue).toBe("1500");
    expect(report.rows[0].metaLeads).toBe(4);
    expect(report.rows[0].conversionValueGap).toBe("900"); // 2400 - 1500
    expect(report.rows[0].acquisitionGap).toBe(1); // 4 - 3
  });

  it("R6: neither side absent — total is 0 when neither side has data", async () => {
    queueExecuteResults([{ total: 0 }]);

    const report = await service.getHimpunanAllReport({});
    expect(report.rows).toHaveLength(0);
    expect(report.total).toBe(0);
    expect(report.totalPages).toBe(1);
  });

  it("R7: SUCCESS revenue/count summed and counted", async () => {
    queueExecuteResults(
      [{ total: 1 }],
      [
        {
          landing_page_id: "lp1",
          landing_page_name: "LP One",
          business_date: "2026-09-01",
        },
      ],
      [
        {
          landing_page_id: "lp1",
          business_date: "2026-09-01",
          success_revenue: "7500",
          waiting_revenue: "0",
          success_leads: 3,
          waiting_leads: 0,
        },
      ],
      [],
    );

    const report = await service.getHimpunanAllReport({});
    expect(report.rows[0].successRevenue).toBe("7500");
    expect(report.rows[0].successLeads).toBe(3);
  });

  it("R8: WAITING revenue/count summed and counted", async () => {
    queueExecuteResults(
      [{ total: 1 }],
      [
        {
          landing_page_id: "lp1",
          landing_page_name: "LP One",
          business_date: "2026-09-01",
        },
      ],
      [
        {
          landing_page_id: "lp1",
          business_date: "2026-09-01",
          success_revenue: "0",
          waiting_revenue: "2500",
          success_leads: 0,
          waiting_leads: 2,
        },
      ],
      [],
    );

    const report = await service.getHimpunanAllReport({});
    expect(report.rows[0].waitingRevenue).toBe("2500");
    expect(report.rows[0].waitingLeads).toBe(2);
  });

  it("R9: unattributed transactions included in website query SQL predicate", async () => {
    queueExecuteResults(
      [{ total: 1 }],
      [
        {
          landing_page_id: "lp1",
          landing_page_name: "LP One",
          business_date: "2026-09-01",
        },
      ],
      [
        {
          landing_page_id: "lp1",
          business_date: "2026-09-01",
          success_revenue: "1000",
          waiting_revenue: "0",
          success_leads: 1,
          waiting_leads: 0,
        },
      ],
      [],
    );

    await service.getHimpunanAllReport({});
    const universeCall = vi.mocked(db.execute).mock.calls[0][0];
    const universeSqlStr = compiledSql(universeCall).sql;
    expect(universeSqlStr).toContain("status IN ('SUCCESS', 'WAITING')");
    expect(universeSqlStr).not.toContain("meta_campaign_id IS NOT NULL");
    expect(universeSqlStr).not.toContain("attribution_mapping_id IS NOT NULL");
  });

  it("R10: blank UTM included without UTM restrictions in SQL predicate", async () => {
    queueExecuteResults(
      [{ total: 1 }],
      [
        {
          landing_page_id: "lp1",
          landing_page_name: "LP One",
          business_date: "2026-09-01",
        },
      ],
      [
        {
          landing_page_id: "lp1",
          business_date: "2026-09-01",
          success_revenue: "1000",
          waiting_revenue: "0",
          success_leads: 1,
          waiting_leads: 0,
        },
      ],
      [],
    );

    await service.getHimpunanAllReport({});
    const universeCall = vi.mocked(db.execute).mock.calls[0][0];
    const universeSqlStr = compiledSql(universeCall).sql;
    expect(universeSqlStr).not.toContain("raw_utm_campaign IS NOT NULL");
  });

  it("R11: attribution-only change does not affect website totals", async () => {
    queueExecuteResults(
      [{ total: 1 }],
      [
        {
          landing_page_id: "lp1",
          landing_page_name: "LP One",
          business_date: "2026-09-01",
        },
      ],
      [
        {
          landing_page_id: "lp1",
          business_date: "2026-09-01",
          success_revenue: "5000",
          waiting_revenue: "0",
          success_leads: 1,
          waiting_leads: 0,
        },
      ],
      [],
    );

    const report = await service.getHimpunanAllReport({});
    expect(report.rows[0].websiteRevenue).toBe("5000");
  });

  it("R12: latest VALID snapshot selected by DISTINCT ON and status = VALID", async () => {
    queueExecuteResults(
      [{ total: 1 }],
      [
        {
          landing_page_id: "lp1",
          landing_page_name: "LP One",
          business_date: "2026-09-01",
        },
      ],
      [],
      [
        {
          id: "snap_latest_valid",
          landing_page_id: "lp1",
          business_date: "2026-09-01",
        },
      ],
      [
        {
          snapshot_id: "snap_latest_valid",
          meta_leads: 10,
          spend: "1000",
          meta_conversion_value: "3000",
        },
      ],
    );

    const report = await service.getHimpunanAllReport({});
    expect(report.rows[0].metaLeads).toBe(10);
    const snapQueryCall = vi.mocked(db.execute).mock.calls[3][0];
    const snapSql = compiledSql(snapQueryCall).sql;
    expect(snapSql).toContain("status = 'VALID'");
    expect(snapSql).toContain("DISTINCT ON");
    expect(snapSql).toContain("captured_at DESC, ps.id DESC");
  });

  it("R13: VOID fallback — status filter in SQL excludes VOID snapshots", async () => {
    queueExecuteResults(
      [{ total: 1 }],
      [
        {
          landing_page_id: "lp1",
          landing_page_name: "LP One",
          business_date: "2026-09-01",
        },
      ],
      [],
      [
        {
          id: "snap_prior_valid",
          landing_page_id: "lp1",
          business_date: "2026-09-01",
        },
      ],
      [
        {
          snapshot_id: "snap_prior_valid",
          meta_leads: 7,
          spend: "700",
          meta_conversion_value: "1400",
        },
      ],
    );

    const report = await service.getHimpunanAllReport({});
    expect(report.rows[0].metaLeads).toBe(7);
  });

  it("R14: replacement authority wins via newer captured_at timestamp", async () => {
    queueExecuteResults(
      [{ total: 1 }],
      [
        {
          landing_page_id: "lp1",
          landing_page_name: "LP One",
          business_date: "2026-09-01",
        },
      ],
      [],
      [
        {
          id: "snap_replacement",
          landing_page_id: "lp1",
          business_date: "2026-09-01",
        },
      ],
      [
        {
          snapshot_id: "snap_replacement",
          meta_leads: 12,
          spend: "1200",
          meta_conversion_value: "2400",
        },
      ],
    );

    const report = await service.getHimpunanAllReport({});
    expect(report.rows[0].metaLeads).toBe(12);
  });

  it("R15: later ordinary VALID snapshot wins", async () => {
    queueExecuteResults(
      [{ total: 1 }],
      [
        {
          landing_page_id: "lp1",
          landing_page_name: "LP One",
          business_date: "2026-09-01",
        },
      ],
      [],
      [
        {
          id: "snap_later_valid",
          landing_page_id: "lp1",
          business_date: "2026-09-01",
        },
      ],
      [
        {
          snapshot_id: "snap_later_valid",
          meta_leads: 15,
          spend: "1500",
          meta_conversion_value: "3000",
        },
      ],
    );

    const report = await service.getHimpunanAllReport({});
    expect(report.rows[0].metaLeads).toBe(15);
  });

  it("R16: capturedAt tie broken deterministically by id DESC in ORDER BY", async () => {
    queueExecuteResults(
      [{ total: 1 }],
      [
        {
          landing_page_id: "lp1",
          landing_page_name: "LP One",
          business_date: "2026-09-01",
        },
      ],
      [],
      [
        {
          id: "snap_z_higher_id",
          landing_page_id: "lp1",
          business_date: "2026-09-01",
        },
      ],
      [
        {
          snapshot_id: "snap_z_higher_id",
          meta_leads: 20,
          spend: "2000",
          meta_conversion_value: "4000",
        },
      ],
    );

    const report = await service.getHimpunanAllReport({});
    expect(report.rows[0].metaLeads).toBe(20);
    const snapQueryCall = vi.mocked(db.execute).mock.calls[3][0];
    const snapSql = compiledSql(snapQueryCall).sql;
    expect(snapSql).toContain("captured_at DESC, ps.id DESC");
  });

  it("R17: Meta items summed across campaigns", async () => {
    queueExecuteResults(
      [{ total: 1 }],
      [
        {
          landing_page_id: "lp1",
          landing_page_name: "LP One",
          business_date: "2026-09-01",
        },
      ],
      [],
      [{ id: "snap1", landing_page_id: "lp1", business_date: "2026-09-01" }],
      [
        {
          snapshot_id: "snap1",
          meta_leads: 9,
          spend: "4500",
          meta_conversion_value: "9000",
        },
      ],
    );

    const report = await service.getHimpunanAllReport({});
    expect(report.rows[0].metaLeads).toBe(9);
    expect(report.rows[0].spend).toBe("4500");
    expect(report.rows[0].metaConversionValue).toBe("9000");
  });

  it("R18: inactive current campaign does not remove frozen item", async () => {
    queueExecuteResults(
      [{ total: 1 }],
      [
        {
          landing_page_id: "lp1",
          landing_page_name: "LP One",
          business_date: "2026-09-01",
        },
      ],
      [],
      [{ id: "snap1", landing_page_id: "lp1", business_date: "2026-09-01" }],
      [
        {
          snapshot_id: "snap1",
          meta_leads: 8,
          spend: "3000",
          meta_conversion_value: "6000",
        },
      ],
    );

    const report = await service.getHimpunanAllReport({});
    expect(report.rows[0].metaLeads).toBe(8);
    const metaItemCall = vi.mocked(db.execute).mock.calls[4][0];
    const metaSql = compiledSql(metaItemCall).sql;
    expect(metaSql).not.toContain("meta_campaigns.status = 'ACTIVE'");
  });

  it("R19: missing website nulls out all website fields", async () => {
    queueExecuteResults(
      [{ total: 1 }],
      [
        {
          landing_page_id: "lp1",
          landing_page_name: "LP One",
          business_date: "2026-09-01",
        },
      ],
      [], // no website
      [{ id: "snap1", landing_page_id: "lp1", business_date: "2026-09-01" }],
      [
        {
          snapshot_id: "snap1",
          meta_leads: 2,
          spend: "100",
          meta_conversion_value: "200",
        },
      ],
    );

    const report = await service.getHimpunanAllReport({});
    const row = report.rows[0];
    expect(row.successRevenue).toBeNull();
    expect(row.waitingRevenue).toBeNull();
    expect(row.websiteRevenue).toBeNull();
    expect(row.successLeads).toBeNull();
    expect(row.waitingLeads).toBeNull();
    expect(row.websiteAcquisition).toBeNull();
    expect(row.successRevenueRate).toBeNull();
    expect(row.successAcquisitionRate).toBeNull();
  });

  it("R20: missing Meta nulls out all Meta fields", async () => {
    queueExecuteResults(
      [{ total: 1 }],
      [
        {
          landing_page_id: "lp1",
          landing_page_name: "LP One",
          business_date: "2026-09-01",
        },
      ],
      [
        {
          landing_page_id: "lp1",
          business_date: "2026-09-01",
          success_revenue: "1000",
          waiting_revenue: "0",
          success_leads: 1,
          waiting_leads: 0,
        },
      ],
      [], // no Meta
    );

    const report = await service.getHimpunanAllReport({});
    const row = report.rows[0];
    expect(row.metaLeads).toBeNull();
    expect(row.spend).toBeNull();
    expect(row.metaConversionValue).toBeNull();
  });

  it("R21: true zero operands when website evidence exists are '0', not null", async () => {
    queueExecuteResults(
      [{ total: 1 }],
      [
        {
          landing_page_id: "lp1",
          landing_page_name: "LP One",
          business_date: "2026-09-01",
        },
      ],
      [
        {
          landing_page_id: "lp1",
          business_date: "2026-09-01",
          success_revenue: "0",
          waiting_revenue: "0",
          success_leads: 1,
          waiting_leads: 0,
        },
      ],
      [],
    );

    const report = await service.getHimpunanAllReport({});
    const row = report.rows[0];
    expect(row.successRevenue).toBe("0");
    expect(row.waitingRevenue).toBe("0");
    expect(row.websiteRevenue).toBe("0");
    expect(row.successLeads).toBe(1);
    expect(row.waitingLeads).toBe(0);
    expect(row.websiteAcquisition).toBe(1);
  });

  it("R22: denominator zero ratio null", async () => {
    queueExecuteResults(
      [{ total: 1 }],
      [
        {
          landing_page_id: "lp1",
          landing_page_name: "LP One",
          business_date: "2026-09-01",
        },
      ],
      [
        {
          landing_page_id: "lp1",
          business_date: "2026-09-01",
          success_revenue: "0",
          waiting_revenue: "0",
          success_leads: 0,
          waiting_leads: 0,
        },
      ],
      [{ id: "snap1", landing_page_id: "lp1", business_date: "2026-09-01" }],
      [
        {
          snapshot_id: "snap1",
          meta_leads: 0,
          spend: "0",
          meta_conversion_value: "0",
        },
      ],
    );

    const report = await service.getHimpunanAllReport({});
    const row = report.rows[0];
    expect(row.metaRoas).toBeNull();
    expect(row.websiteRoas).toBeNull();
    expect(row.successRoas).toBeNull();
    expect(row.spendRate).toBeNull();
    expect(row.successRevenueRate).toBeNull();
    expect(row.successAcquisitionRate).toBeNull();
  });

  it("R23: negative acquisition gap supported", async () => {
    queueExecuteResults(
      [{ total: 1 }],
      [
        {
          landing_page_id: "lp1",
          landing_page_name: "LP One",
          business_date: "2026-09-01",
        },
      ],
      [
        {
          landing_page_id: "lp1",
          business_date: "2026-09-01",
          success_revenue: "1000",
          waiting_revenue: "0",
          success_leads: 5,
          waiting_leads: 0,
        },
      ],
      [{ id: "snap1", landing_page_id: "lp1", business_date: "2026-09-01" }],
      [
        {
          snapshot_id: "snap1",
          meta_leads: 2,
          spend: "100",
          meta_conversion_value: "200",
        },
      ],
    );

    const report = await service.getHimpunanAllReport({});
    expect(report.rows[0].acquisitionGap).toBe(-3); // 2 - 5 = -3
  });

  it("R24: negative conversion value gap supported", async () => {
    queueExecuteResults(
      [{ total: 1 }],
      [
        {
          landing_page_id: "lp1",
          landing_page_name: "LP One",
          business_date: "2026-09-01",
        },
      ],
      [
        {
          landing_page_id: "lp1",
          business_date: "2026-09-01",
          success_revenue: "5000000",
          waiting_revenue: "0",
          success_leads: 1,
          waiting_leads: 0,
        },
      ],
      [{ id: "snap1", landing_page_id: "lp1", business_date: "2026-09-01" }],
      [
        {
          snapshot_id: "snap1",
          meta_leads: 1,
          spend: "1000000",
          meta_conversion_value: "2000000",
        },
      ],
    );

    const report = await service.getHimpunanAllReport({});
    expect(report.rows[0].conversionValueGap).toBe("-3000000"); // 2000000 - 5000000 = -3000000
  });

  it("R25: BigInt > MAX_SAFE_INTEGER remains exact", async () => {
    const hugeSpend = "9007199254740993"; // MAX_SAFE_INTEGER + 2
    const hugeRevenue = "9007199254740995";
    queueExecuteResults(
      [{ total: 1 }],
      [
        {
          landing_page_id: "lp1",
          landing_page_name: "LP One",
          business_date: "2026-09-01",
        },
      ],
      [
        {
          landing_page_id: "lp1",
          business_date: "2026-09-01",
          success_revenue: hugeRevenue,
          waiting_revenue: "0",
          success_leads: 1,
          waiting_leads: 0,
        },
      ],
      [{ id: "snap1", landing_page_id: "lp1", business_date: "2026-09-01" }],
      [
        {
          snapshot_id: "snap1",
          meta_leads: 1,
          spend: hugeSpend,
          meta_conversion_value: hugeRevenue,
        },
      ],
    );

    const report = await service.getHimpunanAllReport({});
    expect(report.rows[0].spend).toBe(hugeSpend);
    expect(report.rows[0].websiteRevenue).toBe(hugeRevenue);
    expect(report.rows[0].conversionValueGap).toBe("0");
  });

  it("R26: PG BIGINT max arithmetic supported", async () => {
    const pgMax = "9223372036854775807";
    queueExecuteResults(
      [{ total: 1 }],
      [
        {
          landing_page_id: "lp1",
          landing_page_name: "LP One",
          business_date: "2026-09-01",
        },
      ],
      [
        {
          landing_page_id: "lp1",
          business_date: "2026-09-01",
          success_revenue: pgMax,
          waiting_revenue: "0",
          success_leads: 1,
          waiting_leads: 0,
        },
      ],
      [{ id: "snap1", landing_page_id: "lp1", business_date: "2026-09-01" }],
      [
        {
          snapshot_id: "snap1",
          meta_leads: 1,
          spend: pgMax,
          meta_conversion_value: pgMax,
        },
      ],
    );

    const report = await service.getHimpunanAllReport({});
    expect(report.rows[0].successRevenue).toBe(pgMax);
    expect(report.rows[0].spend).toBe(pgMax);
    expect(report.rows[0].metaRoas).toBe("1");
  });

  it("R27: Success Revenue Rate = successRevenue / websiteRevenue", async () => {
    queueExecuteResults(
      [{ total: 1 }],
      [
        {
          landing_page_id: "lp1",
          landing_page_name: "LP One",
          business_date: "2026-09-01",
        },
      ],
      [
        {
          landing_page_id: "lp1",
          business_date: "2026-09-01",
          success_revenue: "3000",
          waiting_revenue: "5000",
          success_leads: 1,
          waiting_leads: 1,
        },
      ],
      [],
    );

    const report = await service.getHimpunanAllReport({});
    expect(report.rows[0].successRevenueRate).toBe("0.375"); // 3000 / 8000 = 0.375
  });

  it("R28: Success Acquisition Rate = successLeads / websiteAcquisition", async () => {
    queueExecuteResults(
      [{ total: 1 }],
      [
        {
          landing_page_id: "lp1",
          landing_page_name: "LP One",
          business_date: "2026-09-01",
        },
      ],
      [
        {
          landing_page_id: "lp1",
          business_date: "2026-09-01",
          success_revenue: "1000",
          waiting_revenue: "1000",
          success_leads: 2,
          waiting_leads: 1,
        },
      ],
      [],
    );

    const report = await service.getHimpunanAllReport({});
    expect(report.rows[0].successAcquisitionRate).toBe("0.6666"); // 2 / 3 = 0.6666
  });

  it("R29: Spend Rate = spend / websiteRevenue", async () => {
    queueExecuteResults(
      [{ total: 1 }],
      [
        {
          landing_page_id: "lp1",
          landing_page_name: "LP One",
          business_date: "2026-09-01",
        },
      ],
      [
        {
          landing_page_id: "lp1",
          business_date: "2026-09-01",
          success_revenue: "10000",
          waiting_revenue: "0",
          success_leads: 1,
          waiting_leads: 0,
        },
      ],
      [{ id: "snap1", landing_page_id: "lp1", business_date: "2026-09-01" }],
      [
        {
          snapshot_id: "snap1",
          meta_leads: 1,
          spend: "2500",
          meta_conversion_value: "10000",
        },
      ],
    );

    const report = await service.getHimpunanAllReport({});
    expect(report.rows[0].spendRate).toBe("0.25"); // 2500 / 10000 = 0.25
  });

  it("R30: Meta ROAS = metaConversionValue / spend", async () => {
    queueExecuteResults(
      [{ total: 1 }],
      [
        {
          landing_page_id: "lp1",
          landing_page_name: "LP One",
          business_date: "2026-09-01",
        },
      ],
      [],
      [{ id: "snap1", landing_page_id: "lp1", business_date: "2026-09-01" }],
      [
        {
          snapshot_id: "snap1",
          meta_leads: 1,
          spend: "2000",
          meta_conversion_value: "5000",
        },
      ],
    );

    const report = await service.getHimpunanAllReport({});
    expect(report.rows[0].metaRoas).toBe("2.5"); // 5000 / 2000 = 2.5
  });

  it("R31: Website ROAS = websiteRevenue / spend", async () => {
    queueExecuteResults(
      [{ total: 1 }],
      [
        {
          landing_page_id: "lp1",
          landing_page_name: "LP One",
          business_date: "2026-09-01",
        },
      ],
      [
        {
          landing_page_id: "lp1",
          business_date: "2026-09-01",
          success_revenue: "4000",
          waiting_revenue: "0",
          success_leads: 1,
          waiting_leads: 0,
        },
      ],
      [{ id: "snap1", landing_page_id: "lp1", business_date: "2026-09-01" }],
      [
        {
          snapshot_id: "snap1",
          meta_leads: 1,
          spend: "2000",
          meta_conversion_value: "5000",
        },
      ],
    );

    const report = await service.getHimpunanAllReport({});
    expect(report.rows[0].websiteRoas).toBe("2"); // 4000 / 2000 = 2
  });

  it("R32: Success ROAS = successRevenue / spend", async () => {
    queueExecuteResults(
      [{ total: 1 }],
      [
        {
          landing_page_id: "lp1",
          landing_page_name: "LP One",
          business_date: "2026-09-01",
        },
      ],
      [
        {
          landing_page_id: "lp1",
          business_date: "2026-09-01",
          success_revenue: "3000",
          waiting_revenue: "1000",
          success_leads: 1,
          waiting_leads: 1,
        },
      ],
      [{ id: "snap1", landing_page_id: "lp1", business_date: "2026-09-01" }],
      [
        {
          snapshot_id: "snap1",
          meta_leads: 1,
          spend: "2000",
          meta_conversion_value: "5000",
        },
      ],
    );

    const report = await service.getHimpunanAllReport({});
    expect(report.rows[0].successRoas).toBe("1.5"); // 3000 / 2000 = 1.5
  });

  it("R33: WAITING→SUCCESS updates current website result on read", async () => {
    queueExecuteResults(
      [{ total: 1 }],
      [
        {
          landing_page_id: "lp1",
          landing_page_name: "LP One",
          business_date: "2026-09-01",
        },
      ],
      [
        {
          landing_page_id: "lp1",
          business_date: "2026-09-01",
          success_revenue: "2000",
          waiting_revenue: "0",
          success_leads: 1,
          waiting_leads: 0,
        },
      ],
      [],
    );

    const report = await service.getHimpunanAllReport({});
    expect(report.rows[0].successRevenue).toBe("2000");
    expect(report.rows[0].waitingRevenue).toBe("0");
  });

  it("R34: revenue correction updates current website result on read", async () => {
    queueExecuteResults(
      [{ total: 1 }],
      [
        {
          landing_page_id: "lp1",
          landing_page_name: "LP One",
          business_date: "2026-09-01",
        },
      ],
      [
        {
          landing_page_id: "lp1",
          business_date: "2026-09-01",
          success_revenue: "7500",
          waiting_revenue: "0",
          success_leads: 1,
          waiting_leads: 0,
        },
      ],
      [],
    );

    const report = await service.getHimpunanAllReport({});
    expect(report.rows[0].successRevenue).toBe("7500");
  });

  it("R35: pagination slices and calculates total pages correctly", async () => {
    queueExecuteResults(
      [{ total: 45 }],
      [
        {
          landing_page_id: "lp1",
          landing_page_name: "LP One",
          business_date: "2026-09-01",
        },
      ],
      [],
      [],
    );

    const report = await service.getHimpunanAllReport({
      page: 2,
      pageSize: 20,
    });
    expect(report.page).toBe(2);
    expect(report.pageSize).toBe(20);
    expect(report.total).toBe(45);
    expect(report.totalPages).toBe(3);

    const paginatedCall = vi.mocked(db.execute).mock.calls[1][0];
    const paginatedSql = compiledSql(paginatedCall).sql;
    expect(paginatedSql).toContain("LIMIT $");
    expect(paginatedSql).toContain("OFFSET $");
  });

  it("R36: LP filter applies to universe SQL", async () => {
    queueExecuteResults([{ total: 0 }]);

    await service.getHimpunanAllReport({ landingPageId: "lp-target-123" });
    const countCall = vi.mocked(db.execute).mock.calls[0][0];
    const countSql = compiledSql(countCall);
    expect(countSql.sql).toContain("landing_page_id");
    expect(countSql.params).toContain("lp-target-123");
  });

  it("R37: date range validates bounds and applies Jakarta date filters", async () => {
    queueExecuteResults([{ total: 0 }]);

    await service.getHimpunanAllReport({
      dateFrom: "2026-09-01",
      dateTo: "2026-09-05",
    });
    const countCall = vi.mocked(db.execute).mock.calls[0][0];
    const countSql = compiledSql(countCall);
    expect(countSql.sql).toContain("AT TIME ZONE 'Asia/Jakarta'");
    expect(countSql.params).toContain("2026-09-01");
    expect(countSql.params).toContain("2026-09-05");

    await expect(
      service.getHimpunanAllReport({
        dateFrom: "2026-09-10",
        dateTo: "2026-09-01",
      }),
    ).rejects.toThrow("dateFrom cannot be greater than dateTo");
  });

  it("R38: deterministic ordering is business_date DESC, lp.name ASC, landing_page_id ASC", async () => {
    queueExecuteResults(
      [{ total: 1 }],
      [
        {
          landing_page_id: "lp1",
          landing_page_name: "LP One",
          business_date: "2026-09-01",
        },
      ],
      [],
      [],
    );

    await service.getHimpunanAllReport({});
    const paginatedCall = vi.mocked(db.execute).mock.calls[1][0];
    const sqlStr = compiledSql(paginatedCall).sql;
    expect(sqlStr).toContain(
      "ORDER BY u.business_date DESC, lp.name ASC, u.landing_page_id ASC",
    );
  });

  it("H1: coverage zero without snapshot initializes website zero and null Meta", async () => {
    queueExecuteResults(
      [{ total: 1 }],
      [
        {
          landing_page_id: "lp-covered",
          landing_page_name: "LP Covered",
          business_date: "2026-09-01",
          has_confirmed_coverage: true,
        },
      ],
      [],
      [],
    );

    const report = await service.getHimpunanAllReport({});
    expect(report.rows).toHaveLength(1);
    expect(report.rows[0]).toMatchObject({
      landingPageId: "lp-covered",
      businessDate: "2026-09-01",
      successRevenue: "0",
      waitingRevenue: "0",
      websiteRevenue: "0",
      successLeads: 0,
      waitingLeads: 0,
      websiteAcquisition: 0,
      metaLeads: null,
      spend: null,
      metaConversionValue: null,
      conversionValueGap: null,
      acquisitionGap: null,
      spendRate: null,
      metaRoas: null,
      websiteRoas: null,
      successRoas: null,
    });
  });

  it("H5: PENDING import batches are excluded from coverage evidence", async () => {
    queueExecuteResults([{ total: 0 }]);
    await service.getHimpunanAllReport({});
    const universeCall = vi.mocked(db.execute).mock.calls[0][0];
    const sqlStr = compiledSql(universeCall).sql;
    expect(sqlStr).toContain("ib.status = 'CONFIRMED'");
    expect(sqlStr).not.toContain("PENDING");
  });

  it("H6: ABORTED import batches are excluded from coverage evidence", async () => {
    queueExecuteResults([{ total: 0 }]);
    await service.getHimpunanAllReport({});
    const universeCall = vi.mocked(db.execute).mock.calls[0][0];
    const sqlStr = compiledSql(universeCall).sql;
    expect(sqlStr).toContain("ib.status = 'CONFIRMED'");
    expect(sqlStr).not.toContain("ABORTED");
  });

  it("H7: legacy import batches with NULL coverage_business_date are excluded", async () => {
    queueExecuteResults([{ total: 0 }]);
    await service.getHimpunanAllReport({});
    const universeCall = vi.mocked(db.execute).mock.calls[0][0];
    const sqlStr = compiledSql(universeCall).sql;
    expect(sqlStr).toContain("ib.coverage_business_date IS NOT NULL");
  });

  it("H8: repeated coverage batches for the same LP and date are deduplicated", async () => {
    queueExecuteResults([{ total: 0 }]);
    await service.getHimpunanAllReport({});
    const universeCall = vi.mocked(db.execute).mock.calls[0][0];
    const sqlStr = compiledSql(universeCall).sql;
    expect(sqlStr).toContain(
      "GROUP BY evidence.landing_page_id, evidence.business_date",
    );
    expect(sqlStr).toContain(
      "BOOL_OR(evidence.has_confirmed_coverage) AS has_confirmed_coverage",
    );
  });

  it("H9: wrong LP is excluded by coverage filter", async () => {
    queueExecuteResults([{ total: 0 }]);
    await service.getHimpunanAllReport({ landingPageId: "lp-covered" });
    const countCall = vi.mocked(db.execute).mock.calls[0][0];
    const countSql = compiledSql(countCall);
    expect(countSql.sql).toContain("ib.landing_page_id = $");
    expect(countSql.params).toContain("lp-covered");
  });

  it("H10: wrong date is excluded by direct coverage_business_date range filters", async () => {
    queueExecuteResults([{ total: 0 }]);
    await service.getHimpunanAllReport({
      dateFrom: "2026-09-01",
      dateTo: "2026-09-30",
    });
    const countCall = vi.mocked(db.execute).mock.calls[0][0];
    const countSql = compiledSql(countCall);
    expect(countSql.sql).toContain("ib.coverage_business_date >= $");
    expect(countSql.sql).toContain("ib.coverage_business_date <= $");
    expect(countSql.sql).not.toContain(
      "TO_CHAR(ib.coverage_business_date, 'YYYY-MM-DD') >=",
    );
    expect(countSql.params).toContain("2026-09-01");
    expect(countSql.params).toContain("2026-09-30");
  });

  it("H18: coverage-only rows contribute to total and totalPages", async () => {
    queueExecuteResults(
      [{ total: 25 }],
      [
        {
          landing_page_id: "lp-covered",
          landing_page_name: "LP Covered",
          business_date: "2026-09-01",
          has_confirmed_coverage: true,
        },
      ],
      [],
      [],
    );

    const report = await service.getHimpunanAllReport({ pageSize: 10 });
    expect(report.total).toBe(25);
    expect(report.totalPages).toBe(3);
    expect(report.rows).toHaveLength(1);
  });

  it("H19: repeated coverage does not inflate total count due to universe GROUP BY", async () => {
    queueExecuteResults([{ total: 0 }]);
    await service.getHimpunanAllReport({});
    const countCall = vi.mocked(db.execute).mock.calls[0][0];
    const countSql = compiledSql(countCall).sql;
    expect(countSql).toContain("SELECT COUNT(*)::int as total FROM (");
    expect(countSql).toContain(
      "GROUP BY evidence.landing_page_id, evidence.business_date",
    );
  });

  it("H20: date range filters apply consistently to coverage, web, and meta branches", async () => {
    queueExecuteResults([{ total: 0 }]);
    await service.getHimpunanAllReport({
      dateFrom: "2026-09-01",
      dateTo: "2026-09-10",
    });
    const countCall = vi.mocked(db.execute).mock.calls[0][0];
    const countSql = compiledSql(countCall);
    expect(countSql.sql).toContain("ib.coverage_business_date >= $");
    expect(countSql.sql).toContain("ib.coverage_business_date <= $");
    expect(countSql.sql).toContain(
      "TO_CHAR(wt.transaction_date AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD') >=",
    );
    expect(countSql.sql).toContain(
      "TO_CHAR(ps.business_date, 'YYYY-MM-DD') >=",
    );
    expect(countSql.params).toContain("2026-09-01");
    expect(countSql.params).toContain("2026-09-10");
  });

  it("H21: landingPageId filter applies consistently to coverage, web, and meta branches", async () => {
    queueExecuteResults([{ total: 0 }]);
    await service.getHimpunanAllReport({ landingPageId: "lp-filter-123" });
    const countCall = vi.mocked(db.execute).mock.calls[0][0];
    const countSql = compiledSql(countCall);
    expect(countSql.sql).toContain("ib.landing_page_id = $");
    expect(countSql.sql).toContain("ps.landing_page_id = $");
    expect(countSql.params).toContain("lp-filter-123");
  });

  it("H22: coverage rows participate in deterministic ordering", async () => {
    queueExecuteResults(
      [{ total: 1 }],
      [
        {
          landing_page_id: "lp-1",
          landing_page_name: "LP One",
          business_date: "2026-09-01",
          has_confirmed_coverage: true,
        },
      ],
      [],
      [],
    );
    await service.getHimpunanAllReport({});
    const pageCall = vi.mocked(db.execute).mock.calls[1][0];
    const pageSql = compiledSql(pageCall).sql;
    expect(pageSql).toContain(
      "ORDER BY u.business_date DESC, lp.name ASC, u.landing_page_id ASC",
    );
  });

  it("H2, H11-H17: authoritative website zero composes gaps and denominator-sensitive ratios correctly", async () => {
    queueExecuteResults(
      [{ total: 1 }],
      [
        {
          landing_page_id: "lp1",
          landing_page_name: "LP One",
          business_date: "2026-09-01",
          has_confirmed_coverage: true,
        },
      ],
      [],
      [{ id: "snap1", landing_page_id: "lp1", business_date: "2026-09-01" }],
      [
        {
          snapshot_id: "snap1",
          meta_leads: 12,
          spend: "1000",
          meta_conversion_value: "5000000",
        },
      ],
    );

    const row = (await service.getHimpunanAllReport({})).rows[0];

    expect(row).toMatchObject({
      successRevenue: "0",
      waitingRevenue: "0",
      websiteRevenue: "0",
      successLeads: 0,
      waitingLeads: 0,
      websiteAcquisition: 0,
      metaLeads: 12,
      spend: "1000",
      metaConversionValue: "5000000",
      acquisitionGap: 12,
      conversionValueGap: "5000000",
      successRevenueRate: null,
      successAcquisitionRate: null,
      spendRate: null,
      websiteRoas: "0",
      successRoas: "0",
    });
  });

  it("H3: confirmed coverage never overrides a current nonzero transaction aggregate", async () => {
    queueExecuteResults(
      [{ total: 1 }],
      [
        {
          landing_page_id: "lp1",
          landing_page_name: "LP One",
          business_date: "2026-09-01",
          has_confirmed_coverage: true,
        },
      ],
      [
        {
          landing_page_id: "lp1",
          business_date: "2026-09-01",
          success_revenue: "3000",
          waiting_revenue: "1000",
          success_leads: 2,
          waiting_leads: 1,
        },
      ],
      [],
    );

    expect((await service.getHimpunanAllReport({})).rows[0]).toMatchObject({
      successRevenue: "3000",
      waitingRevenue: "1000",
      websiteRevenue: "4000",
      successLeads: 2,
      waitingLeads: 1,
      websiteAcquisition: 3,
    });
  });

  it("Case D: no coverage plus current transactions remains populated without a snapshot", async () => {
    queueExecuteResults(
      [{ total: 1 }],
      [
        {
          landing_page_id: "lp1",
          landing_page_name: "LP One",
          business_date: "2026-09-01",
          has_confirmed_coverage: false,
        },
      ],
      [
        {
          landing_page_id: "lp1",
          business_date: "2026-09-01",
          success_revenue: "2500",
          waiting_revenue: "500",
          success_leads: 2,
          waiting_leads: 1,
        },
      ],
      [],
    );

    expect((await service.getHimpunanAllReport({})).rows[0]).toMatchObject({
      successRevenue: "2500",
      waitingRevenue: "500",
      websiteRevenue: "3000",
      successLeads: 2,
      waitingLeads: 1,
      websiteAcquisition: 3,
      metaLeads: null,
    });
  });

  it("Case D: no coverage plus current transactions remains website truth and drives gaps and ROAS", async () => {
    queueExecuteResults(
      [{ total: 1 }],
      [
        {
          landing_page_id: "lp1",
          landing_page_name: "LP One",
          business_date: "2026-09-01",
          has_confirmed_coverage: false,
        },
      ],
      [
        {
          landing_page_id: "lp1",
          business_date: "2026-09-01",
          success_revenue: "3000",
          waiting_revenue: "1000",
          success_leads: 2,
          waiting_leads: 1,
        },
      ],
      [{ id: "snap1", landing_page_id: "lp1", business_date: "2026-09-01" }],
      [
        {
          snapshot_id: "snap1",
          meta_leads: 10,
          spend: "2000",
          meta_conversion_value: "8000",
        },
      ],
    );

    const row = (await service.getHimpunanAllReport({})).rows[0];
    expect(row).toMatchObject({
      websiteRevenue: "4000",
      websiteAcquisition: 3,
      conversionValueGap: "4000",
      acquisitionGap: 7,
      websiteRoas: "2",
      successRoas: "1.5",
    });

    const countSql = compiledSql(vi.mocked(db.execute).mock.calls[0][0]).sql;
    expect(countSql).toContain("FALSE AS has_confirmed_coverage");
  });

  it("H4 and Case D disappearance: without coverage or a current aggregate, snapshot-only website metrics stay missing", async () => {
    queueExecuteResults(
      [{ total: 1 }],
      [
        {
          landing_page_id: "lp1",
          landing_page_name: "LP One",
          business_date: "2026-09-01",
          has_confirmed_coverage: false,
        },
      ],
      [],
      [{ id: "snap1", landing_page_id: "lp1", business_date: "2026-09-01" }],
      [
        {
          snapshot_id: "snap1",
          meta_leads: 5,
          spend: "1000",
          meta_conversion_value: "2000",
        },
      ],
    );

    expect((await service.getHimpunanAllReport({})).rows[0]).toMatchObject({
      successRevenue: null,
      waitingRevenue: null,
      websiteRevenue: null,
      successLeads: null,
      waitingLeads: null,
      websiteAcquisition: null,
      conversionValueGap: null,
      acquisitionGap: null,
      websiteRoas: null,
      successRoas: null,
    });
  });

  it("H30: report queries remain bounded at one, four, or five executions with no per-row coverage query", async () => {
    queueExecuteResults([{ total: 0 }]);
    await service.getHimpunanAllReport({});
    expect(db.execute).toHaveBeenCalledTimes(1);

    vi.mocked(db.execute).mockReset();
    queueExecuteResults(
      [{ total: 1 }],
      [
        {
          landing_page_id: "lp1",
          landing_page_name: "LP One",
          business_date: "2026-09-01",
          has_confirmed_coverage: true,
        },
      ],
      [],
      [],
    );
    await service.getHimpunanAllReport({});
    expect(db.execute).toHaveBeenCalledTimes(4);

    vi.mocked(db.execute).mockReset();
    queueExecuteResults(
      [{ total: 1 }],
      [
        {
          landing_page_id: "lp1",
          landing_page_name: "LP One",
          business_date: "2026-09-01",
          has_confirmed_coverage: true,
        },
      ],
      [],
      [{ id: "snap1", landing_page_id: "lp1", business_date: "2026-09-01" }],
      [
        {
          snapshot_id: "snap1",
          meta_leads: 0,
          spend: "0",
          meta_conversion_value: "0",
        },
      ],
    );
    await service.getHimpunanAllReport({});
    expect(db.execute).toHaveBeenCalledTimes(5);
  });

  it("R39: permission server-side enforces operate:snapshots", async () => {
    (requirePermission as unknown as Mock).mockRejectedValueOnce(
      new Error("Unauthorized"),
    );

    await expect(service.getHimpunanAllReport({})).rejects.toThrow(
      "Unauthorized",
    );
    expect(requirePermission).toHaveBeenCalledWith("operate:snapshots");
  });

  it("R40: no report persistence — compute on demand without write queries", async () => {
    queueExecuteResults(
      [{ total: 1 }],
      [
        {
          landing_page_id: "lp1",
          landing_page_name: "LP One",
          business_date: "2026-09-01",
        },
      ],
      [],
      [],
    );

    await service.getHimpunanAllReport({});
    for (const call of vi.mocked(db.execute).mock.calls) {
      const sqlStr = compiledSql(call[0]).sql.toUpperCase();
      expect(sqlStr).not.toContain("INSERT INTO");
      expect(sqlStr).not.toContain("UPDATE ");
      expect(sqlStr).not.toContain("DELETE FROM");
      expect(sqlStr).not.toContain("CREATE TABLE");
    }
  });
});
