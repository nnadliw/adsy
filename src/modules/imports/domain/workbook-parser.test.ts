import { describe, expect, it } from "vitest";
import {
  parseWebsiteWorkbook,
  REQUIRED_HEADERS,
  UTM_HEADERS,
} from "./workbook-parser";
import * as XLSX from "xlsx";

function createBuffer(rows: unknown[][]): Uint8Array {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, "Transactions");
  return XLSX.write(wb, { type: "buffer" }) as Uint8Array;
}

const standardHeader = [
  "Invoice ID",
  "Total",
  "Payment Status",
  "Date",
  "UTM Source",
  "UTM Medium",
  "UTM Campaign",
  "UTM Term",
  "UTM Content",
  "UTM ID",
];

const standardValidRow = [
  "INV-1001",
  "10000",
  "Success",
  "Sep 16, 2026 - 23:57",
  "ig",
  "cpc",
  "sudan_campaign",
  "term",
  "content",
  "123",
];

describe("Workbook Parser Contract Tests", () => {
  it("valid workbook: correctly parses standard valid row", () => {
    const buffer = createBuffer([
      ["Data Download: 17 September 2026, 13:31"],
      standardHeader,
      standardValidRow,
    ]);
    const result = parseWebsiteWorkbook(buffer);

    expect(result.workbookLevelError).toBeUndefined();
    expect(result.counters.validCount).toBe(1);
    expect(result.counters.rejectedCount).toBe(0);
    expect(result.validRows[0].invoiceId).toBe("INV-1001");
  });

  it("header detection: successfully finds headers even if shifted", () => {
    const buffer = createBuffer([
      [],
      [],
      ["Data Download: 17 September 2026, 13:31"],
      ["Some Prefix", ...standardHeader],
      ["Data", ...standardValidRow],
    ]);
    const result = parseWebsiteWorkbook(buffer);
    expect(result.counters.validCount).toBe(1);
  });

  it("missing required header: fails at workbook level", () => {
    const buffer = createBuffer([
      ["Data Download: 17 September 2026, 13:31"],
      ["Invoice ID", "Total", "Payment Status"], // Missing "Date"
      ["INV-1001", "10000", "Success"],
    ]);
    const result = parseWebsiteWorkbook(buffer);
    expect(result.workbookLevelError).toContain(
      "No valid transaction header row found.",
    );
  });

  it("ambiguous header: fails if multiple header rows found", () => {
    const buffer = createBuffer([
      ["Data Download: 17 September 2026, 13:31"],
      standardHeader,
      standardHeader,
    ]);
    const result = parseWebsiteWorkbook(buffer);
    expect(result.workbookLevelError).toContain(
      "Multiple ambiguous transaction header",
    );
  });

  it("valid source export timestamp: extracts properly", () => {
    const buffer = createBuffer([
      ["Data Download: 17 September 2026, 13:31"],
      standardHeader,
      standardValidRow,
    ]);
    const result = parseWebsiteWorkbook(buffer);
    // 2026-09-17 13:31:00 GMT+0700 -> 2026-09-17 06:31:00 UTC
    expect(result.sourceExportTimestamp?.toISOString()).toBe(
      "2026-09-17T06:31:00.000Z",
    );
  });

  it("missing/malformed source export timestamp: fails at workbook level", () => {
    const buffer = createBuffer([
      ["Data Download: Invalid Data"],
      standardHeader,
      standardValidRow,
    ]);
    const result = parseWebsiteWorkbook(buffer);
    expect(result.workbookLevelError).toContain(
      "Missing or malformed source export timestamp",
    );
  });

  it("Asia/Jakarta transaction datetime: parsed explicitly", () => {
    const buffer = createBuffer([
      ["Data Download: 17 September 2026, 13:31"],
      standardHeader,
      ["INV-1001", "10000", "Success", "Sep 16, 2026 - 23:57"],
    ]);
    const result = parseWebsiteWorkbook(buffer);
    // 2026-09-16 23:57:00 GMT+0700 -> 2026-09-16 16:57:00 UTC
    expect(result.validRows[0].transactionDate.toISOString()).toBe(
      "2026-09-16T16:57:00.000Z",
    );
  });

  it("Success mapping: preserves raw status but maps to SUCCESS", () => {
    const buffer = createBuffer([
      ["Data Download: 17 September 2026, 13:31"],
      standardHeader,
      ["INV-1001", "10000", "Success", "Sep 16, 2026 - 23:57"],
    ]);
    const result = parseWebsiteWorkbook(buffer);
    expect(result.validRows[0].status).toBe("SUCCESS");
    expect(result.validRows[0].rawPaymentStatus).toBe("Success");
  });

  it("Waiting mapping: preserves raw status but maps to WAITING", () => {
    const buffer = createBuffer([
      ["Data Download: 17 September 2026, 13:31"],
      standardHeader,
      ["INV-1001", "10000", "Waiting", "Sep 16, 2026 - 23:57"],
    ]);
    const result = parseWebsiteWorkbook(buffer);
    expect(result.validRows[0].status).toBe("WAITING");
    expect(result.validRows[0].rawPaymentStatus).toBe("Waiting");
  });

  it("blank UTM: nullifies empty strings", () => {
    const buffer = createBuffer([
      ["Data Download: 17 September 2026, 13:31"],
      standardHeader,
      [
        "INV-1001",
        "10000",
        "Success",
        "Sep 16, 2026 - 23:57",
        "",
        null,
        " ",
        undefined,
      ],
    ]);
    const result = parseWebsiteWorkbook(buffer);
    expect(result.validRows[0].utm.source).toBeNull();
    expect(result.validRows[0].utm.medium).toBeNull();
  });

  it("extra columns tolerated", () => {
    const buffer = createBuffer([
      ["Data Download: 17 September 2026, 13:31"],
      [...standardHeader, "Some Extra Column"],
      [...standardValidRow, "Extra Data"],
    ]);
    const result = parseWebsiteWorkbook(buffer);
    expect(result.counters.validCount).toBe(1);
  });

  it("blank Invoice ID on populated row: REJECTED", () => {
    const buffer = createBuffer([
      ["Data Download: 17 September 2026, 13:31"],
      standardHeader,
      ["", "10000", "Success", "Sep 16, 2026 - 23:57"],
    ]);
    const result = parseWebsiteWorkbook(buffer);
    expect(result.counters.rejectedCount).toBe(1);
    expect(result.rejectedRows[0].reasons).toContain("Blank Invoice ID");
  });

  it("malformed Date: REJECTED", () => {
    const buffer = createBuffer([
      ["Data Download: 17 September 2026, 13:31"],
      standardHeader,
      ["INV-1001", "10000", "Success", "Feb 30, 2026 - 10:00"], // Impossible date
    ]);
    const result = parseWebsiteWorkbook(buffer);
    expect(result.counters.rejectedCount).toBe(1);
    expect(result.rejectedRows[0].reasons).toContain("Malformed or blank Date");
  });

  it("malformed/blank Total: REJECTED", () => {
    const buffer = createBuffer([
      ["Data Download: 17 September 2026, 13:31"],
      standardHeader,
      ["INV-1001", "", "Success", "Sep 16, 2026 - 23:57"],
    ]);
    const result = parseWebsiteWorkbook(buffer);
    expect(result.counters.rejectedCount).toBe(1);
    expect(result.rejectedRows[0].reasons).toContain("Blank Total");
  });

  it("malformed money is not repaired into a valid number: REJECTED", () => {
    const buffer = createBuffer([
      ["Data Download: 17 September 2026, 13:31"],
      standardHeader,
      ["INV-1001", "12abc34", "Success", "Sep 16, 2026 - 23:57"],
    ]);
    const result = parseWebsiteWorkbook(buffer);
    expect(result.counters.rejectedCount).toBe(1);
    expect(result.rejectedRows[0].reasons).toContain(
      "Malformed or non-integer Total",
    );
  });

  it("unsupported Payment Status: REJECTED", () => {
    const buffer = createBuffer([
      ["Data Download: 17 September 2026, 13:31"],
      standardHeader,
      ["INV-1001", "10000", "Pending", "Sep 16, 2026 - 23:57"],
    ]);
    const result = parseWebsiteWorkbook(buffer);
    expect(result.counters.rejectedCount).toBe(1);
    expect(result.rejectedRows[0].reasons).toContain(
      "Unsupported Payment Status: Pending",
    );
  });

  it("duplicate Invoice ID rejects all duplicate occurrences", () => {
    const buffer = createBuffer([
      ["Data Download: 17 September 2026, 13:31"],
      standardHeader,
      ["INV-1001", "10000", "Success", "Sep 16, 2026 - 23:57"],
      ["INV-1001", "50000", "Waiting", "Sep 16, 2026 - 23:58"],
      ["INV-1001", "20000", "Success", "Sep 16, 2026 - 23:59"],
      ["INV-1002", "10000", "Success", "Sep 16, 2026 - 23:57"],
    ]);
    const result = parseWebsiteWorkbook(buffer);
    // INV-1001 appears 3 times, all 3 must be rejected
    // INV-1002 is unique, must be valid
    expect(result.counters.rejectedCount).toBe(3);
    expect(result.counters.validCount).toBe(1);
    expect(result.validRows[0].invoiceId).toBe("INV-1002");

    expect(result.rejectedRows[0].reasons).toContain(
      "Duplicate Invoice ID within workbook",
    );
    expect(result.rejectedRows[1].reasons).toContain(
      "Duplicate Invoice ID within workbook",
    );
    expect(result.rejectedRows[2].reasons).toContain(
      "Duplicate Invoice ID within workbook",
    );
  });

  it("truly empty row ignored", () => {
    const buffer = createBuffer([
      ["Data Download: 17 September 2026, 13:31"],
      standardHeader,
      standardValidRow,
      // Random text in an unmapped/non-core column so it doesn't trigger hasCoreData
      [
        "",
        "",
        "",
        "",
        "",
        "",
        "This is just some random text in the seventh column, nothing else",
      ],
      [],
    ]);
    const result = parseWebsiteWorkbook(buffer);
    expect(result.counters.validCount).toBe(1);
    expect(result.counters.rejectedCount).toBe(0);
    expect(result.ignoredEmptyRowCount).toBe(1);
  });

  it("canonical revenue comes from Total and is bigint", () => {
    const buffer = createBuffer([
      ["Data Download: 17 September 2026, 13:31"],
      standardHeader,
      ["INV-1001", "Rp 50.279", "Success", "Sep 16, 2026 - 23:57"],
    ]);
    const result = parseWebsiteWorkbook(buffer);
    expect(result.validRows[0].revenue).toBe(50279n);
  });

  it("parser has no persistence side effects (pure function)", () => {
    const buffer = createBuffer([
      ["Data Download: 17 September 2026, 13:31"],
      standardHeader,
      standardValidRow,
    ]);
    const result1 = parseWebsiteWorkbook(buffer);
    const result2 = parseWebsiteWorkbook(buffer);
    expect(result1).toEqual(result2); // Strictly deterministic
  });
});

describe("Workbook Parser UI Contract", () => {
  it("exports exact required headers for UI guidance", () => {
    expect(REQUIRED_HEADERS).toEqual([
      "Invoice ID",
      "Total",
      "Payment Status",
      "Date",
    ]);
  });

  it("exports exact UTM headers for UI guidance", () => {
    expect(UTM_HEADERS).toEqual([
      "UTM Source",
      "UTM Medium",
      "UTM Campaign",
      "UTM Term",
      "UTM Content",
      "UTM ID",
    ]);
  });
});
