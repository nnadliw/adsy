import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { SnapshotDetailView } from "./snapshot-detail";
import type { SnapshotDetail } from "@/modules/snapshots/application/queries";
import { vi } from "vitest";

vi.mock("./void-snapshot-modal", () => ({
  VoidSnapshotModal: () => <div data-testid="void-snapshot-modal" />,
}));

const mockDetailValid: SnapshotDetail = {
  snapshotId: "snap-valid-1",
  landingPageId: "lp-1",
  landingPageName: "LP Utama",
  businessDate: "2026-10-10",
  capturedAt: new Date("2026-10-10T14:30:00+07:00"),
  status: "VALID",
  createdBy: "usr-creator-1",
  replacesSnapshotId: "snap-old-0",
  replacementSnapshotId: "snap-new-2",
  voidedAt: null,
  voidedBy: null,
  voidReason: null,
  membershipCount: 7,
  items: [
    {
      snapshotItemId: "item-1",
      metaCampaignId: "c-1",
      metaCampaignName: "Campaign Promo 10.10",
      adAccountId: "act-1",
      adAccountName: "Ad Account Official",
      metaLeads: 25,
      websiteLeads: 20,
      slsh: 5,
      spend: "9007199254740993", // > Number.MAX_SAFE_INTEGER
      metaConversionValue: "18014398509481986", // > Number.MAX_SAFE_INTEGER
      roas: "2",
    },
    {
      snapshotItemId: "item-2",
      metaCampaignId: "c-2",
      metaCampaignName: null, // Test fallback
      adAccountId: "act-2",
      adAccountName: null, // Test fallback
      metaLeads: 0,
      websiteLeads: 0,
      slsh: 0,
      spend: "0",
      metaConversionValue: "0",
      roas: null, // Test null ROAS -> —
    },
  ],
};

const mockDetailVoid: SnapshotDetail = {
  snapshotId: "snap-void-1",
  landingPageId: "lp-2",
  landingPageName: "LP Sekunder",
  businessDate: "2026-10-09",
  capturedAt: new Date("2026-10-09T10:00:00+07:00"),
  status: "VOID",
  createdBy: "usr-creator-2",
  replacesSnapshotId: null,
  replacementSnapshotId: null,
  voidedAt: new Date("2026-10-09T11:00:00+07:00"),
  voidedBy: "usr-admin-void",
  voidReason: "Input operational data was duplicated",
  membershipCount: 1,
  items: [
    {
      snapshotItemId: "item-3",
      metaCampaignId: "c-3",
      metaCampaignName: "Campaign Inaktif",
      adAccountId: "act-3",
      adAccountName: "Ad Account 3",
      metaLeads: 10,
      websiteLeads: 15,
      slsh: -5,
      spend: "500000",
      metaConversionValue: "250000",
      roas: "0.5",
    },
  ],
};

describe("SnapshotDetailView", () => {
  afterEach(() => {
    cleanup();
  });

  it("D7-D10: frozen item values render directly without client recomputation", () => {
    render(<SnapshotDetailView detail={mockDetailValid} />);
    // D7: metaLeads renders
    expect(screen.getByText("25")).toBeInTheDocument();
    // D8: websiteLeads renders
    expect(screen.getByText("20")).toBeInTheDocument();
    // D9: slsh renders directly
    expect(screen.getByText("5")).toBeInTheDocument();
    // D10: roas renders directly
    expect(screen.getByText("2")).toBeInTheDocument();
  });

  it("D11, D12: spend and conversion value BigInt-safe formatting (> JS safe integer)", () => {
    render(<SnapshotDetailView detail={mockDetailValid} />);
    // 9007199254740993 formatted as Rupiah
    expect(screen.getByText("Rp9.007.199.254.740.993")).toBeInTheDocument();
    expect(screen.getByText("Rp18.014.398.509.481.986")).toBeInTheDocument();
  });

  it("D13: null ROAS renders as —", () => {
    render(<SnapshotDetailView detail={mockDetailValid} />);
    const dashes = screen.getAllByText("—");
    expect(dashes.length).toBeGreaterThan(0);
  });

  it("D14, D16: dynamic current campaign and ad account labels render", () => {
    render(<SnapshotDetailView detail={mockDetailValid} />);
    expect(screen.getByText("Campaign Promo 10.10")).toBeInTheDocument();
    expect(screen.getByText("Ad Account Official")).toBeInTheDocument();
  });

  it("D15, D17: missing label fallbacks render safely", () => {
    render(<SnapshotDetailView detail={mockDetailValid} />);
    expect(screen.getByText("Campaign tidak tersedia")).toBeInTheDocument();
    expect(screen.getByText("Ad Account tidak tersedia")).toBeInTheDocument();
  });

  it("D18: frozen/dynamic semantics informational note renders", () => {
    render(<SnapshotDetailView detail={mockDetailValid} />);
    expect(
      screen.getByText(
        "Nilai pada snapshot dibekukan saat snapshot dibuat. Nama Campaign dan Ad Account mengikuti data master saat ini.",
      ),
    ).toBeInTheDocument();
  });

  it("D19, D20: lineage links render with correct URLs", () => {
    render(<SnapshotDetailView detail={mockDetailValid} />);
    // D19
    const replacesLink = screen.getByRole("link", { name: "snap-old-0" });
    expect(replacesLink).toHaveAttribute(
      "href",
      "/tracking/pixel/snapshots/snap-old-0",
    );
    // D20
    const replacementLink = screen.getByRole("link", { name: "snap-new-2" });
    expect(replacementLink).toHaveAttribute(
      "href",
      "/tracking/pixel/snapshots/snap-new-2",
    );
  });

  it("D21, D22: VOID metadata renders and raw actor IDs are not mislabeled as friendly names", () => {
    render(<SnapshotDetailView detail={mockDetailVoid} />);
    expect(screen.getByText("Informasi Pembatalan (VOID)")).toBeInTheDocument();
    expect(
      screen.getByText("Input operational data was duplicated"),
    ).toBeInTheDocument();
    // Actor shown with raw ID as User ID
    expect(screen.getByText("User ID: usr-admin-void")).toBeInTheDocument();
    expect(screen.getByText("User ID: usr-creator-2")).toBeInTheDocument();
  });

  it("D23, D24: responsive table and numeric presentation conventions", () => {
    const { container } = render(
      <SnapshotDetailView detail={mockDetailValid} />,
    );
    const scrollContainer = container.querySelector(".overflow-x-auto");
    expect(scrollContainer).toBeInTheDocument();
    const table = container.querySelector("table");
    expect(table).toHaveClass("min-w-[800px]");

    const numericHeaders = container.querySelectorAll("th.text-right");
    expect(numericHeaders.length).toBe(6); // IKLAN, WEB, SLSH, Spend, CV, ROAS

    const tabularNumCells = container.querySelectorAll(".tabular-nums");
    expect(tabularNumCells.length).toBeGreaterThan(0);
  });

  it("X8: frozen SLSH read-model authority (adversarial: mathematical 10-2=8 vs read-model 999)", () => {
    const adversarialDetail: SnapshotDetail = {
      ...mockDetailValid,
      items: [
        {
          snapshotItemId: "item-adv-1",
          metaCampaignId: "c-1",
          metaCampaignName: "Campaign Adv",
          adAccountId: "act-1",
          adAccountName: "Ad Account",
          metaLeads: 10,
          websiteLeads: 2,
          slsh: 999, // Deliberately inconsistent with 10 - 2 = 8
          spend: "1000",
          metaConversionValue: "2000",
          roas: "2",
        },
      ],
    };
    render(<SnapshotDetailView detail={adversarialDetail} />);
    expect(screen.getByText("999")).toBeInTheDocument();
    expect(screen.queryByText("8")).not.toBeInTheDocument();
  });

  it("X9: frozen ROAS read-model authority (adversarial: mathematical 10000/1000=10 vs read-model 0.12345)", () => {
    const adversarialDetail: SnapshotDetail = {
      ...mockDetailValid,
      items: [
        {
          snapshotItemId: "item-adv-2",
          metaCampaignId: "c-1",
          metaCampaignName: "Campaign Adv",
          adAccountId: "act-1",
          adAccountName: "Ad Account",
          metaLeads: 10,
          websiteLeads: 2,
          slsh: 8,
          spend: "1000",
          metaConversionValue: "10000",
          roas: "0.12345", // Deliberately inconsistent with 10000 / 1000 = 10
        },
      ],
    };
    render(<SnapshotDetailView detail={adversarialDetail} />);
    expect(screen.getByText("0.12345")).toBeInTheDocument();
  });

  it("X10: 1,250,000 Rupiah formatting semantics correct (stored integer Rupiah)", () => {
    const detailWithStoredRupiah: SnapshotDetail = {
      ...mockDetailValid,
      items: [
        {
          snapshotItemId: "item-rupiah-1",
          metaCampaignId: "c-1",
          metaCampaignName: "Campaign Rp",
          adAccountId: "act-1",
          adAccountName: "Ad Account",
          metaLeads: 1,
          websiteLeads: 1,
          slsh: 0,
          spend: "1250000",
          metaConversionValue: "2500000",
          roas: "2",
        },
      ],
    };
    render(<SnapshotDetailView detail={detailWithStoredRupiah} />);
    // Must be formatted as Rp1.250.000, NOT divided by 100 as Rp12.500
    expect(screen.getByText("Rp1.250.000")).toBeInTheDocument();
    expect(screen.queryByText("Rp12.500")).not.toBeInTheDocument();
  });

  it("X11: >MAX_SAFE_INTEGER money formatting correct", () => {
    render(<SnapshotDetailView detail={mockDetailValid} />);
    expect(screen.getByText("Rp9.007.199.254.740.993")).toBeInTheDocument();
  });

  it("X12: PG BIGINT max money formatting correct", () => {
    const detailWithMaxBigInt: SnapshotDetail = {
      ...mockDetailValid,
      items: [
        {
          snapshotItemId: "item-pg-max",
          metaCampaignId: "c-1",
          metaCampaignName: "Campaign Max",
          adAccountId: "act-1",
          adAccountName: "Ad Account",
          metaLeads: 1,
          websiteLeads: 1,
          slsh: 0,
          spend: "9223372036854775807", // 2^63 - 1
          metaConversionValue: "9223372036854775807",
          roas: "1",
        },
      ],
    };
    render(<SnapshotDetailView detail={detailWithMaxBigInt} />);
    const maxElements = screen.getAllByText("Rp9.223.372.036.854.775.807");
    expect(maxElements.length).toBe(2);
  });

  it("X13: VALID detail has no fake VOID metadata", () => {
    render(<SnapshotDetailView detail={mockDetailValid} />);
    expect(
      screen.queryByText("Informasi Pembatalan (VOID)"),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/Alasan VOID/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Waktu VOID/i)).not.toBeInTheDocument();
  });

  it("X14: absent lineage has no fake lineage UI", () => {
    const detailNoLineage: SnapshotDetail = {
      ...mockDetailValid,
      replacesSnapshotId: null,
      replacementSnapshotId: null,
    };
    render(<SnapshotDetailView detail={detailNoLineage} />);
    expect(
      screen.queryByText(/Menggantikan Snapshot/i),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Digantikan Oleh Snapshot/i),
    ).not.toBeInTheDocument();
  });
  it("V1, V2: ADMIN VALID sees both actions (VOID and Replace)", () => {
    render(
      <SnapshotDetailView detail={mockDetailValid} canManageSnapshots={true} />,
    );
    expect(
      screen.getByRole("link", { name: "Replace Snapshot" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "VOID Snapshot" }),
    ).toBeInTheDocument();
  });

  it("V3: OPERATOR sees neither action", () => {
    render(
      <SnapshotDetailView
        detail={mockDetailValid}
        canManageSnapshots={false}
      />,
    );
    expect(
      screen.queryByRole("link", { name: "Replace Snapshot" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "VOID Snapshot" }),
    ).not.toBeInTheDocument();
  });

  it("V4: VOID snapshot sees neither action, even if ADMIN", () => {
    render(
      <SnapshotDetailView detail={mockDetailVoid} canManageSnapshots={true} />,
    );
    expect(
      screen.queryByRole("link", { name: "Replace Snapshot" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "VOID Snapshot" }),
    ).not.toBeInTheDocument();
  });
});
