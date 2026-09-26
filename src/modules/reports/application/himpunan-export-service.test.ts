import { describe, it, expect, vi } from "vitest";
import {
  HimpunanExportService,
  HIMPUNAN_EXPORT_HEADERS,
} from "./himpunan-export-service";
import {
  DailyReportQueriesService,
  DailyReportRow,
} from "./daily-report-queries";
import * as xlsx from "xlsx";

function createMockRow(index: number, overrides?: Partial<DailyReportRow>): DailyReportRow {
  return {
    landingPageId: `lp-${index}`,
    landingPageName: `LP ${index}`,
    businessDate: "2026-09-01",
    successRevenue: "1000000",
    waitingRevenue: "500000",
    websiteRevenue: "1500000",
    successLeads: 10,
    waitingLeads: 5,
    websiteAcquisition: 15,
    successRevenueRate: "0.6667",
    successAcquisitionRate: "0.6667",
    metaLeads: 20,
    spend: "500000",
    metaConversionValue: "2000000",
    conversionValueGap: "500000",
    acquisitionGap: 5,
    spendRate: "0.3333",
    metaRoas: "4.0000",
    websiteRoas: "3.0000",
    successRoas: "2.0000",
    ...overrides,
  };
}

function createMockQueriesService(totalRows: number) {
  const allRows = Array.from({ length: totalRows }, (_, i) => createMockRow(i));
  const PAGE_SIZE = 100;
  return {
    getHimpunanAllReport: vi.fn(async ({ page = 1, pageSize = PAGE_SIZE }) => {
      const offset = (page - 1) * pageSize;
      const rows = allRows.slice(offset, offset + pageSize);
      const totalPages = Math.ceil(totalRows / pageSize) || 1;
      return {
        rows,
        page,
        pageSize,
        total: totalRows,
        totalPages,
      };
    }),
  } as unknown as DailyReportQueriesService;
}

describe("HimpunanExportService", () => {
  describe("All-Rows Export & Traversal Boundary Tests (0, 1, 99, 100, 101, 199, 200, 201 rows)", () => {
    const testCases = [0, 1, 99, 100, 101, 199, 200, 201];

    for (const totalRows of testCases) {
      it(`exports all ${totalRows} rows correctly without duplicates or skips`, async () => {
        const mockQueries = createMockQueriesService(totalRows);
        const service = new HimpunanExportService(mockQueries);

        const buffer = await service.generateExport({
          dateFrom: "2026-09-01",
          dateTo: "2026-09-30",
        });

        const expectedCalls = Math.ceil(totalRows / 100) || 1;
        expect(mockQueries.getHimpunanAllReport).toHaveBeenCalledTimes(expectedCalls);

        const workbook = xlsx.read(buffer, { type: "buffer" });
        expect(workbook.SheetNames).toEqual(["Himpunan All"]);
        const sheet = workbook.Sheets["Himpunan All"];

        // Verify headers
        const rowsHeader1 = xlsx.utils.sheet_to_json(sheet, { header: 1 }) as unknown[][];
        expect(rowsHeader1[0]).toEqual([...HIMPUNAN_EXPORT_HEADERS]);

        // Verify data rows count
        const json = xlsx.utils.sheet_to_json(sheet) as Record<string, unknown>[];
        expect(json.length).toBe(totalRows);

        // Verify deterministic traversal and no duplicated or skipped rows
        for (let i = 0; i < totalRows; i++) {
          expect(json[i]["Landing Page"]).toBe(`LP ${i}`);
        }
      });
    }
  });

  describe("Safety Limit & Max Pages Protection", () => {
    it("throws controlled error when totalPages exceeds MAX_PAGES (1000) and does not silently truncate", async () => {
      const mockQueries = {
        getHimpunanAllReport: vi.fn().mockResolvedValue({
          rows: [createMockRow(0)],
          page: 1,
          pageSize: 100,
          total: 100100,
          totalPages: 1001,
        }),
      } as unknown as DailyReportQueriesService;

      const service = new HimpunanExportService(mockQueries);

      await expect(service.generateExport({})).rejects.toThrow(
        "Export limit exceeded: Total pages (1001) exceeds maximum allowed pages (1000).",
      );
    });
  });

  describe("Exact 19-Column Contract, Order, and Naming", () => {
    it("preserves exactly 19 columns with matching order and Indonesian/English labels", async () => {
      const mockQueries = createMockQueriesService(1);
      const service = new HimpunanExportService(mockQueries);
      const buffer = await service.generateExport({});

      const workbook = xlsx.read(buffer, { type: "buffer" });
      const sheet = workbook.Sheets["Himpunan All"];
      const headerRow = (xlsx.utils.sheet_to_json(sheet, { header: 1 }) as string[][])[0];

      expect(headerRow).toHaveLength(19);
      expect(headerRow).toEqual([
        "Tanggal",
        "Landing Page",
        "Success Revenue",
        "Waiting Revenue",
        "Website Revenue",
        "Meta Conversion Value",
        "Conversion Value Gap",
        "Success Revenue Rate",
        "Success Leads",
        "Waiting Leads",
        "Website Acquisition",
        "Meta Leads",
        "Acquisition Gap",
        "Success Acquisition Rate",
        "Spend",
        "Spend Rate",
        "Meta ROAS",
        "Website ROAS",
        "Success ROAS",
      ]);
    });
  });

  describe("Null vs Zero Semantics", () => {
    it("exports nulls as blank cells and authoritative zeros as numeric 0", async () => {
      const mockRow: DailyReportRow = {
        landingPageId: "lp-test",
        landingPageName: "LP Test",
        businessDate: "2026-09-26",
        // Null metrics
        successRevenue: null,
        waitingRevenue: "0", // authoritative zero
        websiteRevenue: "0",
        metaConversionValue: null,
        conversionValueGap: null,
        successRevenueRate: null,
        successLeads: null,
        waitingLeads: 0, // authoritative zero
        websiteAcquisition: 0,
        metaLeads: null,
        acquisitionGap: null,
        successAcquisitionRate: null,
        spend: "0",
        spendRate: null,
        metaRoas: null,
        websiteRoas: null,
        successRoas: "0", // authoritative zero
      };

      const mockQueries = {
        getHimpunanAllReport: vi.fn().mockResolvedValue({
          rows: [mockRow],
          page: 1,
          pageSize: 100,
          total: 1,
          totalPages: 1,
        }),
      } as unknown as DailyReportQueriesService;

      const service = new HimpunanExportService(mockQueries);
      const buffer = await service.generateExport({});

      const workbook = xlsx.read(buffer, { type: "buffer" });
      const sheet = workbook.Sheets["Himpunan All"];

      // Check cell types directly in worksheet
      // Column C is Success Revenue (null) -> undefined/blank
      expect(sheet["C2"]).toBeUndefined();
      // Column D is Waiting Revenue ("0") -> numeric 0
      expect(sheet["D2"]).toEqual({ t: "n", v: 0, w: "0" });
      // Column E is Website Revenue ("0") -> numeric 0
      expect(sheet["E2"]).toEqual({ t: "n", v: 0, w: "0" });
      // Column F is Meta Conversion Value (null) -> undefined/blank
      expect(sheet["F2"]).toBeUndefined();
      // Column G is Conversion Value Gap (null) -> undefined/blank
      expect(sheet["G2"]).toBeUndefined();
      // Column H is Success Revenue Rate (null) -> undefined/blank
      expect(sheet["H2"]).toBeUndefined();
      // Column I is Success Leads (null) -> undefined/blank
      expect(sheet["I2"]).toBeUndefined();
      // Column J is Waiting Leads (0) -> numeric 0
      expect(sheet["J2"]).toEqual({ t: "n", v: 0, w: "0" });
      // Column S is Success ROAS ("0") -> numeric 0
      expect(sheet["S2"]).toEqual({ t: "n", v: 0, w: "0" });
    });
  });

  describe("BigInt / Rupiah Precision & Negative Money", () => {
    it("handles 0, 1, MAX_SAFE_INTEGER, unsafe BigInts (> MAX_SAFE_INTEGER), and negative values", async () => {
      const rows: DailyReportRow[] = [
        createMockRow(0, {
          successRevenue: "0",
          waitingRevenue: "1",
          websiteRevenue: "9007199254740991", // Number.MAX_SAFE_INTEGER
          spend: "9007199254740992", // > MAX_SAFE_INTEGER (must be string)
          metaConversionValue: "9007199254740993", // > MAX_SAFE_INTEGER
          conversionValueGap: "-500000", // Negative within safe integer range
        }),
        createMockRow(1, {
          conversionValueGap: "-9007199254740992", // Unsafe negative BigInt
        }),
      ];

      const mockQueries = {
        getHimpunanAllReport: vi.fn().mockResolvedValue({
          rows,
          page: 1,
          pageSize: 100,
          total: 2,
          totalPages: 1,
        }),
      } as unknown as DailyReportQueriesService;

      const service = new HimpunanExportService(mockQueries);
      const buffer = await service.generateExport({});

      const workbook = xlsx.read(buffer, { type: "buffer" });
      const sheet = workbook.Sheets["Himpunan All"];

      // Row 1 checks
      expect(sheet["C2"]?.v).toBe(0);
      expect(sheet["C2"]?.t).toBe("n");
      expect(sheet["D2"]?.v).toBe(1);
      expect(sheet["D2"]?.t).toBe("n");
      expect(sheet["E2"]?.v).toBe(9007199254740991);
      expect(sheet["E2"]?.t).toBe("n");
      // Unsafe integers must be text (t: 's')
      expect(sheet["O2"]?.t).toBe("s");
      expect(sheet["O2"]?.v).toBe("9007199254740992");
      expect(sheet["F2"]?.t).toBe("s");
      expect(sheet["F2"]?.v).toBe("9007199254740993");
      // Negative safe integer
      expect(sheet["G2"]).toEqual({ t: "n", v: -500000, w: "-500000" });

      // Row 2 checks - Unsafe negative BigInt
      expect(sheet["G3"]?.t).toBe("s");
      expect(sheet["G3"]?.v).toBe("-9007199254740992");
    });
  });

  describe("Ratio Precision", () => {
    it("preserves positive, negative, and zero ratios without string suffixes", async () => {
      const row = createMockRow(0, {
        metaRoas: "4.5678",
        websiteRoas: "-1.2500",
        successRoas: "0",
        spendRate: null,
      });

      const mockQueries = {
        getHimpunanAllReport: vi.fn().mockResolvedValue({
          rows: [row],
          page: 1,
          pageSize: 100,
          total: 1,
          totalPages: 1,
        }),
      } as unknown as DailyReportQueriesService;

      const service = new HimpunanExportService(mockQueries);
      const buffer = await service.generateExport({});

      const workbook = xlsx.read(buffer, { type: "buffer" });
      const sheet = workbook.Sheets["Himpunan All"];

      // Meta ROAS (column Q) -> 4.5678 numeric
      expect(sheet["Q2"]?.t).toBe("n");
      expect(sheet["Q2"]?.v).toBe(4.5678);

      // Website ROAS (column R) -> -1.25 numeric
      expect(sheet["R2"]?.t).toBe("n");
      expect(sheet["R2"]?.v).toBe(-1.25);

      // Success ROAS (column S) -> 0 numeric
      expect(sheet["S2"]?.t).toBe("n");
      expect(sheet["S2"]?.v).toBe(0);

      // Spend Rate (column P) -> blank (undefined)
      expect(sheet["P2"]).toBeUndefined();
    });
  });

  describe("Date Semantics", () => {
    it("exports YYYY-MM-DD exactly without UTC or timezone shifts", async () => {
      const dates = ["2026-01-01", "2026-09-26", "2026-12-31"];
      const rows = dates.map((d, i) => createMockRow(i, { businessDate: d }));

      const mockQueries = {
        getHimpunanAllReport: vi.fn().mockResolvedValue({
          rows,
          page: 1,
          pageSize: 100,
          total: rows.length,
          totalPages: 1,
        }),
      } as unknown as DailyReportQueriesService;

      const service = new HimpunanExportService(mockQueries);
      const buffer = await service.generateExport({});

      const workbook = xlsx.read(buffer, { type: "buffer" });
      const sheet = workbook.Sheets["Himpunan All"];

      expect(sheet["A2"]?.v).toBe("2026-01-01");
      expect(sheet["A3"]?.v).toBe("2026-09-26");
      expect(sheet["A4"]?.v).toBe("2026-12-31");
    });
  });

  describe("Formula Injection Protection", () => {
    it("escapes dangerous formula characters (=, +, -, @) with apostrophe and preserves normal text", async () => {
      const rows: DailyReportRow[] = [
        createMockRow(0, { landingPageName: "=SUM(1,1)" }),
        createMockRow(1, { landingPageName: "+CMD" }),
        createMockRow(2, { landingPageName: "-CMD" }),
        createMockRow(3, { landingPageName: "@SUM(1,1)" }),
        createMockRow(4, { landingPageName: "Normal LP Name" }),
      ];

      const mockQueries = {
        getHimpunanAllReport: vi.fn().mockResolvedValue({
          rows,
          page: 1,
          pageSize: 100,
          total: rows.length,
          totalPages: 1,
        }),
      } as unknown as DailyReportQueriesService;

      const service = new HimpunanExportService(mockQueries);
      const buffer = await service.generateExport({});

      const workbook = xlsx.read(buffer, { type: "buffer" });
      const sheet = workbook.Sheets["Himpunan All"];

      expect(sheet["B2"]?.v).toBe("'=SUM(1,1)");
      expect(sheet["B2"]?.t).toBe("s");

      expect(sheet["B3"]?.v).toBe("'+CMD");
      expect(sheet["B3"]?.t).toBe("s");

      expect(sheet["B4"]?.v).toBe("'-CMD");
      expect(sheet["B4"]?.t).toBe("s");

      expect(sheet["B5"]?.v).toBe("'@SUM(1,1)");
      expect(sheet["B5"]?.t).toBe("s");

      expect(sheet["B6"]?.v).toBe("Normal LP Name");
      expect(sheet["B6"]?.t).toBe("s");
    });
  });

  describe("Empty Export Handling", () => {
    it("generates a valid workbook with 19 headers and 0 data rows when result is empty", async () => {
      const mockQueries = {
        getHimpunanAllReport: vi.fn().mockResolvedValue({
          rows: [],
          page: 1,
          pageSize: 100,
          total: 0,
          totalPages: 1,
        }),
      } as unknown as DailyReportQueriesService;

      const service = new HimpunanExportService(mockQueries);
      const buffer = await service.generateExport({});

      const workbook = xlsx.read(buffer, { type: "buffer" });
      expect(workbook.SheetNames).toEqual(["Himpunan All"]);
      const sheet = workbook.Sheets["Himpunan All"];

      const rowsHeader1 = xlsx.utils.sheet_to_json(sheet, { header: 1 }) as string[][];
      expect(rowsHeader1.length).toBe(1); // 1 row total = headers only
      expect(rowsHeader1[0]).toEqual([...HIMPUNAN_EXPORT_HEADERS]);

      const dataRows = xlsx.utils.sheet_to_json(sheet);
      expect(dataRows.length).toBe(0); // 0 data rows
    });
  });
});
