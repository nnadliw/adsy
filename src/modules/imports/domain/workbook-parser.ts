import * as XLSX from "xlsx";

import type {
  CanonicalWebsiteTransaction,
  WebsiteTransactionStatus,
} from "./types";

export interface WorkbookParserResult {
  sourceExportTimestamp: Date;
  headerRowNumber: number;
  totalTransactionRows: number;
  ignoredEmptyRowCount: number;
  validRows: CanonicalWebsiteTransaction[];
  rejectedRows: RejectedWorkbookRow[];
  workbookLevelError?: string;
  counters: {
    validCount: number;
    rejectedCount: number;
  };
}

export interface ParsedWebsiteRow {
  sourceRowNumber: number;
  rawValues: Record<string, string>;
  reasons: string[];
  canonical: CanonicalWebsiteTransaction | null;
}

export interface RejectedWorkbookRow {
  sourceRowNumber: number;
  reasons: string[];
  rawValues: Record<string, string>;
}

export const REQUIRED_HEADERS = [
  "Invoice ID",
  "Total",
  "Payment Status",
  "Date",
];
export const UTM_HEADERS = [
  "UTM Source",
  "UTM Medium",
  "UTM Campaign",
  "UTM Term",
  "UTM Content",
  "UTM ID",
];

export function parseWebsiteWorkbook(buffer: Uint8Array): WorkbookParserResult {
  const result: WorkbookParserResult = {
    // @ts-expect-error initialized later
    sourceExportTimestamp: undefined,
    headerRowNumber: -1,
    totalTransactionRows: 0,
    ignoredEmptyRowCount: 0,
    validRows: [],
    rejectedRows: [],
    counters: {
      validCount: 0,
      rejectedCount: 0,
    },
  };

  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(buffer, { type: "buffer" });
  } catch {
    result.workbookLevelError = "Failed to parse Excel file format.";
    return result;
  }

  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    result.workbookLevelError = "Workbook contains no sheets.";
    return result;
  }

  const sheet = workbook.Sheets[sheetName];
  // Parse rows as an array of arrays
  const rawData = XLSX.utils.sheet_to_json<string[]>(sheet, {
    header: 1,
    defval: "",
    raw: false,
    blankrows: true,
  });

  // Extract metadata / find timestamp
  const timestampStr = findDataDownloadTimestamp(rawData);
  if (!timestampStr) {
    result.workbookLevelError =
      "Missing or malformed source export timestamp (Data Download).";
    return result;
  }

  const parsedTimestamp = parseStrictAsiaJakartaTime(timestampStr);
  if (!parsedTimestamp) {
    result.workbookLevelError =
      "Missing or malformed source export timestamp (Data Download).";
    return result;
  }
  result.sourceExportTimestamp = parsedTimestamp;

  // Find header
  const headerMatches = findHeaderRows(rawData, REQUIRED_HEADERS);
  if (headerMatches.length === 0) {
    result.workbookLevelError = "No valid transaction header row found.";
    return result;
  }
  if (headerMatches.length > 1) {
    result.workbookLevelError =
      "Multiple ambiguous transaction header rows found.";
    return result;
  }

  const headerRowIndex = headerMatches[0];
  result.headerRowNumber = headerRowIndex + 1; // 1-indexed

  const headerRow = rawData[headerRowIndex].map((h) => h?.trim() ?? "");

  const headerIndices: Record<string, number> = {};
  headerRow.forEach((h, idx) => {
    headerIndices[h] = idx;
  });

  // Process rows after header
  const allParsedRows: ParsedWebsiteRow[] = [];
  const invoiceIdGroups = new Map<string, ParsedWebsiteRow[]>();

  for (let i = headerRowIndex + 1; i < rawData.length; i++) {
    const row = rawData[i];
    if (!row || !Array.isArray(row)) {
      continue;
    }

    const rawValues: Record<string, string> = {};
    for (const headerName of REQUIRED_HEADERS) {
      const idx = headerIndices[headerName];
      const cellVal = idx !== undefined ? row[idx] : undefined;
      // We extract strictly as strings without mutating the value.
      // Trimming is only for the raw dictionary representation to avoid erratic whitespace keys.
      rawValues[headerName] =
        typeof cellVal === "string"
          ? cellVal.trim()
          : cellVal != null
            ? String(cellVal).trim()
            : "";
    }

    // Determine if this is a truly empty spacer row / footer.
    // We define this as: all core transaction fields are blank.
    const hasCoreData =
      rawValues["Invoice ID"] !== "" ||
      rawValues["Total"] !== "" ||
      rawValues["Date"] !== "" ||
      rawValues["Payment Status"] !== "";

    if (!hasCoreData) {
      result.ignoredEmptyRowCount++;
      continue;
    }

    result.totalTransactionRows++;

    const reasons: string[] = [];
    const invoiceId = rawValues["Invoice ID"];
    const dateStr = rawValues["Date"];
    const totalStr = rawValues["Total"];
    const paymentStatusStr = rawValues["Payment Status"];

    if (!invoiceId) {
      reasons.push("Blank Invoice ID");
    }

    const transactionDate = parseStrictAsiaJakartaTime(dateStr);
    if (!transactionDate) {
      reasons.push("Malformed or blank Date");
    }

    let revenue = 0n;
    if (!totalStr) {
      reasons.push("Blank Total");
    } else {
      try {
        revenue = parseStrictMoney(totalStr);
      } catch {
        reasons.push("Malformed or non-integer Total");
      }
    }

    const normalizedStatus = paymentStatusStr.toLowerCase();
    let status: WebsiteTransactionStatus = "WAITING";

    if (normalizedStatus === "success") {
      status = "SUCCESS";
    } else if (normalizedStatus === "waiting") {
      status = "WAITING";
    } else {
      reasons.push(`Unsupported Payment Status: ${paymentStatusStr}`);
    }

    // Extract UTM fields EXACTLY as provided, no lowercasing, no trimming in the domain representation.
    const utmRow: Record<string, string | null> = {};
    for (const utmHeader of UTM_HEADERS) {
      const idx = headerIndices[utmHeader];
      const cellVal = idx !== undefined ? row[idx] : undefined;
      // If cell is undefined, null, or entirely empty string, we treat it as null.
      if (cellVal == null || cellVal === "") {
        utmRow[utmHeader] = null;
      } else {
        // We cast to string, preserving internal whitespace exactly as xlsx decoded it.
        utmRow[utmHeader] = String(cellVal);
      }
    }

    const parsedRow: ParsedWebsiteRow = {
      sourceRowNumber: i + 1,
      rawValues,
      reasons,
      canonical:
        reasons.length === 0
          ? {
              invoiceId,
              transactionDate: transactionDate!,
              revenue,
              status,
              rawPaymentStatus: paymentStatusStr,
              utm: {
                source: utmRow["UTM Source"],
                medium: utmRow["UTM Medium"],
                campaign: utmRow["UTM Campaign"],
                term: utmRow["UTM Term"],
                content: utmRow["UTM Content"],
                id: utmRow["UTM ID"],
              },
              sourceProgram:
                headerIndices["Program"] !== undefined
                  ? String(row[headerIndices["Program"]] ?? "").trim() || null
                  : null,
              sourceRowNumber: i + 1,
              sourceExportTimestamp: result.sourceExportTimestamp,
              importBatchId: "", // Assigned by service layer
            }
          : null,
    };

    allParsedRows.push(parsedRow);

    if (invoiceId) {
      if (!invoiceIdGroups.has(invoiceId)) {
        invoiceIdGroups.set(invoiceId, []);
      }
      invoiceIdGroups.get(invoiceId)!.push(parsedRow);
    }
  }

  // Handle Duplicates Phase
  for (const group of invoiceIdGroups.values()) {
    if (group.length > 1) {
      for (const row of group) {
        row.reasons.push("Duplicate Invoice ID within workbook");
        row.canonical = null; // Invalidate canonical representation
      }
    }
  }

  // Final Partitioning
  for (const row of allParsedRows) {
    if (row.reasons.length > 0) {
      result.rejectedRows.push({
        sourceRowNumber: row.sourceRowNumber,
        rawValues: row.rawValues,
        reasons: row.reasons,
      });
      result.counters.rejectedCount++;
    } else {
      result.validRows.push(row.canonical!);
      result.counters.validCount++;
    }
  }

  return result;
}

function findHeaderRows(rawData: string[][], required: string[]): number[] {
  const matches: number[] = [];
  for (let i = 0; i < rawData.length; i++) {
    const row = rawData[i];
    if (!row) continue;
    const rowContent = row.map((c) => c?.trim() ?? "");
    const hasAll = required.every((req) => rowContent.includes(req));
    if (hasAll) {
      matches.push(i);
    }
  }
  return matches;
}

function findDataDownloadTimestamp(rawData: string[][]): string | null {
  for (let i = 0; i < 20 && i < rawData.length; i++) {
    const row = rawData[i];
    if (!row) continue;
    for (const cell of row) {
      if (!cell || typeof cell !== "string") continue;
      const str = cell.trim();
      const match = str.match(/Data Download:\s*(.*?)(?:\s*-|$)/);
      if (match && match[1]) {
        return match[1].trim();
      }
    }
  }
  return null;
}

function parseStrictAsiaJakartaTime(str: string | undefined): Date | null {
  if (!str) return null;
  const t = str.trim();

  // We strictly support two formats from the real workbook:
  // 1. "17 September 2026, 13:31" (Data Download timestamp format)
  // 2. "Sep 16, 2026 - 23:57" (Transaction Date format)

  let year: number, month: number, day: number, hour: number, minute: number;

  const monthMap: Record<string, number> = {
    jan: 0,
    january: 0,
    feb: 1,
    february: 1,
    mar: 2,
    march: 2,
    apr: 3,
    april: 3,
    may: 4,
    jun: 5,
    june: 5,
    jul: 6,
    july: 6,
    aug: 7,
    august: 7,
    sep: 8,
    september: 8,
    oct: 9,
    october: 9,
    nov: 10,
    november: 10,
    dec: 11,
    december: 11,
  };

  const regex1 = /^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4}),\s+(\d{1,2}):(\d{2})$/;
  const regex2 = /^([A-Za-z]+)\s+(\d{1,2}),\s+(\d{4})\s+-\s+(\d{1,2}):(\d{2})$/;

  const m1 = t.match(regex1);
  const m2 = t.match(regex2);

  if (m1) {
    day = parseInt(m1[1], 10);
    month = monthMap[m1[2].toLowerCase()];
    year = parseInt(m1[3], 10);
    hour = parseInt(m1[4], 10);
    minute = parseInt(m1[5], 10);
  } else if (m2) {
    month = monthMap[m2[1].toLowerCase()];
    day = parseInt(m2[2], 10);
    year = parseInt(m2[3], 10);
    hour = parseInt(m2[4], 10);
    minute = parseInt(m2[5], 10);
  } else {
    return null;
  }

  if (month === undefined) return null;

  // Validate bounds explicitly so impossible dates don't roll over
  if (year < 2000 || year > 2100) return null;
  if (hour < 0 || hour > 23) return null;
  if (minute < 0 || minute > 59) return null;

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  if (day < 1 || day > daysInMonth) return null;

  // Create Date strictly as GMT+0700 (Asia/Jakarta)
  // ISO string layout: YYYY-MM-DDTHH:mm:00.000+07:00
  const yyyy = year.toString();
  const mm = (month + 1).toString().padStart(2, "0");
  const dd = day.toString().padStart(2, "0");
  const hh = hour.toString().padStart(2, "0");
  const min = minute.toString().padStart(2, "0");

  const d = new Date(`${yyyy}-${mm}-${dd}T${hh}:${min}:00.000+07:00`);
  if (isNaN(d.getTime())) return null;

  return d;
}

function parseStrictMoney(str: string): bigint {
  const t = str.trim();

  // Accepted strict formats: "50279", "50.279", "Rp 50.279", "Rp50279"
  // Reject arbitrary letters, decimals, or negative numbers.
  const regex = /^(?:Rp\s*)?(\d{1,3}(?:\.\d{3})*|\d+)$/;
  const match = t.match(regex);
  if (!match || !match[1]) {
    throw new Error("Invalid money format");
  }

  const cleaned = match[1].replace(/\./g, "");
  return BigInt(cleaned);
}
