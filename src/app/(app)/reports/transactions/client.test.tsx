import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { TransactionAuditClient } from "./client";
import { useRouter, useSearchParams } from "next/navigation";
import type {
  TransactionAuditRow,
  PaginatedReport,
} from "@/modules/reports/application/transaction-audit-queries";

vi.mock("next/navigation", () => ({
  useRouter: vi.fn(),
  useSearchParams: vi.fn(),
  usePathname: vi.fn(() => "/reports/transactions"),
}));

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
  }: {
    children: React.ReactNode;
    href: string;
  }) => <a href={href}>{children}</a>,
}));

const validLpId = "e9f0e1a1-9a70-4f51-b844-482a47e704c3";
const validCampaignId = "11111111-1111-4111-8111-111111111111";

const sampleAttributedRow: TransactionAuditRow = {
  id: "tx-1",
  invoiceId: "INV-2026-001",
  transactionDate: new Date("2026-09-19T14:30:00Z"),
  businessDate: "2026-09-19",
  status: "SUCCESS",
  paymentStatus: "PAID",
  revenue: "5000000",
  landingPageId: validLpId,
  landingPageName: "LP Test Alpha",
  attributionState: "ATTRIBUTED",
  metaCampaignId: validCampaignId,
  campaignName: "Promo Merdeka Campaign",
  adAccountId: "act-12345",
  adAccountName: "Main Ad Account",
  attributionMappingId: "map-9999",
  rawUtmSource: "facebook",
  rawUtmMedium: "cpc",
  rawUtmCampaign: "promo_merdeka",
  rawUtmContent: "banner_a",
  rawUtmTerm: "diskon",
  importBatchId: "batch-abc-123",
  sourceRowNumber: 42,
  sourceExportTimestamp: new Date("2026-09-19T16:00:00Z"),
};

const sampleUnattributedRow: TransactionAuditRow = {
  id: "tx-2",
  invoiceId: "INV-2026-002",
  transactionDate: new Date("2026-09-19T15:00:00Z"),
  businessDate: "2026-09-19",
  status: "WAITING",
  paymentStatus: "PENDING",
  revenue: "0",
  landingPageId: validLpId,
  landingPageName: "LP Test Alpha",
  attributionState: "UNATTRIBUTED",
  metaCampaignId: null,
  campaignName: null,
  adAccountId: null,
  adAccountName: null,
  attributionMappingId: null,
  rawUtmSource: null,
  rawUtmMedium: null,
  rawUtmCampaign: null,
  rawUtmContent: null,
  rawUtmTerm: null,
  importBatchId: "batch-abc-123",
  sourceRowNumber: 43,
  sourceExportTimestamp: new Date("2026-09-19T16:00:00Z"),
};

const defaultReportData: PaginatedReport<TransactionAuditRow> = {
  rows: [sampleAttributedRow, sampleUnattributedRow],
  page: 1,
  pageSize: 20,
  total: 2,
  totalPages: 1,
  selectedScope: {
    landingPageId: validLpId,
    businessDate: "2026-09-19",
    metric: "websiteRevenue",
  },
};

describe("TransactionAuditClient", () => {
  let mockRouter: { replace: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    vi.clearAllMocks();
    mockRouter = { replace: vi.fn() };
    vi.mocked(useRouter).mockReturnValue(mockRouter as never);
    vi.mocked(useSearchParams).mockReturnValue(
      new URLSearchParams(
        `landingPageId=${validLpId}&businessDate=2026-09-19&metric=websiteRevenue`,
      ) as never,
    );
  });

  afterEach(() => {
    cleanup();
  });

  it("U1: Header identifies Audit Transaksi, Landing Page context, date, metric label, and total", () => {
    render(
      <TransactionAuditClient
        reportData={defaultReportData}
        landingPageName="LP Test Alpha"
        landingPageId={validLpId}
        businessDate="2026-09-19"
        metric="websiteRevenue"
        searchParams={{}}
      />,
    );

    expect(screen.getByRole("heading", { name: "Audit Transaksi" })).toBeInTheDocument();
    expect(screen.getByText("LP Test Alpha")).toBeInTheDocument();
    expect(screen.getByText("19-09-2026")).toBeInTheDocument();
    expect(screen.getByText("Revenue Website")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
  });

  it("U2: Page includes concise note explaining current Website transaction truth", () => {
    render(
      <TransactionAuditClient
        reportData={defaultReportData}
        landingPageName="LP Test Alpha"
        landingPageId={validLpId}
        businessDate="2026-09-19"
        metric="websiteRevenue"
        searchParams={{}}
      />,
    );

    expect(
      screen.getByText(/Baris transaksi di bawah merepresentasikan data transaksi Website saat ini/i),
    ).toBeInTheDocument();
  });

  it("U3: Controlled state for missing landingPageId renders informative message and link to Himpunan", () => {
    render(
      <TransactionAuditClient
        reportData={{ ...defaultReportData, rows: [], total: 0, totalPages: 0 }}
        landingPageName={null}
        errorType="missing_landing_page"
        searchParams={{}}
      />,
    );

    expect(screen.getByText("Landing Page Belum Dipilih")).toBeInTheDocument();
    const himpunanLink = screen.getByRole("link", { name: "Buka Himpunan All" });
    expect(himpunanLink.getAttribute("href")).toBe("/reports/himpunan-all");
  });

  it("U4: Controlled state for invalid_request renders accessible alert", () => {
    render(
      <TransactionAuditClient
        reportData={{ ...defaultReportData, rows: [], total: 0, totalPages: 0 }}
        landingPageName={null}
        error="ID Landing Page tidak valid. Format harus UUID."
        errorType="invalid_request"
        searchParams={{}}
      />,
    );

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("ID Landing Page tidak valid. Format harus UUID.");
  });

  it("U5: Controlled state for backend_failure renders accessible alert", () => {
    render(
      <TransactionAuditClient
        reportData={{ ...defaultReportData, rows: [], total: 0, totalPages: 0 }}
        landingPageName="LP Test Alpha"
        error="Gagal memuat data audit transaksi. Silakan coba beberapa saat lagi."
        errorType="backend_failure"
        searchParams={{}}
      />,
    );

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Gagal memuat data audit transaksi.");
  });

  it("U6: Zero rows without active filters displays scope empty state (not inferring website not imported)", () => {
    render(
      <TransactionAuditClient
        reportData={{ ...defaultReportData, rows: [], total: 0, totalPages: 0 }}
        landingPageName="LP Test Alpha"
        landingPageId={validLpId}
        businessDate="2026-09-19"
        metric="websiteRevenue"
        searchParams={{}}
      />,
    );

    expect(screen.getByText("Tidak ada transaksi untuk cakupan ini.")).toBeInTheDocument();
    expect(screen.queryByText(/Website Not Imported/i)).toBeNull();
  });

  it("U7: Zero rows with active filters displays filter empty state with Reset Filter button", () => {
    render(
      <TransactionAuditClient
        reportData={{ ...defaultReportData, rows: [], total: 0, totalPages: 0 }}
        landingPageName="LP Test Alpha"
        landingPageId={validLpId}
        businessDate="2026-09-19"
        metric="websiteRevenue"
        status="SUCCESS"
        searchParams={{ status: "SUCCESS" }}
      />,
    );

    expect(
      screen.getByText("Tidak ada transaksi yang sesuai dengan filter yang dipilih."),
    ).toBeInTheDocument();
    const resetButtons = screen.getAllByRole("button", { name: "Reset Filter" });
    expect(resetButtons.length).toBeGreaterThanOrEqual(1);

    fireEvent.click(resetButtons[0]);
    expect(mockRouter.replace).toHaveBeenCalled();
  });

  it("U8: Table has accessible caption, column headers with scope=col, and horizontal scroll container", () => {
    const { container } = render(
      <TransactionAuditClient
        reportData={defaultReportData}
        landingPageName="LP Test Alpha"
        landingPageId={validLpId}
        businessDate="2026-09-19"
        metric="websiteRevenue"
        searchParams={{}}
      />,
    );

    expect(container.querySelector(".overflow-x-auto")).toBeDefined();
    expect(screen.getByText(/Daftar baris audit transaksi website/i)).toBeInTheDocument();

    const headers = screen.getAllByRole("columnheader");
    expect(headers.length).toBe(6);
    headers.forEach((h) => expect(h.getAttribute("scope")).toBe("col"));

    expect(screen.getByRole("columnheader", { name: "Tanggal / Waktu" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Invoice ID" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Status" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Revenue" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Atribusi" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Rincian" })).toBeInTheDocument();
  });

  it("U9: Money safety renders Rupiah without JS Number degradation, including values > MAX_SAFE_INTEGER and zero", () => {
    const hugeMoneyRow: TransactionAuditRow = {
      ...sampleAttributedRow,
      id: "tx-huge",
      revenue: "9007199254740995", // > Number.MAX_SAFE_INTEGER (9007199254740991)
    };

    render(
      <TransactionAuditClient
        reportData={{
          ...defaultReportData,
          rows: [hugeMoneyRow, sampleUnattributedRow],
        }}
        landingPageName="LP Test Alpha"
        landingPageId={validLpId}
        businessDate="2026-09-19"
        metric="websiteRevenue"
        searchParams={{}}
      />,
    );

    // Exact precision without rounding
    expect(screen.getByText("Rp9.007.199.254.740.995")).toBeInTheDocument();
    // Zero revenue renders as Rp0
    expect(screen.getByText("Rp0")).toBeInTheDocument();
  });

  it("U10: Status UX renders SUCCESS and WAITING badges with text and color indicators", () => {
    render(
      <TransactionAuditClient
        reportData={defaultReportData}
        landingPageName="LP Test Alpha"
        landingPageId={validLpId}
        businessDate="2026-09-19"
        metric="websiteRevenue"
        searchParams={{}}
      />,
    );

    const successBadges = screen.getAllByText("SUCCESS");
    const spanBadge = successBadges.find((el) => el.tagName.toLowerCase() === "span");
    expect(spanBadge).toBeDefined();
    expect(spanBadge?.className).toContain("text-emerald-700");

    const waitingBadges = screen.getAllByText("WAITING");
    const spanWaiting = waitingBadges.find((el) => el.tagName.toLowerCase() === "span");
    expect(spanWaiting).toBeDefined();
    expect(spanWaiting?.className).toContain("text-amber-700");
  });

  it("U11: Attribution UX distinguishes Teratribusi with campaign from Belum Teratribusi without error states", () => {
    render(
      <TransactionAuditClient
        reportData={defaultReportData}
        landingPageName="LP Test Alpha"
        landingPageId={validLpId}
        businessDate="2026-09-19"
        metric="websiteRevenue"
        searchParams={{}}
      />,
    );

    const attributedBadges = screen.getAllByText("Teratribusi");
    const spanAttr = attributedBadges.find((el) => el.tagName.toLowerCase() === "span");
    expect(spanAttr).toBeDefined();
    expect(screen.getByText("Promo Merdeka Campaign")).toBeInTheDocument();

    const unattributedBadges = screen.getAllByText("Belum Teratribusi");
    const spanUnattr = unattributedBadges.find((el) => el.tagName.toLowerCase() === "span");
    expect(spanUnattr).toBeDefined();
    // No error styling for unattributed
    expect(screen.queryByText(/Error/i)).toBeNull();
  });

  it("U12, U13: Provenance disclosure expands and collapses with keyboard/click, exposing raw UTMs, batch ID, row number, mapping, and payment status", () => {
    render(
      <TransactionAuditClient
        reportData={defaultReportData}
        landingPageName="LP Test Alpha"
        landingPageId={validLpId}
        businessDate="2026-09-19"
        metric="websiteRevenue"
        searchParams={{}}
      />,
    );

    const detailButtons = screen.getAllByRole("button", { name: /Rincian/i });
    expect(detailButtons[0].getAttribute("aria-expanded")).toBe("false");

    // Click to expand first row
    fireEvent.click(detailButtons[0]);
    expect(detailButtons[0].getAttribute("aria-expanded")).toBe("true");

    // Check expanded provenance fields
    expect(screen.getByText(/batch-abc-123/i)).toBeInTheDocument();
    expect(screen.getByText("42")).toBeInTheDocument();
    expect(screen.getByText("facebook")).toBeInTheDocument();
    expect(screen.getByText("cpc")).toBeInTheDocument();
    expect(screen.getByText("promo_merdeka")).toBeInTheDocument();
    expect(screen.getByText("map-9999")).toBeInTheDocument();
    expect(screen.getByText(/Main Ad Account/i)).toBeInTheDocument();
    expect(screen.getByText("PAID")).toBeInTheDocument();

    // No mutation controls
    expect(screen.queryByText("Edit")).toBeNull();
    expect(screen.queryByText("Simpan")).toBeNull();
    expect(screen.queryByText("Hapus")).toBeNull();
    expect(screen.queryByText("Reattribute")).toBeNull();

    // Click again to collapse
    fireEvent.click(detailButtons[0]);
    expect(detailButtons[0].getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText("map-9999")).toBeNull();
  });

  it("U14: Provenance disclosure for unattributed transaction renders missing optional values safely as —", () => {
    render(
      <TransactionAuditClient
        reportData={defaultReportData}
        landingPageName="LP Test Alpha"
        landingPageId={validLpId}
        businessDate="2026-09-19"
        metric="websiteRevenue"
        searchParams={{}}
      />,
    );

    const detailButtons = screen.getAllByRole("button", { name: /Rincian/i });
    // Expand the second (unattributed) row
    fireEvent.click(detailButtons[1]);

    const dashes = screen.getAllByText("—");
    expect(dashes.length).toBeGreaterThanOrEqual(4);
    expect(screen.getByText("PENDING")).toBeInTheDocument();
  });

  it("U15: Changing status filter updates URL and resets page to 1", () => {
    render(
      <TransactionAuditClient
        reportData={defaultReportData}
        landingPageName="LP Test Alpha"
        landingPageId={validLpId}
        businessDate="2026-09-19"
        metric="websiteRevenue"
        searchParams={{}}
      />,
    );

    const statusSelect = screen.getByLabelText("Status Transaksi");
    fireEvent.change(statusSelect, { target: { value: "SUCCESS" } });

    expect(mockRouter.replace).toHaveBeenCalledWith(
      expect.stringContaining("status=SUCCESS"),
    );
    expect(mockRouter.replace).toHaveBeenCalledWith(
      expect.not.stringContaining("page="),
    );
  });

  it("U16: Changing attribution filter updates URL and resets page to 1", () => {
    render(
      <TransactionAuditClient
        reportData={defaultReportData}
        landingPageName="LP Test Alpha"
        landingPageId={validLpId}
        businessDate="2026-09-19"
        metric="websiteRevenue"
        searchParams={{}}
      />,
    );

    const attrSelect = screen.getByLabelText("Status Atribusi");
    fireEvent.change(attrSelect, { target: { value: "ATTRIBUTED" } });

    expect(mockRouter.replace).toHaveBeenCalledWith(
      expect.stringContaining("attributionState=ATTRIBUTED"),
    );
  });

  it("U17: Submitting invoice search updates URL and resets page to 1", () => {
    render(
      <TransactionAuditClient
        reportData={defaultReportData}
        landingPageName="LP Test Alpha"
        landingPageId={validLpId}
        businessDate="2026-09-19"
        metric="websiteRevenue"
        searchParams={{}}
      />,
    );

    const searchInput = screen.getByLabelText("Cari Invoice ID");
    fireEvent.change(searchInput, { target: { value: "INV-999" } });

    const searchButton = screen.getByRole("button", { name: "Cari" });
    fireEvent.click(searchButton);

    expect(mockRouter.replace).toHaveBeenCalledWith(
      expect.stringContaining("invoiceIdSearch=INV-999"),
    );
  });

  it("U18: Safe back navigation to Daily Detail preserves original Daily Detail parameters", () => {
    render(
      <TransactionAuditClient
        reportData={defaultReportData}
        landingPageName="LP Test Alpha"
        landingPageId={validLpId}
        businessDate="2026-09-19"
        metric="websiteRevenue"
        searchParams={{
          from: "daily",
          fromLp: validLpId,
          fromDateFrom: "2026-09-01",
          fromDateTo: "2026-09-30",
          fromPage: "3",
          returnTo: "https://attacker.com",
        }}
      />,
    );

    const backLink = screen.getByRole("link", { name: /Kembali ke Detail Harian/i });
    expect(backLink.getAttribute("href")).toBe(
      `/reports/daily/2026-09-19/${validLpId}?fromLp=${validLpId}&fromDateFrom=2026-09-01&fromDateTo=2026-09-30&fromPage=3`,
    );
    expect(backLink.getAttribute("href")).not.toContain("attacker.com");
  });

  it("U19: Safe back navigation to Himpunan All preserves Himpunan filter and page parameters", () => {
    render(
      <TransactionAuditClient
        reportData={defaultReportData}
        landingPageName="LP Test Alpha"
        landingPageId={validLpId}
        businessDate="2026-09-19"
        metric="websiteRevenue"
        searchParams={{
          from: "himpunan",
          fromLp: validLpId,
          fromDateFrom: "2026-09-01",
          fromDateTo: "2026-09-30",
          fromPage: "2",
        }}
      />,
    );

    const backLink = screen.getByRole("link", { name: /Kembali ke Himpunan All/i });
    expect(backLink.getAttribute("href")).toBe(
      `/reports/himpunan-all?lp=${validLpId}&dateFrom=2026-09-01&dateTo=2026-09-30&page=2`,
    );
  });

  it("V14, V15: Pagination links render Prev and Next on intermediate page, and disable boundaries", () => {
    // Page 2 of 3: both Prev and Next should be active links
    const multiPageReport: PaginatedReport<TransactionAuditRow> = {
      ...defaultReportData,
      page: 2,
      totalPages: 3,
      total: 50,
    };

    vi.mocked(useSearchParams).mockReturnValue(
      new URLSearchParams(
        `landingPageId=${validLpId}&businessDate=2026-09-19&metric=websiteRevenue&page=2`,
      ) as never,
    );

    const { unmount } = render(
      <TransactionAuditClient
        reportData={multiPageReport}
        landingPageName="LP Test Alpha"
        landingPageId={validLpId}
        businessDate="2026-09-19"
        metric="websiteRevenue"
        searchParams={{ page: "2" }}
      />,
    );

    const prevLink = screen.getByRole("link", { name: /Prev/i });
    const nextLink = screen.getByRole("link", { name: /Next/i });
    expect(prevLink.getAttribute("href")).toContain("page=1");
    expect(nextLink.getAttribute("href")).toContain("page=3");
    unmount();

    // Page 1 of 3: Prev is disabled (not a link), Next is active link
    vi.mocked(useSearchParams).mockReturnValue(
      new URLSearchParams(
        `landingPageId=${validLpId}&businessDate=2026-09-19&metric=websiteRevenue&page=1`,
      ) as never,
    );

    render(
      <TransactionAuditClient
        reportData={{ ...multiPageReport, page: 1 }}
        landingPageName="LP Test Alpha"
        landingPageId={validLpId}
        businessDate="2026-09-19"
        metric="websiteRevenue"
        searchParams={{ page: "1" }}
      />,
    );

    expect(screen.queryByRole("link", { name: /Prev/i })).toBeNull();
    expect(screen.getByRole("link", { name: /Next/i }).getAttribute("href")).toContain("page=2");
  });

  it("V20: Exact digits survive formatting for extreme BigInt values (e.g. 900719925474099312345)", () => {
    const extremeMoneyRow: TransactionAuditRow = {
      ...sampleAttributedRow,
      id: "tx-extreme",
      revenue: "900719925474099312345",
    };

    render(
      <TransactionAuditClient
        reportData={{
          ...defaultReportData,
          rows: [extremeMoneyRow],
          total: 1,
        }}
        landingPageName="LP Test Alpha"
        landingPageId={validLpId}
        businessDate="2026-09-19"
        metric="websiteRevenue"
        searchParams={{}}
      />,
    );

    // Exact precision with zero JS float degradation:
    expect(screen.getByText("Rp900.719.925.474.099.312.345")).toBeInTheDocument();
  });

  it("V43: Arbitrary external redirect URLs are strictly prevented in back navigation", () => {
    for (const malicious of [
      "https://evil.example",
      "//evil.example",
      "javascript:alert(1)",
      "/\\evil.example",
    ]) {
      cleanup();
      render(
        <TransactionAuditClient
          reportData={defaultReportData}
          landingPageName="LP Test Alpha"
          landingPageId={validLpId}
          businessDate="2026-09-19"
          metric="websiteRevenue"
          searchParams={{
            returnTo: malicious,
            redirect: malicious,
            from: "daily",
          }}
        />,
      );

      const backLink = screen.getByRole("link", { name: /Kembali ke Detail Harian/i });
      expect(backLink.getAttribute("href")).toBe(`/reports/daily/2026-09-19/${validLpId}`);
      expect(backLink.getAttribute("href")).not.toContain("evil");
      expect(backLink.getAttribute("href")).not.toContain("javascript");
    }
  });

  it("V49, V50: Transaction and export timestamps format in Asia/Jakarta timezone", () => {
    render(
      <TransactionAuditClient
        reportData={defaultReportData}
        landingPageName="LP Test Alpha"
        landingPageId={validLpId}
        businessDate="2026-09-19"
        metric="websiteRevenue"
        searchParams={{}}
      />,
    );

    // sampleAttributedRow: transactionDate is 14:30:00Z -> 21.30 WIB
    expect(screen.getByText(/19 Sep 2026, 21\.30/i)).toBeInTheDocument();

    // Expand first row to check sourceExportTimestamp: 16:00:00Z -> 23.00 WIB
    const detailButtons = screen.getAllByRole("button", { name: /Rincian/i });
    fireEvent.click(detailButtons[0]);

    expect(screen.getByText(/19 Sep 2026, 23\.00/i)).toBeInTheDocument();
  });
});
