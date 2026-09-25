import { TransactionAuditQueriesService } from "./transaction-audit-queries";
import { describe, expect, it, vi, beforeEach, type Mock } from "vitest";
import { db } from "@/db/client";
import { requirePermission } from "@/modules/auth/session";
import { SQL } from "drizzle-orm";

vi.mock("@/db/client", () => ({
  db: {
    execute: vi.fn(),
  },
}));

vi.mock("@/modules/auth/session", () => ({
  requirePermission: vi.fn(),
}));

describe("TransactionAuditQueriesService", () => {
  let service: TransactionAuditQueriesService;

  beforeEach(() => {
    service = new TransactionAuditQueriesService();
    vi.clearAllMocks();
    (requirePermission as unknown as Mock).mockResolvedValue(undefined);
  });

  const validUUID = "12345678-1234-1234-1234-123456789012";

  function getExecutedSQL(callIndex: number) {
    const call = vi.mocked(db.execute).mock.calls[callIndex];
    if (!call) throw new Error(`No call at index ${callIndex}`);
    const sqlObj = call[0] as SQL;
    // We can inspect the strings and params of the SQL object
    const sqlQuery = sqlObj.toQuery({
      escapeString: (str: string) => `'${str}'`,
      escapeName: (str: string) => `"${str}"`,
      escapeParam: (num: number) => `$${num + 1}`
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);
    return sqlQuery;
  }

  function mockDbResponse(count: number, rows: Record<string, unknown>[] = []) {
    vi.mocked(db.execute)
      .mockResolvedValueOnce([{ count: count.toString() }] as never);
    if (count > 0) {
      vi.mocked(db.execute).mockResolvedValueOnce(rows as never);
    }
  }

  it("T1/T30/T31: Valid LP + single business date query succeeds with Asia/Jakarta bounds", async () => {
    mockDbResponse(1, [{
      id: "tx1", invoice_id: "INV1", transaction_date: new Date("2026-09-01T01:00:00Z"),
      business_date: "2026-09-01", status: "SUCCESS", raw_payment_status: "paid", revenue: "100",
      landing_page_id: validUUID, import_batch_id: "b1", source_row_number: 1, source_export_timestamp: new Date()
    }]);

    const report = await service.getTransactionAudit({
      landingPageId: validUUID,
      businessDate: "2026-09-01",
      metric: "webLeads",
    });

    expect(report.total).toBe(1);
    expect(report.rows.length).toBe(1);

    const countSql = getExecutedSQL(0);
    expect(countSql.sql).toContain("wt.transaction_date >= $2");
    expect(countSql.sql).toContain("wt.transaction_date < $3");
    expect(countSql.params[1]).toBe("2026-08-31T17:00:00.000Z"); // Start of 2026-09-01 Asia/Jakarta
    expect(countSql.params[2]).toBe("2026-09-01T17:00:00.000Z"); // Start of 2026-09-02 Asia/Jakarta
  });

  it("T2: Date range succeeds", async () => {
    mockDbResponse(1, [{
      id: "tx1", invoice_id: "INV1", transaction_date: new Date("2026-09-01T01:00:00Z"),
      business_date: "2026-09-01", status: "SUCCESS", raw_payment_status: "paid", revenue: "100",
      landing_page_id: validUUID, import_batch_id: "b1", source_row_number: 1, source_export_timestamp: new Date()
    }]);

    const report = await service.getTransactionAudit({
      landingPageId: validUUID,
      dateFrom: "2026-09-01",
      dateTo: "2026-09-05",
      metric: "webLeads",
    });

    expect(report.total).toBe(1);
    const countSql = getExecutedSQL(0);
    expect(countSql.params[1]).toBe("2026-08-31T17:00:00.000Z"); // Start of 2026-09-01
    expect(countSql.params[2]).toBe("2026-09-05T17:00:00.000Z"); // Start of 2026-09-06
  });

  it("T3: Malformed businessDate rejected", async () => {
    await expect(service.getTransactionAudit({
      landingPageId: validUUID, businessDate: "2026-1-1", metric: "webLeads"
    })).rejects.toThrow("Invalid businessDate format");
  });

  it("T4: Impossible Gregorian date rejected", async () => {
    await expect(service.getTransactionAudit({
      landingPageId: validUUID, businessDate: "2026-02-30", metric: "webLeads"
    })).rejects.toThrow("Invalid calendar date");
  });

  it("T5: Malformed landingPageId rejected", async () => {
    await expect(service.getTransactionAudit({
      landingPageId: "not-a-uuid", businessDate: "2026-09-01", metric: "webLeads"
    })).rejects.toThrow("Invalid landingPageId format");
  });

  it("T6: Malformed metaCampaignId rejected", async () => {
    await expect(service.getTransactionAudit({
      landingPageId: validUUID, metaCampaignId: "not-a-uuid", businessDate: "2026-09-01", metric: "webLeads"
    })).rejects.toThrow("Invalid metaCampaignId format");
  });

  it("T7/T8: webLeads includes SUCCESS and WAITING", async () => {
    mockDbResponse(0);
    await service.getTransactionAudit({
      landingPageId: validUUID, businessDate: "2026-09-01", metric: "webLeads"
    });
    const sql = getExecutedSQL(0);
    expect(sql.sql).toContain("wt.status IN ('SUCCESS', 'WAITING')");
  });

  it("T9: webLeads excludes unrelated statuses (intrinsic)", async () => {
    mockDbResponse(0);
    await service.getTransactionAudit({
      landingPageId: validUUID, businessDate: "2026-09-01", metric: "webLeads"
    });
    const sql = getExecutedSQL(0);
    expect(sql.sql).not.toContain("wt.status = 'PENDING'");
  });

  it("T10: successLeads only SUCCESS", async () => {
    mockDbResponse(0);
    await service.getTransactionAudit({
      landingPageId: validUUID, businessDate: "2026-09-01", metric: "successLeads"
    });
    const sql = getExecutedSQL(0);
    expect(sql.sql).toContain("wt.status = $4");
    expect(sql.params[3]).toBe("SUCCESS");
  });

  it("T11: waitingLeads only WAITING", async () => {
    mockDbResponse(0);
    await service.getTransactionAudit({
      landingPageId: validUUID, businessDate: "2026-09-01", metric: "waitingLeads"
    });
    const sql = getExecutedSQL(0);
    expect(sql.sql).toContain("wt.status = $4");
    expect(sql.params[3]).toBe("WAITING");
  });

  it("T12: websiteRevenue provenance includes SUCCESS + WAITING", async () => {
    mockDbResponse(0);
    await service.getTransactionAudit({
      landingPageId: validUUID, businessDate: "2026-09-01", metric: "websiteRevenue"
    });
    const sql = getExecutedSQL(0);
    expect(sql.sql).toContain("wt.status IN ('SUCCESS', 'WAITING')");
  });

  it("T13: successRevenue only SUCCESS", async () => {
    mockDbResponse(0);
    await service.getTransactionAudit({
      landingPageId: validUUID, businessDate: "2026-09-01", metric: "successRevenue"
    });
    const sql = getExecutedSQL(0);
    expect(sql.sql).toContain("wt.status = $4");
    expect(sql.params[3]).toBe("SUCCESS");
  });

  it("T14: waitingRevenue only WAITING", async () => {
    mockDbResponse(0);
    await service.getTransactionAudit({
      landingPageId: validUUID, businessDate: "2026-09-01", metric: "waitingRevenue"
    });
    const sql = getExecutedSQL(0);
    expect(sql.sql).toContain("wt.status = $4");
    expect(sql.params[3]).toBe("WAITING");
  });

  it("T15: unattributed metric only metaCampaignId NULL", async () => {
    mockDbResponse(0);
    await service.getTransactionAudit({
      landingPageId: validUUID, businessDate: "2026-09-01", metric: "unattributed"
    });
    const sql = getExecutedSQL(0);
    expect(sql.sql).toContain("wt.meta_campaign_id IS NULL");
  });

  it("T16: ATTRIBUTED only non-null campaign", async () => {
    mockDbResponse(0);
    await service.getTransactionAudit({
      landingPageId: validUUID, businessDate: "2026-09-01", metric: "webLeads", attributionState: "ATTRIBUTED"
    });
    const sql = getExecutedSQL(0);
    expect(sql.sql).toContain("wt.meta_campaign_id IS NOT NULL");
  });

  it("T17: UNATTRIBUTED only null campaign", async () => {
    mockDbResponse(0);
    await service.getTransactionAudit({
      landingPageId: validUUID, businessDate: "2026-09-01", metric: "webLeads", attributionState: "UNATTRIBUTED"
    });
    const sql = getExecutedSQL(0);
    expect(sql.sql).toContain("wt.meta_campaign_id IS NULL");
  });

  it("T18: specific metaCampaignId filter", async () => {
    mockDbResponse(0);
    const campaignId = "11111111-1111-1111-1111-111111111111";
    await service.getTransactionAudit({
      landingPageId: validUUID, businessDate: "2026-09-01", metric: "webLeads", metaCampaignId: campaignId
    });
    const sql = getExecutedSQL(0);
    expect(sql.sql).toContain("wt.meta_campaign_id = $4");
    expect(sql.params[3]).toBe(campaignId);
  });

  it("T19: metric intrinsic filter cannot be widened by status", async () => {
    mockDbResponse(0);
    await service.getTransactionAudit({
      landingPageId: validUUID, businessDate: "2026-09-01", metric: "successLeads", status: "WAITING"
    });
    const sql = getExecutedSQL(0);
    // Intersection of SUCCESS metric and WAITING status = 0 rows
    expect(sql.sql).toContain("1 = 0");
  });

  it("T20: metric unattributed cannot be widened by ATTRIBUTED filter", async () => {
    mockDbResponse(0);
    await service.getTransactionAudit({
      landingPageId: validUUID, businessDate: "2026-09-01", metric: "unattributed", attributionState: "ATTRIBUTED"
    });
    const sql = getExecutedSQL(0);
    expect(sql.sql).toContain("1 = 0");
  });

  it("T21: invoice partial search", async () => {
    mockDbResponse(0);
    await service.getTransactionAudit({
      landingPageId: validUUID, businessDate: "2026-09-01", metric: "webLeads", invoiceIdSearch: "INV123"
    });
    const sql = getExecutedSQL(0);
    expect(sql.sql).toContain("wt.invoice_id ILIKE $4");
    expect(sql.params[3]).toBe("%INV123%");
  });

  it("T22: blank invoice search ignored", async () => {
    mockDbResponse(0);
    await service.getTransactionAudit({
      landingPageId: validUUID, businessDate: "2026-09-01", metric: "webLeads", invoiceIdSearch: "   "
    });
    const sql = getExecutedSQL(0);
    expect(sql.sql).not.toContain("wt.invoice_id ILIKE");
  });

  it("T23/T24/T25: pagination defaults and limits", async () => {
    mockDbResponse(0);
    await service.getTransactionAudit({
      landingPageId: validUUID, businessDate: "2026-09-01", metric: "webLeads", pageSize: 500, page: 0
    });
    // Limit to max 100 and page to 1
    // offset = (1-1)*100 = 0
    // Query limits are in SELECT, which only runs if count > 0.
    // So let's mock count = 1
    vi.clearAllMocks();
    mockDbResponse(1, [{
      id: "tx1", invoice_id: "INV1", transaction_date: new Date(), status: "SUCCESS", raw_payment_status: "paid", revenue: "100",
      landing_page_id: validUUID, import_batch_id: "b1", source_row_number: 1, source_export_timestamp: new Date()
    }]);
    
    await service.getTransactionAudit({
      landingPageId: validUUID, businessDate: "2026-09-01", metric: "webLeads", pageSize: 500, page: 0
    });
    const selectSql = getExecutedSQL(1);
    expect(selectSql.sql).toMatch(/LIMIT \$\d+ OFFSET \$\d+/);
    // The params array will have the 100 limit and 0 offset at the end
    expect(selectSql.params[selectSql.params.length - 2]).toBe(100);
    expect(selectSql.params[selectSql.params.length - 1]).toBe(0);
  });

  it("T26/T27/T28: total and totalPages correct", async () => {
    mockDbResponse(25, [{
       id: "tx1", invoice_id: "INV1", transaction_date: new Date(), status: "SUCCESS", raw_payment_status: "paid", revenue: "100",
       landing_page_id: validUUID, import_batch_id: "b1", source_row_number: 1, source_export_timestamp: new Date()
    }]); // mocked select doesn't matter for counting logic check
    
    const report = await service.getTransactionAudit({
      landingPageId: validUUID, businessDate: "2026-09-01", metric: "webLeads", pageSize: 10
    });
    
    expect(report.total).toBe(25);
    expect(report.totalPages).toBe(3); // 25 / 10 = 2.5 => 3

    mockDbResponse(0);
    const report0 = await service.getTransactionAudit({
      landingPageId: validUUID, businessDate: "2026-09-01", metric: "webLeads", pageSize: 10
    });
    expect(report0.total).toBe(0);
    expect(report0.totalPages).toBe(0);
  });

  it("T29: deterministic ordering transactionDate DESC, id DESC", async () => {
    mockDbResponse(1, [{
      id: "tx1", invoice_id: "INV1", transaction_date: new Date(), status: "SUCCESS", raw_payment_status: "paid", revenue: "100",
      landing_page_id: validUUID, import_batch_id: "b1", source_row_number: 1, source_export_timestamp: new Date()
    }]);
    
    await service.getTransactionAudit({
      landingPageId: validUUID, businessDate: "2026-09-01", metric: "webLeads"
    });
    
    const selectSql = getExecutedSQL(1);
    expect(selectSql.sql).toContain("ORDER BY wt.transaction_date DESC, wt.id DESC");
  });

  it("T35: high-value revenue remains exact string", async () => {
    mockDbResponse(1, [{
      id: "tx1", invoice_id: "INV1", transaction_date: new Date(), status: "SUCCESS", raw_payment_status: "paid",
      revenue: "9007199254740993000",
      landing_page_id: validUUID, import_batch_id: "b1", source_row_number: 1, source_export_timestamp: new Date()
    }]);
    
    const report = await service.getTransactionAudit({
      landingPageId: validUUID, businessDate: "2026-09-01", metric: "webLeads"
    });
    
    expect(report.rows[0].revenue).toBe("9007199254740993000");
  });

  it("T43/T44: query count <= 2, no N+1", async () => {
    mockDbResponse(100, [{
      id: "tx1", invoice_id: "INV1", transaction_date: new Date(), status: "SUCCESS", raw_payment_status: "paid",
      revenue: "100",
      landing_page_id: validUUID, import_batch_id: "b1", source_row_number: 1, source_export_timestamp: new Date()
    }]);
    
    await service.getTransactionAudit({
      landingPageId: validUUID, businessDate: "2026-09-01", metric: "webLeads"
    });
    
    expect(db.execute).toHaveBeenCalledTimes(2); // Count and Select
  });

  it("T32/T33/T34/T36-T42: Join contract maps correctly", async () => {
    const rawDate = new Date();
    mockDbResponse(1, [{
      id: "tx1",
      invoice_id: "INV1",
      transaction_date: rawDate,
      business_date: "2026-09-01",
      status: "SUCCESS",
      raw_payment_status: "paid",
      revenue: "100",
      landing_page_id: "lp1",
      landing_page_name: "LP1 Name",
      meta_campaign_id: "c1",
      campaign_name: "C1 Name",
      ad_account_id: "aa1",
      ad_account_name: "AA1 Name",
      attribution_mapping_id: "map1",
      raw_utm_source: "fb",
      raw_utm_medium: "cpc",
      raw_utm_campaign: "camp",
      raw_utm_content: "content",
      raw_utm_term: "term",
      import_batch_id: "batch1",
      source_row_number: 12,
      source_export_timestamp: rawDate,
    }]);
    
    const report = await service.getTransactionAudit({
      landingPageId: validUUID, businessDate: "2026-09-01", metric: "webLeads"
    });
    
    const row = report.rows[0];
    expect(row.invoiceId).toBe("INV1");
    expect(row.landingPageName).toBe("LP1 Name");
    expect(row.campaignName).toBe("C1 Name");
    expect(row.adAccountName).toBe("AA1 Name");
    expect(row.attributionMappingId).toBe("map1");
    expect(row.rawUtmSource).toBe("fb");
    expect(row.rawUtmMedium).toBe("cpc");
    expect(row.rawUtmCampaign).toBe("camp");
    expect(row.rawUtmContent).toBe("content");
    expect(row.rawUtmTerm).toBe("term");
    expect(row.importBatchId).toBe("batch1");
    expect(row.sourceRowNumber).toBe(12);
    expect(row.paymentStatus).toBe("paid");
  });

  it("T46: mixed businessDate + range rejected", async () => {
    await expect(service.getTransactionAudit({
      landingPageId: validUUID, businessDate: "2026-09-01", dateFrom: "2026-09-01", metric: "webLeads"
    })).rejects.toThrow("Cannot mix businessDate and dateFrom/dateTo");
  });

  it("T47: incomplete range rejected", async () => {
    await expect(service.getTransactionAudit({
      landingPageId: validUUID, dateFrom: "2026-09-01", metric: "webLeads"
    })).rejects.toThrow("Either businessDate or dateFrom/dateTo is required");

    await expect(service.getTransactionAudit({
      landingPageId: validUUID, dateTo: "2026-09-01", metric: "webLeads"
    })).rejects.toThrow("Either businessDate or dateFrom/dateTo is required");
  });

  it("T48: reversed range rejected", async () => {
    await expect(service.getTransactionAudit({
      landingPageId: validUUID, dateFrom: "2026-09-05", dateTo: "2026-09-01", metric: "webLeads"
    })).rejects.toThrow("dateFrom cannot be greater than dateTo");
  });

  it("T49: conflicting unattributed + campaign => zero rows", async () => {
    mockDbResponse(0);
    const campaignId = "11111111-1111-1111-1111-111111111111";
    await service.getTransactionAudit({
      landingPageId: validUUID, businessDate: "2026-09-01", metric: "unattributed", metaCampaignId: campaignId
    });
    const sql = getExecutedSQL(0);
    expect(sql.sql).toContain("1 = 0");
  });

  it("T50: pagination cannot become unbounded", async () => {
    mockDbResponse(0);
    await service.getTransactionAudit({
      landingPageId: validUUID, businessDate: "2026-09-01", metric: "webLeads", pageSize: 999999
    });
    vi.clearAllMocks();
    mockDbResponse(1, [{
      id: "tx1", invoice_id: "INV1", transaction_date: new Date(), status: "SUCCESS", raw_payment_status: "paid", revenue: "100",
      landing_page_id: validUUID, import_batch_id: "b1", source_row_number: 1, source_export_timestamp: new Date()
    }]);
    
    await service.getTransactionAudit({
      landingPageId: validUUID, businessDate: "2026-09-01", metric: "webLeads", pageSize: 999999
    });
    const selectSql = getExecutedSQL(1);
    expect(selectSql.sql).toMatch(/LIMIT \$\d+ OFFSET \$\d+/);
    expect(selectSql.params[selectSql.params.length - 2]).toBe(100);
  });
});
