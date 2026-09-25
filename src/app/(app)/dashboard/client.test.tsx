import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, within } from "@testing-library/react";
import { DashboardClient } from "./client";
import type { DashboardReport } from "@/modules/reports/application/dashboard-queries";

const mockPush = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: vi.fn(() => ({
    push: mockPush,
  })),
}));

describe("DashboardClient (Client Component)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  const createDummyReport = (
    overrides: Partial<DashboardReport> = {},
  ): DashboardReport => ({
    selectedDate: "2026-09-25",
    landingPageRows: [
      {
        landingPageId: "lp-1",
        landingPageName: "Landing Page 1",
        hasWebsiteData: true,
        hasMetaSnapshot: true,
      },
    ],
    completeness: {
      websiteState: "COMPLETE",
      metaState: "COMPLETE",
      relevantLandingPageCount: 1,
      websiteKnownLandingPageCount: 1,
      metaKnownLandingPageCount: 1,
    },
    latestSnapshotContext: {
      authoritativeSnapshotCount: 1,
      latestCapturedAt: "2026-09-25T14:32:00Z",
    },
    overview: {
      metaLeads: 10,
      webLeads: 8,
      trackingGap: 2,
      adSpend: "1000000",
      metaConversionValue: "3000000",
      websiteRevenue: "2500000",
    },
    roas: {
      metaRoas: "3",
      websiteRoas: "2.5",
      successRoas: "2",
    },
    campaignRows: [
      {
        adAccountId: "aa-1",
        adAccountName: "Ad Account Alpha",
        metaCampaignId: "mc-1",
        campaignName: "Campaign Alpha 1",
        metaLeads: 10,
        webLeads: 8,
        gap: 2,
        spend: "1000000",
        metaConversionValue: "3000000",
        metaRoas: "3",
        status: "COMPLETE",
      },
    ],
    ...overrides,
  });

  // DATE UI (U10 - U12)
  it("U10 — selected date rendered DD-MM-YYYY in header", () => {
    const report = createDummyReport({ selectedDate: "2026-09-25" });
    render(<DashboardClient report={report} />);

    expect(screen.getByText("25-09-2026")).toBeInTheDocument();
  });

  it("U11 — date input value uses YYYY-MM-DD", () => {
    const report = createDummyReport({ selectedDate: "2026-09-25" });
    render(<DashboardClient report={report} />);

    const dateInput = screen.getByLabelText("Pilih Tanggal:");
    expect(dateInput).toHaveValue("2026-09-25");
  });

  it("U12 — changing date updates URL with ?date= parameter", () => {
    const report = createDummyReport({ selectedDate: "2026-09-25" });
    render(<DashboardClient report={report} />);

    const dateInput = screen.getByLabelText("Pilih Tanggal:");
    fireEvent.change(dateInput, { target: { value: "2026-09-26" } });

    expect(mockPush).toHaveBeenCalledWith("/dashboard?date=2026-09-26");
  });

  // COMPLETENESS (U13 - U19)
  it("U13 — Website COMPLETE renders badge 'Sudah diimpor'", () => {
    const report = createDummyReport({
      completeness: {
        websiteState: "COMPLETE",
        metaState: "COMPLETE",
        relevantLandingPageCount: 2,
        websiteKnownLandingPageCount: 2,
        metaKnownLandingPageCount: 2,
      },
    });
    render(<DashboardClient report={report} />);

    // In completeness section
    const completenessSection = screen.getByRole("region", {
      name: "Status Kelengkapan Data",
    });
    expect(
      within(completenessSection).getByText("Sudah diimpor"),
    ).toBeInTheDocument();
  });

  it("U14 — Website PARTIAL renders badge 'Diimpor sebagian'", () => {
    const report = createDummyReport({
      completeness: {
        websiteState: "PARTIAL",
        metaState: "COMPLETE",
        relevantLandingPageCount: 2,
        websiteKnownLandingPageCount: 1,
        metaKnownLandingPageCount: 2,
      },
    });
    render(<DashboardClient report={report} />);

    const completenessSection = screen.getByRole("region", {
      name: "Status Kelengkapan Data",
    });
    expect(
      within(completenessSection).getByText("Diimpor sebagian"),
    ).toBeInTheDocument();
  });

  it("U15 — Website MISSING renders badge 'Belum diimpor'", () => {
    const report = createDummyReport({
      completeness: {
        websiteState: "MISSING",
        metaState: "COMPLETE",
        relevantLandingPageCount: 2,
        websiteKnownLandingPageCount: 0,
        metaKnownLandingPageCount: 2,
      },
    });
    render(<DashboardClient report={report} />);

    const completenessSection = screen.getByRole("region", {
      name: "Status Kelengkapan Data",
    });
    expect(
      within(completenessSection).getByText("Belum diimpor"),
    ).toBeInTheDocument();
  });

  it("U16 — Meta COMPLETE renders badge 'Snapshot tersedia'", () => {
    const report = createDummyReport({
      completeness: {
        websiteState: "COMPLETE",
        metaState: "COMPLETE",
        relevantLandingPageCount: 2,
        websiteKnownLandingPageCount: 2,
        metaKnownLandingPageCount: 2,
      },
    });
    render(<DashboardClient report={report} />);

    const completenessSection = screen.getByRole("region", {
      name: "Status Kelengkapan Data",
    });
    expect(
      within(completenessSection).getByText("Snapshot tersedia"),
    ).toBeInTheDocument();
  });

  it("U17 — Meta PARTIAL renders badge 'Snapshot sebagian'", () => {
    const report = createDummyReport({
      completeness: {
        websiteState: "COMPLETE",
        metaState: "PARTIAL",
        relevantLandingPageCount: 2,
        websiteKnownLandingPageCount: 2,
        metaKnownLandingPageCount: 1,
      },
    });
    render(<DashboardClient report={report} />);

    const completenessSection = screen.getByRole("region", {
      name: "Status Kelengkapan Data",
    });
    expect(
      within(completenessSection).getByText("Snapshot sebagian"),
    ).toBeInTheDocument();
  });

  it("U18 — Meta MISSING renders badge 'Snapshot belum tersedia'", () => {
    const report = createDummyReport({
      completeness: {
        websiteState: "COMPLETE",
        metaState: "MISSING",
        relevantLandingPageCount: 2,
        websiteKnownLandingPageCount: 2,
        metaKnownLandingPageCount: 0,
      },
    });
    render(<DashboardClient report={report} />);

    const completenessSection = screen.getByRole("region", {
      name: "Status Kelengkapan Data",
    });
    expect(
      within(completenessSection).getByText("Snapshot belum tersedia"),
    ).toBeInTheDocument();
  });

  it("U19 — completeness count text rendered correctly", () => {
    const report = createDummyReport({
      completeness: {
        websiteState: "PARTIAL",
        metaState: "PARTIAL",
        relevantLandingPageCount: 3,
        websiteKnownLandingPageCount: 2,
        metaKnownLandingPageCount: 1,
      },
    });
    render(<DashboardClient report={report} />);

    expect(
      screen.getByText("2 dari 3 Landing Page sudah diimpor"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("1 dari 3 Landing Page memiliki snapshot"),
    ).toBeInTheDocument();
  });

  // ATTENTION BANNER (U20 - U23)
  it("U20 — attention banner: both missing", () => {
    const report = createDummyReport({
      completeness: {
        websiteState: "MISSING",
        metaState: "MISSING",
        relevantLandingPageCount: 2,
        websiteKnownLandingPageCount: 0,
        metaKnownLandingPageCount: 0,
      },
    });
    render(<DashboardClient report={report} />);

    expect(
      screen.getByText(
        "Data Website dan Snapshot Meta belum tersedia untuk tanggal ini.",
      ),
    ).toBeInTheDocument();
  });

  it("U21 — attention banner: Website missing", () => {
    const report = createDummyReport({
      completeness: {
        websiteState: "MISSING",
        metaState: "COMPLETE",
        relevantLandingPageCount: 2,
        websiteKnownLandingPageCount: 0,
        metaKnownLandingPageCount: 2,
      },
    });
    render(<DashboardClient report={report} />);

    expect(
      screen.getByText(
        "Data Meta sudah tersedia, tetapi data Website belum diimpor.",
      ),
    ).toBeInTheDocument();
  });

  it("U22 — attention banner: Meta missing", () => {
    const report = createDummyReport({
      completeness: {
        websiteState: "COMPLETE",
        metaState: "MISSING",
        relevantLandingPageCount: 2,
        websiteKnownLandingPageCount: 2,
        metaKnownLandingPageCount: 0,
      },
    });
    render(<DashboardClient report={report} />);

    expect(
      screen.getByText(
        "Data Website sudah tersedia, tetapi Snapshot Meta belum tersedia.",
      ),
    ).toBeInTheDocument();
  });

  it("U23 — attention banner: partial state", () => {
    const report = createDummyReport({
      completeness: {
        websiteState: "PARTIAL",
        metaState: "COMPLETE",
        relevantLandingPageCount: 2,
        websiteKnownLandingPageCount: 1,
        metaKnownLandingPageCount: 2,
      },
    });
    render(<DashboardClient report={report} />);

    expect(
      screen.getByText(
        "Data untuk sebagian Landing Page belum lengkap. Periksa status Landing Page di bawah.",
      ),
    ).toBeInTheDocument();
  });

  // KPI RENDERING & FORMATTING (U24 - U30)
  it("U24 — null KPI renders '—'", () => {
    const report = createDummyReport({
      overview: {
        metaLeads: null,
        webLeads: null,
        trackingGap: null,
        adSpend: null,
        metaConversionValue: null,
        websiteRevenue: null,
      },
      roas: {
        metaRoas: null,
        websiteRoas: null,
        successRoas: null,
      },
    });
    render(<DashboardClient report={report} />);

    const dashes = screen.getAllByText("—");
    expect(dashes.length).toBeGreaterThanOrEqual(9);
  });

  it("U25 — true zero KPI renders 0 / Rp0 explicitly", () => {
    const report = createDummyReport({
      overview: {
        metaLeads: 0,
        webLeads: 0,
        trackingGap: 0,
        adSpend: "0",
        metaConversionValue: "0",
        websiteRevenue: "0",
      },
      roas: {
        metaRoas: "0",
        websiteRoas: "0",
        successRoas: "0",
      },
    });
    render(<DashboardClient report={report} />);

    const rpZeros = screen.getAllByText("Rp0");
    expect(rpZeros.length).toBe(3); // revenue, spend, conversion value

    const countZeros = screen.getAllByText("0");
    expect(countZeros.length).toBeGreaterThanOrEqual(5); // webLeads, metaLeads, gap, roas
  });

  it("U26 — positive Rupiah formatted correctly", () => {
    const report = createDummyReport({
      overview: {
        metaLeads: 10,
        webLeads: 8,
        trackingGap: 2,
        adSpend: "1500000",
        metaConversionValue: "4500000",
        websiteRevenue: "3000000",
      },
      campaignRows: [],
    });
    render(<DashboardClient report={report} />);

    expect(screen.getByText("Rp1.500.000")).toBeInTheDocument();
    expect(screen.getByText("Rp4.500.000")).toBeInTheDocument();
    expect(screen.getByText("Rp3.000.000")).toBeInTheDocument();
  });

  it("U27 — negative values remain visible", () => {
    const report = createDummyReport({
      overview: {
        metaLeads: 2,
        webLeads: 5,
        trackingGap: -3,
        adSpend: "1000000",
        metaConversionValue: "2000000",
        websiteRevenue: "1000000",
      },
    });
    render(<DashboardClient report={report} />);

    expect(screen.getByText("-3")).toBeInTheDocument();
  });

  it("U28 — ROAS uses comma decimal without x or %", () => {
    const report = createDummyReport({
      roas: {
        metaRoas: "3.6666",
        websiteRoas: "2.5",
        successRoas: "1.25",
      },
    });
    render(<DashboardClient report={report} />);

    expect(screen.getByText("3,6666")).toBeInTheDocument();
    expect(screen.getByText("2,5")).toBeInTheDocument();
    expect(screen.getByText("1,25")).toBeInTheDocument();
    expect(screen.queryByText(/3,6666x/)).not.toBeInTheDocument();
    expect(screen.queryByText(/3,6666%/)).not.toBeInTheDocument();
  });

  it("U29 — KPI groups render correct read-model fields in semantic hierarchy", () => {
    const report = createDummyReport();
    render(<DashboardClient report={report} />);

    expect(screen.getByText("Ringkasan Utama")).toBeInTheDocument();
    expect(screen.getByText("Rekonsiliasi")).toBeInTheDocument();
    expect(screen.getByText("Efisiensi")).toBeInTheDocument();
  });

  it("U30 — no client ROAS/gap formula recomputation", () => {
    // Pass intentional custom values to ensure client doesn't overwrite with formulas
    const report = createDummyReport({
      overview: {
        metaLeads: 10,
        webLeads: 4,
        trackingGap: 999, // Intentional arbitrary gap
        adSpend: "1000",
        metaConversionValue: "2000",
        websiteRevenue: "3000",
      },
      roas: {
        metaRoas: "7.77", // Intentional arbitrary ROAS
        websiteRoas: "8.88",
        successRoas: "9.99",
      },
    });
    render(<DashboardClient report={report} />);

    expect(screen.getByText("999")).toBeInTheDocument();
    expect(screen.getByText("7,77")).toBeInTheDocument();
    expect(screen.getByText("8,88")).toBeInTheDocument();
    expect(screen.getByText("9,99")).toBeInTheDocument();
  });

  // LANDING PAGE TABLE & CONTEXTUAL ACTIONS (U31 - U37)
  it("U31 — landingPageRows render exactly matching read model", () => {
    const report = createDummyReport({
      landingPageRows: [
        {
          landingPageId: "lp-1",
          landingPageName: "LP Alpha",
          hasWebsiteData: true,
          hasMetaSnapshot: true,
        },
        {
          landingPageId: "lp-2",
          landingPageName: "LP Beta",
          hasWebsiteData: false,
          hasMetaSnapshot: false,
        },
      ],
    });
    render(<DashboardClient report={report} />);

    expect(screen.getByText("LP Alpha")).toBeInTheDocument();
    expect(screen.getByText("LP Beta")).toBeInTheDocument();
  });

  it("U32 — Website true/false labels correct", () => {
    const report = createDummyReport({
      landingPageRows: [
        {
          landingPageId: "lp-1",
          landingPageName: "LP 1",
          hasWebsiteData: true,
          hasMetaSnapshot: true,
        },
        {
          landingPageId: "lp-2",
          landingPageName: "LP 2",
          hasWebsiteData: false,
          hasMetaSnapshot: true,
        },
      ],
    });
    render(<DashboardClient report={report} />);

    const lpSection = screen.getByRole("region", {
      name: "Status Operasional Landing Page",
    });
    expect(within(lpSection).getByText("Sudah diimpor")).toBeInTheDocument();
    expect(within(lpSection).getByText("Belum diimpor")).toBeInTheDocument();
  });

  it("U33 — Meta true/false labels correct", () => {
    const report = createDummyReport({
      landingPageRows: [
        {
          landingPageId: "lp-1",
          landingPageName: "LP 1",
          hasWebsiteData: true,
          hasMetaSnapshot: true,
        },
        {
          landingPageId: "lp-2",
          landingPageName: "LP 2",
          hasWebsiteData: true,
          hasMetaSnapshot: false,
        },
      ],
    });
    render(<DashboardClient report={report} />);

    const lpSection = screen.getByRole("region", {
      name: "Status Operasional Landing Page",
    });
    expect(within(lpSection).getByText("Tersedia")).toBeInTheDocument();
    expect(within(lpSection).getByText("Belum tersedia")).toBeInTheDocument();
  });

  it("U34 — missing Website links to /imports with label 'Import Website'", () => {
    const report = createDummyReport({
      landingPageRows: [
        {
          landingPageId: "lp-1",
          landingPageName: "LP 1",
          hasWebsiteData: false,
          hasMetaSnapshot: true,
        },
      ],
    });
    render(<DashboardClient report={report} />);

    const importLink = screen.getByRole("link", {
      name: "Import Website untuk LP 1",
    });
    expect(importLink).toHaveAttribute("href", "/imports");
  });

  it("U35 — missing Meta links to /tracking/pixel with label 'Buat Snapshot'", () => {
    const report = createDummyReport({
      landingPageRows: [
        {
          landingPageId: "lp-1",
          landingPageName: "LP 1",
          hasWebsiteData: true,
          hasMetaSnapshot: false,
        },
      ],
    });
    render(<DashboardClient report={report} />);

    const snapshotLink = screen.getByRole("link", {
      name: "Buat Snapshot untuk LP 1",
    });
    expect(snapshotLink).toHaveAttribute("href", "/tracking/pixel");
  });

  it("V62 — both missing shows both 'Import Website' and 'Buat Snapshot' operational actions", () => {
    const report = createDummyReport({
      landingPageRows: [
        {
          landingPageId: "lp-1",
          landingPageName: "LP 1",
          hasWebsiteData: false,
          hasMetaSnapshot: false,
        },
      ],
    });
    render(<DashboardClient report={report} />);

    const importLink = screen.getByRole("link", {
      name: "Import Website untuk LP 1",
    });
    const snapshotLink = screen.getByRole("link", {
      name: "Buat Snapshot untuk LP 1",
    });

    expect(importLink).toHaveAttribute("href", "/imports");
    expect(snapshotLink).toHaveAttribute("href", "/tracking/pixel");
  });

  it("V74-V75 — snapshot context renders authoritative count and formatted timestamp or dash", () => {
    const reportWithTimestamp = createDummyReport({
      latestSnapshotContext: {
        authoritativeSnapshotCount: 3,
        latestCapturedAt: "2026-09-25T14:32:00Z",
      },
    });
    const { unmount } = render(
      <DashboardClient report={reportWithTimestamp} />,
    );

    expect(
      screen.getByText("3 snapshot authoritative digunakan."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Snapshot terbaru: 25-09-2026 14:32"),
    ).toBeInTheDocument();
    unmount();

    const reportNullTimestamp = createDummyReport({
      latestSnapshotContext: {
        authoritativeSnapshotCount: 0,
        latestCapturedAt: null,
      },
    });
    render(<DashboardClient report={reportNullTimestamp} />);

    expect(
      screen.getByText("0 snapshot authoritative digunakan."),
    ).toBeInTheDocument();
    expect(screen.getByText("Snapshot terbaru: —")).toBeInTheDocument();
  });

  it("U36 — complete LP links to filtered Himpunan All", () => {
    const report = createDummyReport({
      selectedDate: "2026-09-25",
      landingPageRows: [
        {
          landingPageId: "lp-1",
          landingPageName: "LP 1",
          hasWebsiteData: true,
          hasMetaSnapshot: true,
        },
      ],
    });
    render(<DashboardClient report={report} />);

    const reportLink = screen.getByRole("link", {
      name: "Lihat Laporan untuk LP 1",
    });
    expect(reportLink).toHaveAttribute(
      "href",
      "/reports/himpunan-all?lp=lp-1&dateFrom=2026-09-25&dateTo=2026-09-25",
    );
  });

  it("U37 — duplicate LP names remain distinct rows", () => {
    const report = createDummyReport({
      landingPageRows: [
        {
          landingPageId: "lp-uuid-1",
          landingPageName: "Duplicate LP",
          hasWebsiteData: true,
          hasMetaSnapshot: true,
        },
        {
          landingPageId: "lp-uuid-2",
          landingPageName: "Duplicate LP",
          hasWebsiteData: false,
          hasMetaSnapshot: false,
        },
      ],
    });
    render(<DashboardClient report={report} />);

    const headings = screen.getAllByRole("rowheader", {
      name: "Duplicate LP",
    });
    expect(headings.length).toBe(2);
  });

  // CAMPAIGN & ACCESSIBILITY (U38 - U40)
  it("U38 — campaign table renders frozen webLeads and provided gap/ROAS, with exact header 'WEB Saat Snapshot'", () => {
    const report = createDummyReport({
      campaignRows: [
        {
          adAccountId: "aa-1",
          adAccountName: "Account One",
          metaCampaignId: "mc-1",
          campaignName: "Campaign Alpha",
          metaLeads: 12,
          webLeads: 9,
          gap: 3,
          spend: "500000",
          metaConversionValue: "1500000",
          metaRoas: "3",
          status: "COMPLETE",
        },
      ],
    });
    render(<DashboardClient report={report} />);

    const table = screen.getByRole("table", {
      name: "Kinerja Campaign dari Snapshot Meta",
    });
    expect(
      screen.getByRole("columnheader", { name: "WEB Saat Snapshot" }),
    ).toBeInTheDocument();
    expect(within(table).getByText("Account One")).toBeInTheDocument();
    expect(within(table).getByText("Campaign Alpha")).toBeInTheDocument();
    expect(within(table).getByText("12")).toBeInTheDocument();
    expect(within(table).getByText("9")).toBeInTheDocument();
    expect(within(table).getAllByText("3").length).toBe(2);
    expect(within(table).getByText("Rp500.000")).toBeInTheDocument();
    expect(within(table).getByText("Rp1.500.000")).toBeInTheDocument();
  });

  it("U39 — empty campaign state renders controlled message", () => {
    const report = createDummyReport({ campaignRows: [] });
    render(<DashboardClient report={report} />);

    expect(
      screen.getByText(
        "Belum ada data campaign dari Snapshot Meta untuk tanggal ini.",
      ),
    ).toBeInTheDocument();
  });

  it("U40 — semantic captions, scope attributes, labels and aria-live present", () => {
    const report = createDummyReport({
      completeness: {
        websiteState: "MISSING",
        metaState: "MISSING",
        relevantLandingPageCount: 0,
        websiteKnownLandingPageCount: 0,
        metaKnownLandingPageCount: 0,
      },
      landingPageRows: [],
      campaignRows: [],
    });
    render(<DashboardClient report={report} />);

    // Semantic h1
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Dashboard",
    );

    // Date label
    expect(screen.getByLabelText("Pilih Tanggal:")).toBeInTheDocument();

    // Tables have column headers with scope="col"
    const colHeaders = screen.getAllByRole("columnheader");
    expect(colHeaders.length).toBeGreaterThanOrEqual(12);

    // Attention banner aria-live="polite"
    const liveBanner = document.querySelector("[aria-live='polite']");
    expect(liveBanner).toBeInTheDocument();

    // Primary empty state
    expect(
      screen.getAllByText(
        "Tidak ada Landing Page yang relevan untuk tanggal ini.",
      ).length,
    ).toBeGreaterThanOrEqual(1);
  });
});
