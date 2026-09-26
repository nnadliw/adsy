import * as xlsx from "xlsx";
import {
  DailyReportQueriesService,
  DailyReportRow,
  GetDailyReportParams,
} from "./daily-report-queries";

export const HIMPUNAN_EXPORT_HEADERS = [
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
] as const;

export class HimpunanExportService {
  constructor(private readonly queriesService: DailyReportQueriesService) {}

  async generateExport(
    params: Omit<GetDailyReportParams, "page" | "pageSize">,
  ): Promise<Buffer> {
    const allRows: DailyReportRow[] = [];
    let currentPage = 1;
    let totalPages = 1;
    const MAX_PAGES = 1000;
    const PAGE_SIZE = 100;

    do {
      if (currentPage > MAX_PAGES) {
        throw new Error(
          `Export limit exceeded: Total pages exceeds maximum allowed pages (${MAX_PAGES}).`,
        );
      }

      const result = await this.queriesService.getHimpunanAllReport({
        ...params,
        page: currentPage,
        pageSize: PAGE_SIZE,
      });

      totalPages = result.totalPages;
      if (totalPages > MAX_PAGES) {
        throw new Error(
          `Export limit exceeded: Total pages (${totalPages}) exceeds maximum allowed pages (${MAX_PAGES}).`,
        );
      }

      allRows.push(...result.rows);
      currentPage++;
    } while (currentPage <= totalPages);

    // Format for Excel
    const excelRows = allRows.map((row) => this.formatRow(row));

    const worksheet = xlsx.utils.json_to_sheet(excelRows, {
      header: HIMPUNAN_EXPORT_HEADERS as unknown as string[],
    });
    const workbook = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(workbook, worksheet, "Himpunan All");

    return xlsx.write(workbook, { type: "buffer", bookType: "xlsx" });
  }

  private formatRow(row: DailyReportRow) {
    // protect against formula injection for strings
    const safeString = (val: string) => {
      if (/^[=+\-@]/.test(val)) return "'" + val;
      return val;
    };

    const safeNumber = (val: string | null) => {
      if (val === null) return undefined; // missing -> blank
      const bn = BigInt(val);
      if (
        bn > BigInt(Number.MAX_SAFE_INTEGER) ||
        bn < BigInt(Number.MIN_SAFE_INTEGER)
      ) {
        return bn.toString(); // safe range fallback
      }
      return Number(bn);
    };

    const safeRatio = (val: string | null) => {
      if (val === null) return undefined;
      return Number(val);
    };

    const safeCount = (val: number | null) => {
      if (val === null) return undefined;
      return val;
    };

    return {
      Tanggal: row.businessDate,
      "Landing Page": safeString(row.landingPageName),
      "Success Revenue": safeNumber(row.successRevenue),
      "Waiting Revenue": safeNumber(row.waitingRevenue),
      "Website Revenue": safeNumber(row.websiteRevenue),
      "Meta Conversion Value": safeNumber(row.metaConversionValue),
      "Conversion Value Gap": safeNumber(row.conversionValueGap),
      "Success Revenue Rate": safeRatio(row.successRevenueRate),
      "Success Leads": safeCount(row.successLeads),
      "Waiting Leads": safeCount(row.waitingLeads),
      "Website Acquisition": safeCount(row.websiteAcquisition),
      "Meta Leads": safeCount(row.metaLeads),
      "Acquisition Gap": safeCount(row.acquisitionGap),
      "Success Acquisition Rate": safeRatio(row.successAcquisitionRate),
      Spend: safeNumber(row.spend),
      "Spend Rate": safeRatio(row.spendRate),
      "Meta ROAS": safeRatio(row.metaRoas),
      "Website ROAS": safeRatio(row.websiteRoas),
      "Success ROAS": safeRatio(row.successRoas),
    };
  }
}
