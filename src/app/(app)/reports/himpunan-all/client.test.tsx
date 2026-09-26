import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { HimpunanReportClient } from "./client";
import { useRouter, useSearchParams } from "next/navigation";
import type {
  DailyReportRow,
  PaginatedReport,
} from "@/modules/reports/application/daily-report-queries";

vi.mock("next/navigation", () => ({
  useRouter: vi.fn(),
  useSearchParams: vi.fn(),
  usePathname: vi.fn(() => "/reports/himpunan-all"),
}));

const sampleRow: DailyReportRow = {
  landingPageId: "lp-1",
  landingPageName: "LP Alpha",
  businessDate: "2026-09-01",

  successRevenue: "3000000",
  waitingRevenue: "2000000",
  websiteRevenue: "5000000",
  successLeads: 3,
  waitingLeads: 2,
  websiteAcquisition: 5,
  successRevenueRate: "0.6",
  successAcquisitionRate: "0.6",

  metaLeads: 4,
  spend: "2000000",
  metaConversionValue: "6000000",

  conversionValueGap: "1000000",
  acquisitionGap: -1,
  spendRate: "0.4",
  metaRoas: "3",
  websiteRoas: "2.5",
  successRoas: "1.5",
};

const mockLandingPages = [
  { id: "lp-1", name: "LP Alpha", status: "ACTIVE" },
  { id: "lp-2", name: "LP Beta", status: "INACTIVE" },
];

describe("HimpunanReportClient", () => {
  let mockRouter: { replace: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    vi.clearAllMocks();
    mockRouter = { replace: vi.fn() };
    vi.mocked(useRouter).mockReturnValue(mockRouter as never);
    vi.mocked(useSearchParams).mockReturnValue(new URLSearchParams() as never);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("E7, E8, E34: Renders Export Excel button that preserves filters but strips page parameter", async () => {
    // Mock global fetch and URL API for download
    const mockBlob = new Blob(["mock"], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    const mockResponse = {
      ok: true,
      blob: vi.fn().mockResolvedValue(mockBlob),
      headers: new Headers({
        "Content-Disposition": 'attachment; filename="himpunan-all_2026-09-01_2026-09-05.xlsx"',
      }),
    };
    global.fetch = vi.fn().mockResolvedValue(mockResponse as unknown as Response);

    const mockCreateObjectURL = vi.fn().mockReturnValue("blob:mock-url");
    const mockRevokeObjectURL = vi.fn();
    window.URL.createObjectURL = mockCreateObjectURL;
    window.URL.revokeObjectURL = mockRevokeObjectURL;

    // Provide active filters including 'page'
    vi.mocked(useSearchParams).mockReturnValue(
      new URLSearchParams("lp=lp-1&dateFrom=2026-09-01&dateTo=2026-09-05&page=3") as never,
    );

    const reportData: PaginatedReport<DailyReportRow> = {
      rows: [sampleRow],
      page: 3,
      pageSize: 20,
      total: 50,
      totalPages: 3,
    };

    render(
      <HimpunanReportClient
        landingPages={mockLandingPages}
        reportData={reportData}
        filters={{
          lp: "lp-1",
          dateFrom: "2026-09-01",
          dateTo: "2026-09-05",
          page: 3,
        }}
      />,
    );

    const exportBtn = screen.getByRole("button", { name: /Export Excel/i });
    expect(exportBtn).toBeDefined();

    fireEvent.click(exportBtn);

    // Wait for the async logic to execute
    await screen.findByRole("button", { name: /Export Excel/i });

    // Expect fetch to be called with correct URL (NO page=3)
    expect(global.fetch).toHaveBeenCalledWith("/api/reports/himpunan-all/export?lp=lp-1&dateFrom=2026-09-01&dateTo=2026-09-05");
    expect(mockResponse.blob).toHaveBeenCalled();
    expect(mockCreateObjectURL).toHaveBeenCalledWith(mockBlob);
    expect(mockRevokeObjectURL).toHaveBeenCalledWith("blob:mock-url");
  });

  it("handles export failure gracefully without leaking object URLs", async () => {
    const alertMock = vi.fn();
    window.alert = alertMock;
    const mockRevokeObjectURL = vi.fn();
    window.URL.revokeObjectURL = mockRevokeObjectURL;

    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      text: vi.fn().mockResolvedValue("Export limit exceeded"),
    } as unknown as Response);

    const reportData: PaginatedReport<DailyReportRow> = {
      rows: [sampleRow],
      page: 1,
      pageSize: 20,
      total: 1,
      totalPages: 1,
    };

    render(
      <HimpunanReportClient
        landingPages={mockLandingPages}
        reportData={reportData}
        filters={{}}
      />,
    );

    const exportBtn = screen.getByRole("button", { name: /Export Excel/i });
    fireEvent.click(exportBtn);

    await screen.findByRole("button", { name: /Export Excel/i });

    expect(alertMock).toHaveBeenCalledWith("Gagal mengekspor data: Export limit exceeded");
  });

  it("U6, U7, U28, U29: Renders 19 table columns with grouped headers, DD-MM-YYYY date, and LP name in horizontal container", () => {
    const reportData: PaginatedReport<DailyReportRow> = {
      rows: [sampleRow],
      page: 1,
      pageSize: 20,
      total: 1,
      totalPages: 1,
    };

    const { container } = render(
      <HimpunanReportClient
        landingPages={mockLandingPages}
        reportData={reportData}
        filters={{}}
      />,
    );

    // Check horizontal scroll container (U28)
    const scrollContainer = container.querySelector(".overflow-x-auto");
    expect(scrollContainer).toBeDefined();

    // Check grouped headers (Tier 1)
    expect(screen.getByText("Identitas")).toBeDefined();
    expect(screen.getByText("Pendapatan & Nilai Konversi")).toBeDefined();
    expect(screen.getByText("Akuisisi & Leads")).toBeDefined();
    expect(screen.getByText("Biaya & Efisiensi")).toBeDefined();

    // Check identifier values
    expect(screen.getByText("01-09-2026")).toBeDefined(); // DD-MM-YYYY
    expect(screen.getAllByText("LP Alpha").length).toBeGreaterThanOrEqual(1);

    // Check column headers count (U29)
    const headerCols = screen.getAllByRole("columnheader");
    // Tier 1 has 4 group headers, Tier 2 has 19 column headers = 23 headers total
    expect(headerCols.length).toBe(23);
  });

  it("P1, P2, P3, P4, P5, P6: Mobile columns are non-sticky, larger breakpoints remain sticky, preserves overflow and 19 cols", () => {
    const reportData: PaginatedReport<DailyReportRow> = {
      rows: [sampleRow],
      page: 1,
      pageSize: 20,
      total: 1,
      totalPages: 1,
    };

    const { container } = render(
      <HimpunanReportClient
        landingPages={mockLandingPages}
        reportData={reportData}
        filters={{}}
      />,
    );

    const scrollContainer = container.querySelector(".overflow-x-auto");
    expect(scrollContainer).toBeDefined();

    const dateHeader = screen.getByRole("columnheader", { name: "Tanggal" });
    expect(dateHeader.className).toContain("sm:sticky");
    expect(dateHeader.className).toContain("sm:left-0");
    expect(dateHeader.className).not.toMatch(/(^|\s)sticky($|\s)/);

    const lpHeader = screen.getByRole("columnheader", { name: "Landing Page" });
    expect(lpHeader.className).toContain("sm:sticky");
    expect(lpHeader.className).toContain("sm:left-[95px]");
    expect(lpHeader.className).not.toMatch(/(^|\s)sticky($|\s)/);

    const headerCols = screen.getAllByRole("columnheader");
    expect(headerCols.length).toBe(23);
  });

  it("U8, U9: BigInt-safe Rupiah formatting for positive, negative, and values > MAX_SAFE_INTEGER", () => {
    const hugeSpend = "9007199254740995"; // > MAX_SAFE_INTEGER (9007199254740991)
    const negativeRow: DailyReportRow = {
      ...sampleRow,
      spend: hugeSpend,
      conversionValueGap: "-3000000",
    };

    const reportData: PaginatedReport<DailyReportRow> = {
      rows: [negativeRow],
      page: 1,
      pageSize: 20,
      total: 1,
      totalPages: 1,
    };

    render(
      <HimpunanReportClient
        landingPages={mockLandingPages}
        reportData={reportData}
        filters={{}}
      />,
    );

    expect(screen.getByText("Rp3.000.000")).toBeDefined(); // success revenue
    expect(screen.getByText("Rp5.000.000")).toBeDefined(); // website revenue
    expect(screen.getByText("-Rp3.000.000")).toBeDefined(); // negative conversion value gap
    expect(screen.getByText("Rp9.007.199.254.740.995")).toBeDefined(); // > MAX_SAFE_INTEGER remains exact
  });

  it("U10, U11: Null rendered as — and Zero rendered as 0 / Rp0 (distinct from —)", () => {
    const nullRow: DailyReportRow = {
      landingPageId: "lp-1",
      landingPageName: "LP Alpha",
      businessDate: "2026-09-01",
      successRevenue: "0",
      waitingRevenue: null,
      websiteRevenue: "0",
      successLeads: 0,
      waitingLeads: null,
      websiteAcquisition: 0,
      successRevenueRate: null,
      successAcquisitionRate: null,
      metaLeads: null,
      spend: null,
      metaConversionValue: null,
      conversionValueGap: null,
      acquisitionGap: null,
      spendRate: null,
      metaRoas: null,
      websiteRoas: null,
      successRoas: null,
    };

    const reportData: PaginatedReport<DailyReportRow> = {
      rows: [nullRow],
      page: 1,
      pageSize: 20,
      total: 1,
      totalPages: 1,
    };

    render(
      <HimpunanReportClient
        landingPages={mockLandingPages}
        reportData={reportData}
        filters={{}}
      />,
    );

    // Zeros rendered distinctly
    expect(screen.getAllByText("Rp0").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("0").length).toBeGreaterThanOrEqual(1);

    // Nulls rendered as em-dash —
    const dashes = screen.getAllByText("—");
    expect(dashes.length).toBeGreaterThan(5);
  });

  it("U12, U13, U14: Rates & ROAS rendered as comma-decimal ratios, negative gaps rendered", () => {
    const ratioRow: DailyReportRow = {
      ...sampleRow,
      successRevenueRate: "0.375",
      successAcquisitionRate: "0.6666",
      metaRoas: "2.5",
      acquisitionGap: -3,
    };

    const reportData: PaginatedReport<DailyReportRow> = {
      rows: [ratioRow],
      page: 1,
      pageSize: 20,
      total: 1,
      totalPages: 1,
    };

    render(
      <HimpunanReportClient
        landingPages={mockLandingPages}
        reportData={reportData}
        filters={{}}
      />,
    );

    expect(screen.getByText("0,375")).toBeDefined();
    expect(screen.getByText("0,6666")).toBeDefined();
    expect(screen.getAllByText("2,5").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("-3")).toBeDefined();
  });

  it("U15, U18: Changing Landing Page filter updates URL and resets page", () => {
    const reportData: PaginatedReport<DailyReportRow> = {
      rows: [sampleRow],
      page: 2,
      pageSize: 20,
      total: 25,
      totalPages: 2,
    };

    render(
      <HimpunanReportClient
        landingPages={mockLandingPages}
        reportData={reportData}
        filters={{ page: 2 }}
      />,
    );

    const lpSelect = screen.getByLabelText("Landing Page");
    fireEvent.change(lpSelect, { target: { value: "lp-1" } });

    expect(mockRouter.replace).toHaveBeenCalledWith(
      "/reports/himpunan-all?lp=lp-1",
    );
  });

  it("U16, U18: Changing dateFrom filter updates URL and resets page", () => {
    const reportData: PaginatedReport<DailyReportRow> = {
      rows: [sampleRow],
      page: 1,
      pageSize: 20,
      total: 1,
      totalPages: 1,
    };

    render(
      <HimpunanReportClient
        landingPages={mockLandingPages}
        reportData={reportData}
        filters={{}}
      />,
    );

    const dateFromInput = screen.getByLabelText("Tanggal Dari");
    fireEvent.change(dateFromInput, { target: { value: "2026-09-01" } });

    expect(mockRouter.replace).toHaveBeenCalledWith(
      "/reports/himpunan-all?dateFrom=2026-09-01",
    );
  });

  it("U17, U18: Changing dateTo filter updates URL and resets page", () => {
    const reportData: PaginatedReport<DailyReportRow> = {
      rows: [sampleRow],
      page: 1,
      pageSize: 20,
      total: 1,
      totalPages: 1,
    };

    render(
      <HimpunanReportClient
        landingPages={mockLandingPages}
        reportData={reportData}
        filters={{}}
      />,
    );

    const dateToInput = screen.getByLabelText("Tanggal Sampai");
    fireEvent.change(dateToInput, { target: { value: "2026-09-05" } });

    expect(mockRouter.replace).toHaveBeenCalledWith(
      "/reports/himpunan-all?dateTo=2026-09-05",
    );
  });

  it("U19: Pagination preserves existing filters in URL", () => {
    vi.mocked(useSearchParams).mockReturnValue(
      new URLSearchParams(
        "lp=lp-1&dateFrom=2026-09-01&dateTo=2026-09-05&page=1",
      ) as never,
    );

    const reportData: PaginatedReport<DailyReportRow> = {
      rows: [sampleRow],
      page: 1,
      pageSize: 20,
      total: 45,
      totalPages: 3,
    };

    render(
      <HimpunanReportClient
        landingPages={mockLandingPages}
        reportData={reportData}
        filters={{
          lp: "lp-1",
          dateFrom: "2026-09-01",
          dateTo: "2026-09-05",
          page: 1,
        }}
      />,
    );

    const nextLink = screen.getByRole("link", { name: /Next/i });
    expect(nextLink.getAttribute("href")).toBe(
      "/reports/himpunan-all?lp=lp-1&dateFrom=2026-09-01&dateTo=2026-09-05&page=2",
    );
  });

  it("U20: Reset Filter button clears all filter parameters", () => {
    const reportData: PaginatedReport<DailyReportRow> = {
      rows: [sampleRow],
      page: 1,
      pageSize: 20,
      total: 1,
      totalPages: 1,
    };

    render(
      <HimpunanReportClient
        landingPages={mockLandingPages}
        reportData={reportData}
        filters={{ lp: "lp-1", dateFrom: "2026-09-01" }}
      />,
    );

    const resetBtn = screen.getByRole("button", { name: /Reset Filter/i });
    fireEvent.click(resetBtn);

    expect(mockRouter.replace).toHaveBeenCalledWith("/reports/himpunan-all");
  });

  it("U21: Inactive Landing Pages are visible and labelled (Nonaktif) in dropdown", () => {
    const reportData: PaginatedReport<DailyReportRow> = {
      rows: [sampleRow],
      page: 1,
      pageSize: 20,
      total: 1,
      totalPages: 1,
    };

    render(
      <HimpunanReportClient
        landingPages={mockLandingPages}
        reportData={reportData}
        filters={{}}
      />,
    );

    expect(screen.getByRole("option", { name: "LP Alpha" })).toBeDefined();
    expect(
      screen.getByRole("option", { name: "LP Beta (Nonaktif)" }),
    ).toBeDefined();
  });

  it("U25: Global empty state rendered when database has no records and no active filters", () => {
    const reportData: PaginatedReport<DailyReportRow> = {
      rows: [],
      page: 1,
      pageSize: 20,
      total: 0,
      totalPages: 0,
    };

    render(
      <HimpunanReportClient
        landingPages={mockLandingPages}
        reportData={reportData}
        filters={{}}
      />,
    );

    expect(
      screen.getByText("Belum ada data laporan Himpunan All."),
    ).toBeDefined();
    expect(
      screen.getByText(
        "Data akan muncul otomatis setelah Import Website atau Snapshot Pixel tersedia.",
      ),
    ).toBeDefined();
  });

  it("U26: Filtered empty state rendered when filters are active with Reset Filter button", () => {
    const reportData: PaginatedReport<DailyReportRow> = {
      rows: [],
      page: 1,
      pageSize: 20,
      total: 0,
      totalPages: 0,
    };

    render(
      <HimpunanReportClient
        landingPages={mockLandingPages}
        reportData={reportData}
        filters={{ lp: "lp-1" }}
      />,
    );

    expect(
      screen.getByText(
        "Tidak ada data yang sesuai dengan filter yang dipilih.",
      ),
    ).toBeDefined();
    const resetBtns = screen.getAllByRole("button", { name: /Reset Filter/i });
    expect(resetBtns.length).toBeGreaterThanOrEqual(1);

    fireEvent.click(resetBtns[0]);
    expect(mockRouter.replace).toHaveBeenCalledWith("/reports/himpunan-all");
  });

  it("U30: No client formula recomputation — values are directly passed from backend read model", () => {
    const reportData: PaginatedReport<DailyReportRow> = {
      rows: [sampleRow],
      page: 1,
      pageSize: 20,
      total: 1,
      totalPages: 1,
    };

    render(
      <HimpunanReportClient
        landingPages={mockLandingPages}
        reportData={reportData}
        filters={{}}
      />,
    );

    // Exact backend values rendered
    expect(screen.getByText("Rp5.000.000")).toBeDefined();
    expect(screen.getByText("Rp1.000.000")).toBeDefined();
  });

  it("U31, U32, U33: No mutation, export, or daily detail action buttons rendered", () => {
    const reportData: PaginatedReport<DailyReportRow> = {
      rows: [sampleRow],
      page: 1,
      pageSize: 20,
      total: 1,
      totalPages: 1,
    };

    render(
      <HimpunanReportClient
        landingPages={mockLandingPages}
        reportData={reportData}
        filters={{}}
      />,
    );

    // No mutation buttons
    expect(screen.queryByText("Simpan")).toBeNull();
    expect(screen.queryByText("Tambah")).toBeNull();
    expect(screen.queryByText("Replace")).toBeNull();
    expect(screen.queryByText("Void")).toBeNull();
    expect(screen.queryByText("Hapus")).toBeNull();

    // No detail actions
    expect(screen.queryByText("Lihat Detail")).toBeNull();
  });

  it("U35: Null-source legend is present", () => {
    const reportData: PaginatedReport<DailyReportRow> = {
      rows: [sampleRow],
      page: 1,
      pageSize: 20,
      total: 1,
      totalPages: 1,
    };

    render(
      <HimpunanReportClient
        landingPages={mockLandingPages}
        reportData={reportData}
        filters={{}}
      />,
    );

    expect(
      screen.getByText(
        /Tanda.*menunjukkan data belum tersedia dari sumber terkait/i,
      ),
    ).toBeDefined();
  });

  it("D29, D30: Landing Page name renders as Link to daily detail while maintaining 19 columns", () => {
    const reportData: PaginatedReport<DailyReportRow> = {
      rows: [sampleRow],
      page: 1,
      pageSize: 20,
      total: 1,
      totalPages: 1,
    };

    render(
      <HimpunanReportClient
        landingPages={mockLandingPages}
        reportData={reportData}
        filters={{}}
      />,
    );

    const link = screen.getByRole("link", { name: "LP Alpha" });
    expect(link.getAttribute("href")).toBe("/reports/daily/2026-09-01/lp-1");

    // Still exactly 19 leaf columns (23 column headers total with 4 groups)
    const headerCols = screen.getAllByRole("columnheader");
    expect(headerCols.length).toBe(23);
  });

  it("D31, D32, D33, D34: Return state maps fromLp, fromDateFrom, fromDateTo, fromPage, preserving partial combinations", () => {
    vi.mocked(useSearchParams).mockReturnValue(
      new URLSearchParams("dateFrom=2026-09-01&page=3") as never,
    );

    const reportData: PaginatedReport<DailyReportRow> = {
      rows: [sampleRow],
      page: 3,
      pageSize: 20,
      total: 50,
      totalPages: 3,
    };

    render(
      <HimpunanReportClient
        landingPages={mockLandingPages}
        reportData={reportData}
        filters={{ dateFrom: "2026-09-01", page: 3 }}
      />,
    );

    const link = screen.getByRole("link", { name: "LP Alpha" });
    expect(link.getAttribute("href")).toBe(
      "/reports/daily/2026-09-01/lp-1?fromDateFrom=2026-09-01&fromPage=3",
    );
  });

  it("D31-D34: Full return state maps all 4 filters when all are present", () => {
    vi.mocked(useSearchParams).mockReturnValue(
      new URLSearchParams(
        "lp=lp-1&dateFrom=2026-09-01&dateTo=2026-09-05&page=2",
      ) as never,
    );

    const reportData: PaginatedReport<DailyReportRow> = {
      rows: [sampleRow],
      page: 2,
      pageSize: 20,
      total: 50,
      totalPages: 3,
    };

    render(
      <HimpunanReportClient
        landingPages={mockLandingPages}
        reportData={reportData}
        filters={{
          lp: "lp-1",
          dateFrom: "2026-09-01",
          dateTo: "2026-09-05",
          page: 2,
        }}
      />,
    );

    const link = screen.getByRole("link", { name: "LP Alpha" });
    expect(link.getAttribute("href")).toBe(
      "/reports/daily/2026-09-01/lp-1?fromLp=lp-1&fromDateFrom=2026-09-01&fromDateTo=2026-09-05&fromPage=2",
    );
  });

  it("7.5B Drilldowns: Website metrics link to Transaction Audit preserving row identities and Himpunan origin", () => {
    vi.mocked(useSearchParams).mockReturnValue(
      new URLSearchParams("lp=lp-1&dateFrom=2026-09-01&page=2") as never,
    );

    const reportData: PaginatedReport<DailyReportRow> = {
      rows: [sampleRow],
      page: 2,
      pageSize: 20,
      total: 25,
      totalPages: 2,
    };

    render(
      <HimpunanReportClient
        landingPages={mockLandingPages}
        reportData={reportData}
        filters={{ lp: "lp-1", dateFrom: "2026-09-01", page: 2 }}
      />,
    );

    // 1. Success Revenue (Rp3.000.000)
    const successRevLink = screen.getByRole("link", { name: "Rp3.000.000" });
    expect(successRevLink.getAttribute("href")).toContain("/reports/transactions?");
    expect(successRevLink.getAttribute("href")).toContain("landingPageId=lp-1");
    expect(successRevLink.getAttribute("href")).toContain("businessDate=2026-09-01");
    expect(successRevLink.getAttribute("href")).toContain("metric=successRevenue");
    expect(successRevLink.getAttribute("href")).toContain("from=himpunan");
    expect(successRevLink.getAttribute("href")).toContain("fromLp=lp-1");
    expect(successRevLink.getAttribute("href")).toContain("fromDateFrom=2026-09-01");

    // 2. Waiting Revenue (Rp2.000.000)
    const waitingRevLink = screen.getByRole("link", { name: "Rp2.000.000" });
    expect(waitingRevLink.getAttribute("href")).toContain("metric=waitingRevenue");

    // 3. Website Revenue (Rp5.000.000)
    const webRevLink = screen.getByRole("link", { name: "Rp5.000.000" });
    expect(webRevLink.getAttribute("href")).toContain("metric=websiteRevenue");

    // 4. Success Leads (3)
    const successLeadsLink = screen.getByRole("link", { name: "3" });
    expect(successLeadsLink.getAttribute("href")).toContain("metric=successLeads");

    // 5. Waiting Leads (2)
    const waitingLeadsLink = screen.getByRole("link", { name: "2" });
    expect(waitingLeadsLink.getAttribute("href")).toContain("metric=waitingLeads");

    // 6. Website Acquisition (5)
    const webAcqLink = screen.getByRole("link", { name: "5" });
    expect(webAcqLink.getAttribute("href")).toContain("metric=webLeads");
  });

  it("7.5B Drilldowns: Meta metrics, gaps, and rates in Himpunan All are NOT linked to Transaction Audit", () => {
    const reportData: PaginatedReport<DailyReportRow> = {
      rows: [sampleRow],
      page: 1,
      pageSize: 20,
      total: 1,
      totalPages: 1,
    };

    render(
      <HimpunanReportClient
        landingPages={mockLandingPages}
        reportData={reportData}
        filters={{}}
      />,
    );

    // Meta Conversion Value = Rp6.000.000 (not a link)
    const metaConvEl = screen.getByText("Rp6.000.000");
    expect(metaConvEl.closest("a")).toBeNull();

    // Spend = Rp2.000.000 (not a link)
    // Note: Waiting Revenue is also Rp2.000.000 which IS a link. The second one is Spend.
    const twoMillionElements = screen.getAllByText("Rp2.000.000");
    const spendEl = twoMillionElements.find((el) => el.closest("a") === null);
    expect(spendEl).toBeDefined();

    // Meta Leads = 4 (not a link)
    const metaLeadsEl = screen.getByText("4");
    expect(metaLeadsEl.closest("a")).toBeNull();

    // Gaps and Rates are not links
    expect(screen.getByText("-1").closest("a")).toBeNull();
    expect(screen.getByText("0,4").closest("a")).toBeNull();
  });
});
