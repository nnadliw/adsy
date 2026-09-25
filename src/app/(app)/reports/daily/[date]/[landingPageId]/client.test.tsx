import { render, screen, cleanup } from "@testing-library/react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { DailyDetailClient } from "./client";
import type { DailyReportRow } from "@/modules/reports/application/daily-report-queries";
import type { SnapshotDetail } from "@/modules/snapshots/application/queries";

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
  }: {
    children: React.ReactNode;
    href: string;
  }) => <a href={href}>{children}</a>,
}));

describe("DailyDetailClient", () => {
  afterEach(() => {
    cleanup();
  });

  const validUuid = "e9f0e1a1-9a70-4f51-b844-482a47e704c3";

  const defaultSummaryRow: DailyReportRow = {
    landingPageId: validUuid,
    landingPageName: "LP Test",
    businessDate: "2026-09-19",
    successRevenue: "5000000",
    waitingRevenue: "1000000",
    websiteRevenue: "6000000",
    metaConversionValue: "7000000",
    conversionValueGap: "1000000",
    successRevenueRate: "0.83",
    successLeads: 50,
    waitingLeads: 15,
    websiteAcquisition: 65,
    metaLeads: 70,
    acquisitionGap: 5,
    successAcquisitionRate: "0.77",
    spend: "1000000",
    spendRate: "0.16",
    metaRoas: "7.00",
    websiteRoas: "6.00",
    successRoas: "5.00",
  };

  const defaultSnapshotDetail: SnapshotDetail = {
    snapshotId: "snap-12345678-abcd-ef01-2345-6789abcdef01",
    landingPageId: validUuid,
    landingPageName: "LP Test",
    businessDate: "2026-09-19",
    capturedAt: new Date("2026-09-19T10:00:00Z"),
    status: "VALID" as const,
    createdBy: "user-1",
    replacesSnapshotId: null,
    replacementSnapshotId: null,
    voidedAt: null,
    voidedBy: null,
    voidReason: null,
    membershipCount: 2,
    items: [
      {
        snapshotItemId: "item-1",
        metaCampaignId: "camp-1",
        metaCampaignName: "Campaign Active",
        adAccountId: "ad-1",
        adAccountName: "Ad Account 1",
        metaLeads: 40,
        spend: "600000",
        metaConversionValue: "4000000",
        websiteLeads: 30,
        slsh: 10,
        roas: "6.66",
      },
      {
        snapshotItemId: "item-2",
        metaCampaignId: "camp-inactive",
        metaCampaignName: "Campaign Inactive Historical",
        adAccountId: "ad-2",
        adAccountName: "Ad Account 2",
        metaLeads: 8,
        spend: "100000",
        metaConversionValue: "500000",
        websiteLeads: 2,
        slsh: 6,
        roas: "5.00",
      },
    ],
  };

  it("D9, D13, D21, D22: Renders both-source semantics with summary metrics and snapshot breakdown", () => {
    render(
      <DailyDetailClient
        date="2026-09-19"
        landingPageId={validUuid}
        summaryRow={defaultSummaryRow}
        snapshotDetail={defaultSnapshotDetail}
        searchParams={{}}
      />,
    );

    expect(screen.getByText("LP Test")).toBeInTheDocument();
    expect(screen.getByText("19-09-2026")).toBeInTheDocument();

    // Website metrics
    expect(screen.getByText("Rp6.000.000")).toBeInTheDocument();
    expect(screen.getByText("65")).toBeInTheDocument();

    // Meta metrics
    expect(screen.getByText("70")).toBeInTheDocument();
    expect(screen.getAllByText("Rp1.000.000").length).toBeGreaterThan(0);

    // Snapshot ID
    expect(
      screen.getByText("snap-12345678-abcd-ef01-2345-6789abcdef01"),
    ).toBeInTheDocument();

    // Campaign table headers & values
    expect(screen.getByText("WEB Saat Snapshot")).toBeInTheDocument();
    expect(screen.getByText("Campaign Active")).toBeInTheDocument();
  });

  it("P8, P9, P10, P11: Snapshot header is responsive and full Snapshot ID is rendered and wrappable", () => {
    render(
      <DailyDetailClient
        date="2026-09-19"
        landingPageId={validUuid}
        summaryRow={defaultSummaryRow}
        snapshotDetail={defaultSnapshotDetail}
        searchParams={{}}
      />,
    );

    const snapshotHeader = screen.getByText(
      "Snapshot Meta (Authoritative)",
    ).parentElement;
    expect(snapshotHeader?.className).toContain("flex-col");
    expect(snapshotHeader?.className).toContain("sm:flex-row");

    const idElement = screen.getByText(
      "snap-12345678-abcd-ef01-2345-6789abcdef01",
    );
    expect(idElement).toBeInTheDocument();
    expect(idElement.className).toContain("font-mono");
    expect(idElement.className).toContain("break-all");
    expect(idElement.textContent).toBe(
      "snap-12345678-abcd-ef01-2345-6789abcdef01",
    );
  });

  it("P12, P13, P14, P15, P16: Renders missing-data legend and current vs frozen explanation accurately", () => {
    render(
      <DailyDetailClient
        date="2026-09-19"
        landingPageId={validUuid}
        summaryRow={defaultSummaryRow}
        snapshotDetail={defaultSnapshotDetail}
        searchParams={{}}
      />,
    );

    expect(screen.getByText(/Tanda/i)).toHaveTextContent(
      /Tanda — menunjukkan data belum tersedia dari sumber terkait/i,
    );
    expect(screen.getByText("Website Saat Ini")).toBeInTheDocument();
    expect(screen.getByText("WEB Saat Snapshot")).toBeInTheDocument();
    expect(
      screen.getByText(
        /Website Saat Ini mengikuti data website terbaru, sedangkan WEB Saat Snapshot adalah nilai yang dibekukan saat snapshot Meta dibuat/i,
      ),
    ).toBeInTheDocument();
  });

  it("P17, P18, P19, P20: Campaign table has accessible caption, 7 scope=col headers, and non-interactive rows", () => {
    render(
      <DailyDetailClient
        date="2026-09-19"
        landingPageId={validUuid}
        summaryRow={defaultSummaryRow}
        snapshotDetail={defaultSnapshotDetail}
        searchParams={{}}
      />,
    );

    const caption = screen.getByText(
      /Breakdown Meta Campaign dari snapshot authoritative/i,
    );
    expect(caption).toBeInTheDocument();
    expect(caption.tagName.toLowerCase()).toBe("caption");
    expect(caption.className).toContain("sr-only");

    const headers = screen.getAllByRole("columnheader");
    expect(headers.length).toBe(7);
    headers.forEach((h) => expect(h.getAttribute("scope")).toBe("col"));

    expect(
      screen.getByRole("columnheader", { name: "Meta Campaign" }),
    ).toBeDefined();
    expect(screen.getByRole("columnheader", { name: "IKLAN" })).toBeDefined();
    expect(
      screen.getByRole("columnheader", { name: "WEB Saat Snapshot" }),
    ).toBeDefined();
    expect(screen.getByRole("columnheader", { name: "SLSH" })).toBeDefined();
    expect(screen.getByRole("columnheader", { name: "Spend" })).toBeDefined();
    expect(
      screen.getByRole("columnheader", { name: "Meta Conversion Value" }),
    ).toBeDefined();
    expect(screen.getByRole("columnheader", { name: "ROAS" })).toBeDefined();

    const row = screen.getByText("Campaign Active").closest("tr");
    expect(row?.className).toContain("hover:bg-slate-50");
    expect(row?.className).not.toContain("cursor-pointer");
  });

  it("D7: Website-only semantics: actual website metrics rendered, Meta-derived metrics are —, no synthetic zero", () => {
    const websiteOnlyRow: DailyReportRow = {
      ...defaultSummaryRow,
      metaLeads: null,
      spend: null,
      spendRate: null,
      metaConversionValue: null,
      conversionValueGap: null,
      acquisitionGap: null,
      metaRoas: null,
      websiteRoas: null,
      successRoas: null,
    };

    render(
      <DailyDetailClient
        date="2026-09-19"
        landingPageId={validUuid}
        summaryRow={websiteOnlyRow}
        snapshotDetail={null}
        searchParams={{}}
      />,
    );

    // Website current metrics are actual values
    expect(screen.getByText("Rp5.000.000")).toBeInTheDocument();
    expect(screen.getByText("50")).toBeInTheDocument();

    // Snapshot Meta section indicates no snapshot available
    expect(
      screen.getByText("Tidak ada Meta Snapshot VALID untuk tanggal ini."),
    ).toBeInTheDocument();

    // Meta metrics display dash — rather than synthetic 0 / Rp0
    const dashes = screen.getAllByText("—");
    expect(dashes.length).toBeGreaterThanOrEqual(6);
  });

  it("D8: Meta-only semantics: current website metrics render as —, NOT Rp0 or 0", () => {
    const metaOnlyRow: DailyReportRow = {
      ...defaultSummaryRow,
      successRevenue: null,
      waitingRevenue: null,
      websiteRevenue: null,
      successLeads: null,
      waitingLeads: null,
      websiteAcquisition: null,
      successRevenueRate: null,
      successAcquisitionRate: null,
      conversionValueGap: null,
      acquisitionGap: null,
      websiteRoas: null,
      successRoas: null,
    };

    render(
      <DailyDetailClient
        date="2026-09-19"
        landingPageId={validUuid}
        summaryRow={metaOnlyRow}
        snapshotDetail={defaultSnapshotDetail}
        searchParams={{}}
      />,
    );

    // Website fields must render — and NOT Rp0 or 0
    expect(screen.queryByText("Rp0")).toBeNull();
    const dashes = screen.getAllByText("—");
    expect(dashes.length).toBeGreaterThanOrEqual(6);

    // Meta values remain populated
    expect(screen.getByText("70")).toBeInTheDocument();
    expect(screen.getByText("Rp7.000.000")).toBeInTheDocument();
  });

  it("D10: True zero semantics: actual zero rendered as Rp0, 0, 0, never as —", () => {
    const trueZeroRow: DailyReportRow = {
      landingPageId: validUuid,
      landingPageName: "LP Test",
      businessDate: "2026-09-19",
      successRevenue: "0",
      waitingRevenue: "0",
      websiteRevenue: "0",
      metaConversionValue: "0",
      conversionValueGap: "0",
      successRevenueRate: "0",
      successLeads: 0,
      waitingLeads: 0,
      websiteAcquisition: 0,
      metaLeads: 0,
      acquisitionGap: 0,
      successAcquisitionRate: "0",
      spend: "0",
      spendRate: "0",
      metaRoas: "0",
      websiteRoas: "0",
      successRoas: "0",
    };

    render(
      <DailyDetailClient
        date="2026-09-19"
        landingPageId={validUuid}
        summaryRow={trueZeroRow}
        snapshotDetail={null}
        searchParams={{}}
      />,
    );

    // True zero displays as Rp0, 0, and never — in data (1 from legend)
    expect(screen.getAllByText("Rp0").length).toBeGreaterThanOrEqual(3);
    expect(screen.getAllByText("0").length).toBeGreaterThanOrEqual(5);
    const dashes = screen.getAllByText("—");
    expect(dashes.length).toBe(1);
  });

  it("D17, D18, D19, D20, D21, D22, D23: Campaign table renders frozen items, inactive campaigns, and consumes server values", () => {
    render(
      <DailyDetailClient
        date="2026-09-19"
        landingPageId={validUuid}
        summaryRow={defaultSummaryRow}
        snapshotDetail={defaultSnapshotDetail}
        searchParams={{}}
      />,
    );

    // D17: metaLeads
    expect(screen.getByText("40")).toBeInTheDocument();
    // D18: websiteLeads under WEB Saat Snapshot
    expect(screen.getByText("30")).toBeInTheDocument();
    // D19: slsh
    expect(screen.getByText("10")).toBeInTheDocument();
    // D20: spend
    expect(screen.getByText("Rp600.000")).toBeInTheDocument();
    // D21: metaConversionValue
    expect(screen.getByText("Rp4.000.000")).toBeInTheDocument();
    // D22: roas comma decimal
    expect(screen.getByText("6,66")).toBeInTheDocument();

    // D23: Inactive historical campaign rendered without filter
    expect(
      screen.getByText("Campaign Inactive Historical"),
    ).toBeInTheDocument();
    expect(screen.getByText("Rp500.000")).toBeInTheDocument();
  });

  it("D24: Distinguishes current Website Acquisition from frozen WEB Saat Snapshot", () => {
    const distinctionRow: DailyReportRow = {
      ...defaultSummaryRow,
      websiteAcquisition: 14,
    };
    const distinctionDetail: SnapshotDetail = {
      ...defaultSnapshotDetail,
      items: [
        {
          snapshotItemId: "item-1",
          metaCampaignId: "camp-1",
          metaCampaignName: "Campaign 1",
          adAccountId: "ad-1",
          adAccountName: "Ad Account 1",
          metaLeads: 20,
          spend: "500000",
          metaConversionValue: "2000000",
          websiteLeads: 18,
          slsh: 2,
          roas: "4.00",
        },
      ],
    };

    render(
      <DailyDetailClient
        date="2026-09-19"
        landingPageId={validUuid}
        summaryRow={distinctionRow}
        snapshotDetail={distinctionDetail}
        searchParams={{}}
      />,
    );

    // Current Website Acquisition = 14
    expect(screen.getByText("14")).toBeInTheDocument();
    // Frozen WEB Saat Snapshot = 18
    expect(screen.getByText("18")).toBeInTheDocument();
    // Labels are explicit and distinct
    expect(screen.getByText("Website Acquisition:")).toBeInTheDocument();
    expect(screen.getByText("WEB Saat Snapshot")).toBeInTheDocument();
  });

  it("D25, D26, D27, D28: Formatting verifies BigInt > MAX_SAFE_INTEGER, comma decimals, and no % / x suffixes", () => {
    const hugeMoneyRow: DailyReportRow = {
      ...defaultSummaryRow,
      spend: "9007199254740995", // > Number.MAX_SAFE_INTEGER
      successRevenueRate: "0.835",
      metaRoas: "7.25",
    };

    render(
      <DailyDetailClient
        date="2026-09-19"
        landingPageId={validUuid}
        summaryRow={hugeMoneyRow}
        snapshotDetail={null}
        searchParams={{}}
      />,
    );

    // D25: Exact BigInt Rupiah formatting without precision loss
    expect(screen.getByText("Rp9.007.199.254.740.995")).toBeInTheDocument();

    // D27, D28: Comma decimals without % or x suffixes
    expect(screen.getByText("0,835")).toBeInTheDocument();
    expect(screen.getByText("7,25")).toBeInTheDocument();
    expect(screen.queryByText(/0,835%/)).toBeNull();
    expect(screen.queryByText(/7,25x/)).toBeNull();
  });

  it("D35, D37: Back navigation builds hardcoded /reports/himpunan-all URL without open redirect", () => {
    render(
      <DailyDetailClient
        date="2026-09-19"
        landingPageId={validUuid}
        summaryRow={defaultSummaryRow}
        snapshotDetail={defaultSnapshotDetail}
        searchParams={{
          fromLp: validUuid,
          fromDateFrom: "2026-09-01",
          fromDateTo: "2026-09-30",
          fromPage: "2",
          returnTo: "https://evil.com",
          redirect: "//malicious.site",
        }}
      />,
    );

    const backLink = screen.getByRole("link", {
      name: /Kembali ke Himpunan All/i,
    });
    expect(backLink.getAttribute("href")).toBe(
      `/reports/himpunan-all?lp=${validUuid}&dateFrom=2026-09-01&dateTo=2026-09-30&page=2`,
    );
    // Open redirect attempts excluded
    expect(backLink.getAttribute("href")).not.toContain("evil.com");
    expect(backLink.getAttribute("href")).not.toContain("malicious");
  });

  it("D36: Sanitizes invalid return-state (malformed UUID, invalid dates, invalid page)", () => {
    render(
      <DailyDetailClient
        date="2026-09-19"
        landingPageId={validUuid}
        summaryRow={defaultSummaryRow}
        snapshotDetail={defaultSnapshotDetail}
        searchParams={{
          fromLp: "not-a-uuid",
          fromDateFrom: "2026-02-29",
          fromDateTo: "2026-13-99",
          fromPage: "abc",
        }}
      />,
    );

    const backLink = screen.getByRole("link", {
      name: /Kembali ke Himpunan All/i,
    });
    // All invalid parameters are omitted
    expect(backLink.getAttribute("href")).toBe("/reports/himpunan-all");
  });

  it("D36: Ignores page=0, page=-1, page=1.5", () => {
    for (const badPage of ["0", "-1", "1.5"]) {
      cleanup();
      render(
        <DailyDetailClient
          date="2026-09-19"
          landingPageId={validUuid}
          summaryRow={defaultSummaryRow}
          snapshotDetail={defaultSnapshotDetail}
          searchParams={{ fromPage: badPage }}
        />,
      );
      const backLink = screen.getByRole("link", {
        name: /Kembali ke Himpunan All/i,
      });
      expect(backLink.getAttribute("href")).toBe("/reports/himpunan-all");
    }
  });

  it("D39, D40, D41, D42: No mutation controls, transactions/PII, attribution diagnostics, or export controls", () => {
    render(
      <DailyDetailClient
        date="2026-09-19"
        landingPageId={validUuid}
        summaryRow={defaultSummaryRow}
        snapshotDetail={defaultSnapshotDetail}
        searchParams={{}}
      />,
    );

    // D39: No mutation controls
    expect(screen.queryByText("Simpan")).toBeNull();
    expect(screen.queryByText("Tambah")).toBeNull();
    expect(screen.queryByText("Replace")).toBeNull();
    expect(screen.queryByText("Void")).toBeNull();
    expect(screen.queryByText("Hapus")).toBeNull();

    // D40: No transactions/PII
    expect(screen.queryByText(/Invoice/i)).toBeNull();
    expect(screen.queryByText(/Donatur/i)).toBeNull();
    expect(screen.queryByText(/phone/i)).toBeNull();
    expect(screen.queryByText(/whatsapp/i)).toBeNull();
    expect(screen.queryByText(/email/i)).toBeNull();
    expect(screen.queryByText(/comment/i)).toBeNull();

    // D41: No attribution diagnostics
    expect(screen.queryByText(/Attribution Coverage/i)).toBeNull();
    expect(screen.queryByText(/Unattributed/i)).toBeNull();

    // D42: No export
    expect(screen.queryByText(/Export/i)).toBeNull();
    expect(screen.queryByText(/CSV/i)).toBeNull();
    expect(screen.queryByText(/XLSX/i)).toBeNull();
    expect(screen.queryByText(/Download/i)).toBeNull();
  });

  it("7.5B Drilldowns: Website metrics link to Transaction Audit preserving identity and origin parameters", () => {
    render(
      <DailyDetailClient
        date="2026-09-19"
        landingPageId={validUuid}
        summaryRow={defaultSummaryRow}
        snapshotDetail={defaultSnapshotDetail}
        searchParams={{
          fromLp: validUuid,
          fromDateFrom: "2026-09-01",
          fromDateTo: "2026-09-30",
          fromPage: "2",
        }}
      />,
    );

    // 1. Success Revenue
    const successRevLink = screen.getByRole("link", { name: "Rp5.000.000" });
    expect(successRevLink.getAttribute("href")).toBe(
      `/reports/transactions?landingPageId=${validUuid}&businessDate=2026-09-19&metric=successRevenue&from=daily&fromLp=${validUuid}&fromDateFrom=2026-09-01&fromDateTo=2026-09-30&fromPage=2`,
    );
    expect(successRevLink.getAttribute("href")).toContain("metric=successRevenue");
    expect(successRevLink.getAttribute("href")).toContain(`landingPageId=${validUuid}`);
    expect(successRevLink.getAttribute("href")).toContain("businessDate=2026-09-19");
    expect(successRevLink.getAttribute("href")).toContain("from=daily");

    // 2. Waiting Revenue
    const waitingRevLink = screen.getByRole("link", { name: "Rp1.000.000" });
    expect(waitingRevLink.getAttribute("href")).toContain("metric=waitingRevenue");

    // 3. Website Revenue
    const webRevLink = screen.getByRole("link", { name: "Rp6.000.000" });
    expect(webRevLink.getAttribute("href")).toContain("metric=websiteRevenue");

    // 4. Success Leads
    const successLeadsLink = screen.getByRole("link", { name: "50" });
    expect(successLeadsLink.getAttribute("href")).toContain("metric=successLeads");

    // 5. Waiting Leads
    const waitingLeadsLink = screen.getByRole("link", { name: "15" });
    expect(waitingLeadsLink.getAttribute("href")).toContain("metric=waitingLeads");

    // 6. Website Acquisition
    const webAcqLink = screen.getByRole("link", { name: "65" });
    expect(webAcqLink.getAttribute("href")).toContain("metric=webLeads");
  });

  it("7.5B Drilldowns: Meta metrics and snapshot breakdown items are NOT linked to Transaction Audit", () => {
    render(
      <DailyDetailClient
        date="2026-09-19"
        landingPageId={validUuid}
        summaryRow={defaultSummaryRow}
        snapshotDetail={defaultSnapshotDetail}
        searchParams={{}}
      />,
    );

    // Meta Leads = 70 (not a link)
    const metaLeadsEl = screen.getByText("70");
    expect(metaLeadsEl.closest("a")).toBeNull();

    // Meta Conversion Value = Rp7.000.000 (not a link)
    const metaConvEl = screen.getByText("Rp7.000.000");
    expect(metaConvEl.closest("a")).toBeNull();

    // Rates & ROAS are not links
    expect(screen.getByText("0,83").closest("a")).toBeNull();
    expect(screen.getByText("7,00").closest("a")).toBeNull();
    expect(screen.getByText("6,00").closest("a")).toBeNull();

    // Snapshot breakdown items are not transaction audit links
    const campActiveEl = screen.getByText("Campaign Active");
    expect(campActiveEl.closest("a")).toBeNull();
  });

  it("7.5B Drilldowns: Null website metrics render as — and are NOT linked", () => {
    const nullRow: DailyReportRow = {
      ...defaultSummaryRow,
      successRevenue: null,
      waitingRevenue: null,
      websiteRevenue: null,
      successLeads: null,
      waitingLeads: null,
      websiteAcquisition: null,
    };

    render(
      <DailyDetailClient
        date="2026-09-19"
        landingPageId={validUuid}
        summaryRow={nullRow}
        snapshotDetail={null}
        searchParams={{}}
      />,
    );

    const links = screen.queryAllByRole("link");
    // Only the back link to Himpunan All should exist
    expect(links.length).toBe(1);
    expect(links[0].getAttribute("href")).toBe("/reports/himpunan-all");
  });
});
