import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PixelClient } from "./client";
import { createPixelSnapshotAction } from "../../snapshots/(actions)/create";
import { PixelSnapshotPreview } from "@/modules/snapshots/application/preview-service";
import { useRouter } from "next/navigation";

vi.mock("next/navigation", () => ({
  useRouter: vi.fn(),
}));

vi.mock("../../snapshots/(actions)/create", () => ({
  createPixelSnapshotAction: vi.fn(),
}));

const mockPreviewAVAILABLE: PixelSnapshotPreview = {
  landingPage: { id: "lp-1", name: "LP 1" },
  businessDate: "2026-10-10",
  websiteDataStatus: "AVAILABLE",
  campaignMembershipFingerprint: "fingerprint-1",
  rows: [
    {
      metaCampaignId: "c-1",
      metaCampaignName: "Camp 1",
      adAccountId: "a-1",
      adAccountName: "Acc 1",
      websiteLeads: 10,
    },
  ],
  diagnostics: {
    totalWebsiteLeads: 10,
    unattributedWebsiteLeads: 2,
    inactiveCampaignWebsiteLeads: 1,
  },
};

const mockPreviewUNKNOWN: PixelSnapshotPreview = {
  ...mockPreviewAVAILABLE,
  websiteDataStatus: "UNKNOWN",
  rows: [
    {
      metaCampaignId: "c-1",
      metaCampaignName: "Camp 1",
      adAccountId: "a-1",
      adAccountName: "Acc 1",
      websiteLeads: null,
    },
  ],
  diagnostics: {
    totalWebsiteLeads: null,
    unattributedWebsiteLeads: null,
    inactiveCampaignWebsiteLeads: null,
  },
};

describe("PixelClient", () => {
  let mockRouter: {
    replace: ReturnType<typeof vi.fn>;
    refresh: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    vi.resetAllMocks();
    mockRouter = { replace: vi.fn(), refresh: vi.fn() };
    vi.mocked(useRouter).mockReturnValue(
      mockRouter as unknown as ReturnType<typeof useRouter>,
    );
    // @ts-expect-error location mock
    delete window.location;
    // @ts-expect-error location mock
    window.location = { search: "" };
  });

  afterEach(() => {
    cleanup();
  });

  it("P6: AVAILABLE preview renders rows", () => {
    render(
      <PixelClient
        activeLPs={[]}
        initialPreview={mockPreviewAVAILABLE}
        initialPreviewError={null}
      />,
    );
    expect(screen.getByText("Camp 1")).toBeInTheDocument();
    expect(screen.getAllByRole("textbox").length).toBeGreaterThan(0);
  });

  it("P7: UNKNOWN renders WEB/SLSH as — and warning banner", () => {
    render(
      <PixelClient
        activeLPs={[]}
        initialPreview={mockPreviewUNKNOWN}
        initialPreviewError={null}
      />,
    );
    expect(
      screen.getByText(
        "Data website untuk Landing Page dan tanggal ini belum diimpor.",
      ),
    ).toBeInTheDocument();
    // WEB and SLSH rendered as —
    const dashes = screen.getAllByText("—");
    expect(dashes.length).toBeGreaterThanOrEqual(2);
  });

  it("P8: UNKNOWN disables Save", () => {
    render(
      <PixelClient
        activeLPs={[]}
        initialPreview={mockPreviewUNKNOWN}
        initialPreviewError={null}
      />,
    );
    const saveBtn = screen.getByRole("button", { name: /Simpan Snapshot/i });
    expect(saveBtn).toBeDisabled();
  });

  it("P9: diagnostics render correctly", () => {
    render(
      <PixelClient
        activeLPs={[]}
        initialPreview={mockPreviewAVAILABLE}
        initialPreviewError={null}
      />,
    );
    expect(screen.getByText("Total Website")).toBeInTheDocument();
    expect(screen.getByText("Unattributed")).toBeInTheDocument();
    expect(screen.getByText("Campaign Inaktif")).toBeInTheDocument();
    expect(screen.getAllByText("10").length).toBe(2);
    expect(screen.getByText("2")).toBeInTheDocument();
  });

  it("P10: unattributed link contains LP context", () => {
    render(
      <PixelClient
        activeLPs={[]}
        initialPreview={mockPreviewAVAILABLE}
        initialPreviewError={null}
      />,
    );
    const link = screen.getByRole("link", { name: /Lihat Unattributed/i });
    expect(link).toHaveAttribute("href", "/unattributed?lp=lp-1");
  });

  it("P21: SLSH positive (IKLAN > WEB)", async () => {
    const user = userEvent.setup();
    render(
      <PixelClient
        activeLPs={[]}
        initialPreview={mockPreviewAVAILABLE}
        initialPreviewError={null}
      />,
    );
    const inputs = screen.getAllByRole("textbox");
    await user.type(inputs[0], "15"); // WEB is 10 -> SLSH = 5
    expect(screen.getByText("5")).toBeInTheDocument();
  });

  it("P22: SLSH zero (IKLAN == WEB)", async () => {
    const user = userEvent.setup();
    render(
      <PixelClient
        activeLPs={[]}
        initialPreview={mockPreviewAVAILABLE}
        initialPreviewError={null}
      />,
    );
    const inputs = screen.getAllByRole("textbox");
    await user.type(inputs[0], "10"); // WEB is 10 -> SLSH = 0
    expect(screen.getByText("0")).toBeInTheDocument();
  });

  it("P23: SLSH negative (IKLAN < WEB)", async () => {
    const user = userEvent.setup();
    render(
      <PixelClient
        activeLPs={[]}
        initialPreview={mockPreviewAVAILABLE}
        initialPreviewError={null}
      />,
    );
    const inputs = screen.getAllByRole("textbox");
    await user.type(inputs[0], "5"); // WEB is 10 -> SLSH = -5
    expect(screen.getByText("-5")).toBeInTheDocument();
  });

  it("P24-P27: input reconciliation keyed by metaCampaignId on preview refresh", async () => {
    const user = userEvent.setup();
    const initialPreviewWith2: PixelSnapshotPreview = {
      ...mockPreviewAVAILABLE,
      rows: [
        {
          metaCampaignId: "c-1",
          metaCampaignName: "Camp 1",
          adAccountId: "a-1",
          adAccountName: "Acc 1",
          websiteLeads: 10,
        },
        {
          metaCampaignId: "c-2",
          metaCampaignName: "Camp 2",
          adAccountId: "a-1",
          adAccountName: "Acc 1",
          websiteLeads: 5,
        },
      ],
    };

    const { rerender } = render(
      <PixelClient
        activeLPs={[]}
        initialPreview={initialPreviewWith2}
        initialPreviewError={null}
      />,
    );
    const inputs = screen.getAllByRole("textbox");
    // c-1
    await user.type(inputs[0], "10"); // IKLAN
    await user.type(inputs[1], "50000"); // Spend
    await user.type(inputs[2], "100000"); // CV
    // c-2
    await user.type(inputs[3], "20");

    // Rerender with refreshed preview for SAME LP and date: c-1 survives, c-2 removed, c-3 added
    const refreshedPreview: PixelSnapshotPreview = {
      ...mockPreviewAVAILABLE,
      rows: [
        {
          metaCampaignId: "c-1",
          metaCampaignName: "Camp 1",
          adAccountId: "a-1",
          adAccountName: "Acc 1",
          websiteLeads: 10,
        },
        {
          metaCampaignId: "c-3",
          metaCampaignName: "Camp 3",
          adAccountId: "a-1",
          adAccountName: "Acc 1",
          websiteLeads: 8,
        },
      ],
    };

    rerender(
      <PixelClient
        activeLPs={[]}
        initialPreview={refreshedPreview}
        initialPreviewError={null}
      />,
    );

    const newInputs = screen.getAllByRole("textbox");
    // P25: surviving c-1 preserves input
    expect(newInputs[0]).toHaveValue("10");
    expect(newInputs[1]).toHaveValue("50000");
    expect(newInputs[2]).toHaveValue("100000");

    // P26: removed c-2 dropped (c-2 is not in DOM)
    expect(screen.queryByText("Camp 2")).not.toBeInTheDocument();

    // P27: new c-3 starts blank
    expect(screen.getByText("Camp 3")).toBeInTheDocument();
    expect(newInputs[3]).toHaveValue("");
  });

  it("resets inputs when LP or date changes (cross-context safety)", async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <PixelClient
        activeLPs={[]}
        initialPreview={mockPreviewAVAILABLE}
        initialPreviewError={null}
      />,
    );
    const inputs = screen.getAllByRole("textbox");
    await user.type(inputs[0], "10");
    await user.type(inputs[1], "50000");
    await user.type(inputs[2], "100000");

    // Intentional context change: different date
    const differentDatePreview: PixelSnapshotPreview = {
      ...mockPreviewAVAILABLE,
      businessDate: "2026-10-11",
    };

    rerender(
      <PixelClient
        activeLPs={[]}
        initialPreview={differentDatePreview}
        initialPreviewError={null}
      />,
    );
    const newInputs = screen.getAllByRole("textbox");
    expect(newInputs[0]).toHaveValue("");
    expect(newInputs[1]).toHaveValue("");
    expect(newInputs[2]).toHaveValue("");
  });

  it("P28: save disabled when any row incomplete", async () => {
    const user = userEvent.setup();
    render(
      <PixelClient
        activeLPs={[]}
        initialPreview={mockPreviewAVAILABLE}
        initialPreviewError={null}
      />,
    );
    const inputs = screen.getAllByRole("textbox");
    const saveBtn = screen.getByRole("button", { name: /Simpan Snapshot/i });

    expect(saveBtn).toBeDisabled();
    await user.type(inputs[0], "5");
    expect(saveBtn).toBeDisabled();
    await user.type(inputs[1], "10000");
    expect(saveBtn).toBeDisabled();
    await user.type(inputs[2], "20000");
    expect(saveBtn).not.toBeDisabled();
  });

  it("P29: zero values accepted", async () => {
    const user = userEvent.setup();
    render(
      <PixelClient
        activeLPs={[]}
        initialPreview={mockPreviewAVAILABLE}
        initialPreviewError={null}
      />,
    );
    const inputs = screen.getAllByRole("textbox");
    await user.type(inputs[0], "0");
    await user.type(inputs[1], "0");
    await user.type(inputs[2], "0");
    expect(
      screen.getByRole("button", { name: /Simpan Snapshot/i }),
    ).not.toBeDisabled();
  });

  it("P30, P31: save payload exact (WEB/SLSH/ROAS not submitted)", async () => {
    vi.mocked(createPixelSnapshotAction).mockResolvedValue({
      snapshotId: "snap-1",
      landingPageId: "lp-1",
      businessDate: "2026-10-10",
      capturedAt: new Date(),
      itemCount: 1,
      membershipCount: 1,
      status: "VALID",
    });
    const user = userEvent.setup();
    render(
      <PixelClient
        activeLPs={[]}
        initialPreview={mockPreviewAVAILABLE}
        initialPreviewError={null}
      />,
    );
    const inputs = screen.getAllByRole("textbox");
    await user.type(inputs[0], "5");
    await user.type(inputs[1], "10000");
    await user.type(inputs[2], "20000");

    await user.click(screen.getByRole("button", { name: /Simpan Snapshot/i }));

    expect(createPixelSnapshotAction).toHaveBeenCalledTimes(1);
    const payload = vi.mocked(createPixelSnapshotAction).mock.calls[0][0];

    // Verify exact payload keys
    expect(Object.keys(payload).sort()).toEqual([
      "businessDate",
      "campaignMembershipFingerprint",
      "items",
      "landingPageId",
    ]);

    expect(payload.landingPageId).toBe("lp-1");
    expect(payload.businessDate).toBe("2026-10-10");
    expect(payload.campaignMembershipFingerprint).toBe("fingerprint-1");
    expect(payload.items).toEqual([
      {
        metaCampaignId: "c-1",
        metaLeads: 5,
        spend: "10000",
        metaConversionValue: "20000",
      },
    ]);

    // Explicitly verify absent fields
    // @ts-expect-error test absence
    expect(payload.items[0].web).toBeUndefined();
    // @ts-expect-error test absence
    expect(payload.items[0].websiteLeads).toBeUndefined();
    // @ts-expect-error test absence
    expect(payload.items[0].slsh).toBeUndefined();
    // @ts-expect-error test absence
    expect(payload.items[0].roas).toBeUndefined();
  });

  it("P32: duplicate submit prevented while pending", async () => {
    let resolveAction: (
      val: Awaited<ReturnType<typeof createPixelSnapshotAction>>,
    ) => void;
    vi.mocked(createPixelSnapshotAction).mockReturnValue(
      new Promise((res) => {
        resolveAction = res;
      }),
    );

    const user = userEvent.setup();
    render(
      <PixelClient
        activeLPs={[]}
        initialPreview={mockPreviewAVAILABLE}
        initialPreviewError={null}
      />,
    );
    const inputs = screen.getAllByRole("textbox");
    await user.type(inputs[0], "5");
    await user.type(inputs[1], "10000");
    await user.type(inputs[2], "20000");

    const saveBtn = screen.getByRole("button", { name: /Simpan Snapshot/i });
    await user.click(saveBtn);

    // Disabled during pending
    expect(saveBtn).toBeDisabled();
    expect(inputs[0]).toBeDisabled();
    expect(createPixelSnapshotAction).toHaveBeenCalledTimes(1);

    // Second click does nothing
    await user.click(saveBtn);
    expect(createPixelSnapshotAction).toHaveBeenCalledTimes(1);

    // Resolve
    resolveAction!({
      snapshotId: "snap-1",
      landingPageId: "lp-1",
      businessDate: "2026-10-10",
      capturedAt: new Date(),
      itemCount: 1,
      membershipCount: 1,
      status: "VALID",
    });
  });

  it("P33, P34: success clears inputs and refreshes route without navigation", async () => {
    vi.mocked(createPixelSnapshotAction).mockResolvedValue({
      snapshotId: "snap-1",
      landingPageId: "lp-1",
      businessDate: "2026-10-10",
      capturedAt: new Date(),
      itemCount: 1,
      membershipCount: 1,
      status: "VALID",
    });
    const user = userEvent.setup();
    render(
      <PixelClient
        activeLPs={[]}
        initialPreview={mockPreviewAVAILABLE}
        initialPreviewError={null}
      />,
    );
    const inputs = screen.getAllByRole("textbox");
    await user.type(inputs[0], "5");
    await user.type(inputs[1], "10000");
    await user.type(inputs[2], "20000");

    await user.click(screen.getByRole("button", { name: /Simpan Snapshot/i }));

    await screen.findByText("Snapshot berhasil disimpan.");
    expect(inputs[0]).toHaveValue("");
    expect(inputs[1]).toHaveValue("");
    expect(inputs[2]).toHaveValue("");
    expect(mockRouter.refresh).toHaveBeenCalled();
  });

  it("P35-P37: normal failure preserves input, displays mapped Bahasa error, hides raw DB text", async () => {
    vi.mocked(createPixelSnapshotAction).mockRejectedValue(
      new Error(
        "error: duplicate key value violates unique constraint 'pixel_snapshots_pkey'",
      ),
    );
    const user = userEvent.setup();
    render(
      <PixelClient
        activeLPs={[]}
        initialPreview={mockPreviewAVAILABLE}
        initialPreviewError={null}
      />,
    );
    const inputs = screen.getAllByRole("textbox");
    await user.type(inputs[0], "5");
    await user.type(inputs[1], "10000");
    await user.type(inputs[2], "20000");

    await user.click(screen.getByRole("button", { name: /Simpan Snapshot/i }));

    // Safe Bahasa mapped message
    await screen.findByText(
      "Operasi tidak dapat diselesaikan. Silakan coba lagi.",
    );
    expect(screen.queryByText(/pixel_snapshots_pkey/)).not.toBeInTheDocument();

    // P35: inputs preserved
    expect(inputs[0]).toHaveValue("5");
    expect(inputs[1]).toHaveValue("10000");
    expect(inputs[2]).toHaveValue("20000");
  });

  it("P38-P43: stale preview handling with review gate and refreshed fingerprint", async () => {
    vi.mocked(createPixelSnapshotAction).mockRejectedValueOnce(
      new Error("SNAPSHOT_CAMPAIGN_MEMBERSHIP_CHANGED"),
    );

    const user = userEvent.setup();
    const { rerender } = render(
      <PixelClient
        activeLPs={[]}
        initialPreview={mockPreviewAVAILABLE}
        initialPreviewError={null}
      />,
    );
    const inputs = screen.getAllByRole("textbox");
    await user.type(inputs[0], "5");
    await user.type(inputs[1], "10000");
    await user.type(inputs[2], "20000");

    await user.click(screen.getByRole("button", { name: /Simpan Snapshot/i }));

    // P38: router.refresh called
    expect(mockRouter.refresh).toHaveBeenCalled();

    // P40: review gate activated
    const reviewBtn = await screen.findByRole("button", {
      name: /Saya sudah memeriksa data terbaru/i,
    });
    expect(reviewBtn).toBeInTheDocument();

    // P41: no automatic resubmit & save disabled
    expect(createPixelSnapshotAction).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole("button", { name: /Simpan Snapshot/i }),
    ).toBeDisabled();

    // P39: compatible input preserved after receiving new authoritative preview
    const refreshedPreview: PixelSnapshotPreview = {
      ...mockPreviewAVAILABLE,
      campaignMembershipFingerprint: "fingerprint-refreshed",
    };
    rerender(
      <PixelClient
        activeLPs={[]}
        initialPreview={refreshedPreview}
        initialPreviewError={null}
      />,
    );

    expect(inputs[0]).toHaveValue("5");
    // Review gate must STILL be active
    expect(
      screen.getByRole("button", { name: /Simpan Snapshot/i }),
    ).toBeDisabled();

    // P42: review acknowledgement clears gate
    await user.click(reviewBtn);
    expect(
      screen.queryByRole("button", {
        name: /Saya sudah memeriksa data terbaru/i,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Simpan Snapshot/i }),
    ).not.toBeDisabled();

    // P43: save uses refreshed fingerprint
    vi.mocked(createPixelSnapshotAction).mockResolvedValueOnce({
      snapshotId: "snap-2",
      landingPageId: "lp-1",
      businessDate: "2026-10-10",
      capturedAt: new Date(),
      itemCount: 1,
      membershipCount: 1,
      status: "VALID",
    });

    await user.click(screen.getByRole("button", { name: /Simpan Snapshot/i }));
    expect(createPixelSnapshotAction).toHaveBeenCalledTimes(2);
    expect(
      vi.mocked(createPixelSnapshotAction).mock.calls[1][0]
        .campaignMembershipFingerprint,
    ).toBe("fingerprint-refreshed");
  });

  it("P44: table horizontally scrollable", () => {
    const { container } = render(
      <PixelClient
        activeLPs={[]}
        initialPreview={mockPreviewAVAILABLE}
        initialPreviewError={null}
      />,
    );
    const scrollContainer = container.querySelector(".overflow-x-auto");
    expect(scrollContainer).toBeInTheDocument();
    const table = container.querySelector("table");
    expect(table).toHaveClass("min-w-[800px]");
  });

  it("P45: numeric columns presentation convention (text-right and tabular-nums)", () => {
    const { container } = render(
      <PixelClient
        activeLPs={[]}
        initialPreview={mockPreviewAVAILABLE}
        initialPreviewError={null}
      />,
    );
    const textRightHeaders = container.querySelectorAll("th.text-right");
    expect(textRightHeaders.length).toBe(6); // IKLAN, WEB, SLSH, Spend, CV, ROAS

    const tabularNumCells = container.querySelectorAll(".tabular-nums");
    expect(tabularNumCells.length).toBeGreaterThanOrEqual(4);
  });

  it("P1: unselected workspace shows guidance", () => {
    render(
      <PixelClient
        activeLPs={[]}
        selectedLp=""
        selectedDate=""
        initialPreview={null}
        initialPreviewError={null}
      />,
    );
    expect(
      screen.getByText(
        "Pilih Landing Page dan Tanggal Bisnis untuk memuat data website dan mengisi data Meta.",
      ),
    ).toBeInTheDocument();
  });

  it("P3: create UNKNOWN shows disabled reason", () => {
    render(
      <PixelClient
        activeLPs={[]}
        initialPreview={mockPreviewUNKNOWN}
        initialPreviewError={null}
      />,
    );
    expect(
      screen.getByText(
        "Data website untuk Landing Page dan tanggal ini belum tersedia.",
      ),
    ).toBeInTheDocument();
    const saveBtn = screen.getByRole("button", { name: /Simpan Snapshot/i });
    expect(saveBtn).toBeDisabled();
  });

  it("P4: create incomplete inputs shows disabled reason", () => {
    render(
      <PixelClient
        activeLPs={[]}
        initialPreview={mockPreviewAVAILABLE}
        initialPreviewError={null}
      />,
    );
    expect(
      screen.getByText(
        "Lengkapi IKLAN, Spend, dan Meta Conversion Value untuk semua campaign.",
      ),
    ).toBeInTheDocument();
    const saveBtn = screen.getByRole("button", { name: /Simpan Snapshot/i });
    expect(saveBtn).toBeDisabled();
  });

  it("P5: valid create does not show misleading disabled reason", async () => {
    const user = userEvent.setup();
    render(
      <PixelClient
        activeLPs={[]}
        initialPreview={mockPreviewAVAILABLE}
        initialPreviewError={null}
      />,
    );
    const inputs = screen.getAllByRole("textbox");
    await user.type(inputs[0], "10");
    await user.type(inputs[1], "50000");
    await user.type(inputs[2], "100000");

    expect(
      screen.queryByText(
        "Lengkapi IKLAN, Spend, dan Meta Conversion Value untuk semua campaign.",
      ),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText("Periksa kembali input Meta yang tidak valid."),
    ).not.toBeInTheDocument();
    const saveBtn = screen.getByRole("button", { name: /Simpan Snapshot/i });
    expect(saveBtn).not.toBeDisabled();
  });

  it("P6, P7: successful create exposes authoritative detail link and clears inputs", async () => {
    vi.mocked(createPixelSnapshotAction).mockResolvedValue({
      snapshotId: "snap-authoritative-123",
      landingPageId: "lp-1",
      businessDate: "2026-10-10",
      capturedAt: new Date(),
      itemCount: 1,
      membershipCount: 1,
      status: "VALID",
    });
    const user = userEvent.setup();
    render(
      <PixelClient
        activeLPs={[]}
        initialPreview={mockPreviewAVAILABLE}
        initialPreviewError={null}
      />,
    );
    const inputs = screen.getAllByRole("textbox");
    await user.type(inputs[0], "5");
    await user.type(inputs[1], "10000");
    await user.type(inputs[2], "20000");

    await user.click(screen.getByRole("button", { name: /Simpan Snapshot/i }));

    await screen.findByText("Snapshot berhasil disimpan.");
    const detailLink = screen.getByRole("link", { name: /Lihat Detail/i });
    expect(detailLink).toBeInTheDocument();
    expect(detailLink).toHaveAttribute(
      "href",
      "/tracking/pixel/snapshots/snap-authoritative-123",
    );
    expect(inputs[0]).toHaveValue("");
    expect(inputs[1]).toHaveValue("");
    expect(inputs[2]).toHaveValue("");
  });

  it("P12, P13, P14: campaign inputs have descriptive accessible names containing campaign identity", () => {
    render(
      <PixelClient
        activeLPs={[]}
        initialPreview={mockPreviewAVAILABLE}
        initialPreviewError={null}
      />,
    );
    // row 1 has metaCampaignName: "Camp 1"
    expect(
      screen.getByRole("textbox", { name: "IKLAN untuk Camp 1" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("textbox", { name: "Spend untuk Camp 1" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("textbox", {
        name: "Meta Conversion Value untuk Camp 1",
      }),
    ).toBeInTheDocument();
  });

  it("P15: placeholder does not convert blank input to zero", () => {
    render(
      <PixelClient
        activeLPs={[]}
        initialPreview={mockPreviewAVAILABLE}
        initialPreviewError={null}
      />,
    );
    const iklanInput = screen.getByRole("textbox", {
      name: "IKLAN untuk Camp 1",
    });
    expect(iklanInput).toHaveAttribute("placeholder", "0");
    expect(iklanInput).toHaveValue(""); // Blank state remains blank
  });

  it("P23: server error feedback does not expose raw error", async () => {
    vi.mocked(createPixelSnapshotAction).mockRejectedValueOnce(
      new Error(
        'FATAL: relation "pixel_snapshots" does not exist (SQL: SELECT * FROM pixel_snapshots)',
      ),
    );
    const user = userEvent.setup();
    render(
      <PixelClient
        activeLPs={[]}
        initialPreview={mockPreviewAVAILABLE}
        initialPreviewError={null}
      />,
    );
    const inputs = screen.getAllByRole("textbox");
    await user.type(inputs[0], "10");
    await user.type(inputs[1], "50000");
    await user.type(inputs[2], "100000");

    await user.click(screen.getByRole("button", { name: /Simpan Snapshot/i }));

    const alert = await screen.findByRole("alert");
    expect(alert).toBeInTheDocument();
    expect(alert).toHaveTextContent(
      "Operasi tidak dapat diselesaikan. Silakan coba lagi.",
    );
    expect(screen.queryByText(/pixel_snapshots/)).not.toBeInTheDocument();
    expect(screen.queryByText(/FATAL/)).not.toBeInTheDocument();
  });

  it("P24: success/error accessibility additions do not alter mutation payloads", async () => {
    vi.mocked(createPixelSnapshotAction).mockResolvedValueOnce({
      snapshotId: "snap-payload-verified-123",
      landingPageId: "lp-1",
      businessDate: "2026-10-10",
      capturedAt: new Date(),
      itemCount: 1,
      membershipCount: 1,
      status: "VALID",
    });
    const user = userEvent.setup();
    render(
      <PixelClient
        activeLPs={[]}
        initialPreview={mockPreviewAVAILABLE}
        initialPreviewError={null}
      />,
    );
    const inputs = screen.getAllByRole("textbox");
    await user.type(inputs[0], "12");
    await user.type(inputs[1], "60000");
    await user.type(inputs[2], "120000");

    await user.click(screen.getByRole("button", { name: /Simpan Snapshot/i }));

    await screen.findByText("Snapshot berhasil disimpan.");
    expect(createPixelSnapshotAction).toHaveBeenCalledTimes(1);
    expect(createPixelSnapshotAction).toHaveBeenCalledWith({
      landingPageId: "lp-1",
      businessDate: "2026-10-10",
      campaignMembershipFingerprint: "fingerprint-1",
      items: [
        {
          metaCampaignId: "c-1",
          metaLeads: 12,
          spend: "60000",
          metaConversionValue: "120000",
        },
      ],
    });
  });

  it("A1: preview error does not show misleading empty-workspace guidance", () => {
    render(
      <PixelClient
        activeLPs={[]}
        selectedLp="lp-invalid"
        selectedDate="2026-10-10"
        initialPreview={null}
        initialPreviewError="Landing Page tidak aktif atau tidak ditemukan."
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Landing Page tidak aktif atau tidak ditemukan.",
    );
    expect(
      screen.queryByText(
        "Pilih Landing Page dan Tanggal Bisnis untuk memuat data website dan mengisi data Meta.",
      ),
    ).not.toBeInTheDocument();
  });

  it("A2: populated-invalid create input gets correct disabled feedback", async () => {
    const user = userEvent.setup();
    render(
      <PixelClient
        activeLPs={[]}
        initialPreview={mockPreviewAVAILABLE}
        initialPreviewError={null}
      />,
    );
    const inputs = screen.getAllByRole("textbox");
    // Populate all fields so it's not incomplete, but make one invalid
    await user.type(inputs[0], "abc"); // invalid IKLAN
    await user.type(inputs[1], "50000");
    await user.type(inputs[2], "100000");

    expect(
      screen.getByText("Periksa kembali input Meta yang tidak valid."),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(
        "Lengkapi IKLAN, Spend, dan Meta Conversion Value untuk semua campaign.",
      ),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Simpan Snapshot/i }),
    ).toBeDisabled();
  });

  it("A3: created detail link uses exact action-returned ID", async () => {
    vi.mocked(createPixelSnapshotAction).mockResolvedValueOnce({
      snapshotId: "snap-exact-id-999",
      landingPageId: "lp-1",
      businessDate: "2026-10-10",
      capturedAt: new Date(),
      itemCount: 1,
      membershipCount: 1,
      status: "VALID",
    });
    const user = userEvent.setup();
    render(
      <PixelClient
        activeLPs={[]}
        initialPreview={mockPreviewAVAILABLE}
        initialPreviewError={null}
      />,
    );
    const inputs = screen.getAllByRole("textbox");
    await user.type(inputs[0], "10");
    await user.type(inputs[1], "1000");
    await user.type(inputs[2], "2000");

    await user.click(screen.getByRole("button", { name: /Simpan Snapshot/i }));

    const link = await screen.findByRole("link", { name: /Lihat Detail/i });
    expect(link).toHaveAttribute(
      "href",
      "/tracking/pixel/snapshots/snap-exact-id-999",
    );
  });

  it("A4: stale created detail link is cleared when context changes or new operation occurs", async () => {
    vi.mocked(createPixelSnapshotAction).mockResolvedValueOnce({
      snapshotId: "snap-first-id",
      landingPageId: "lp-1",
      businessDate: "2026-10-10",
      capturedAt: new Date(),
      itemCount: 1,
      membershipCount: 1,
      status: "VALID",
    });
    const user = userEvent.setup();
    const { container } = render(
      <PixelClient
        activeLPs={[
          { id: "lp-1", name: "LP 1" },
          { id: "lp-2", name: "LP 2" },
        ]}
        selectedLp="lp-1"
        selectedDate="2026-10-10"
        initialPreview={mockPreviewAVAILABLE}
        initialPreviewError={null}
      />,
    );
    const inputs = screen.getAllByRole("textbox");
    await user.type(inputs[0], "10");
    await user.type(inputs[1], "1000");
    await user.type(inputs[2], "2000");

    await user.click(screen.getByRole("button", { name: /Simpan Snapshot/i }));

    expect(
      await screen.findByRole("link", { name: /Lihat Detail/i }),
    ).toBeInTheDocument();

    // Change date context
    const dateInput = container.querySelector(
      'input[type="date"]',
    ) as HTMLInputElement;
    fireEvent.change(dateInput, { target: { value: "2026-10-11" } });

    // Success and detail link must be cleared
    expect(
      screen.queryByRole("link", { name: /Lihat Detail/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText("Snapshot berhasil disimpan."),
    ).not.toBeInTheDocument();
  });

  it("A7: placeholder zero does not enter mutation payload", async () => {
    vi.mocked(createPixelSnapshotAction).mockResolvedValueOnce({
      snapshotId: "snap-payload-check",
      landingPageId: "lp-1",
      businessDate: "2026-10-10",
      capturedAt: new Date(),
      itemCount: 1,
      membershipCount: 1,
      status: "VALID",
    });
    const user = userEvent.setup();
    render(
      <PixelClient
        activeLPs={[]}
        initialPreview={mockPreviewAVAILABLE}
        initialPreviewError={null}
      />,
    );
    // When inputs are blank (showing placeholder 0), save is disabled
    expect(
      screen.getByRole("button", { name: /Simpan Snapshot/i }),
    ).toBeDisabled();
    expect(createPixelSnapshotAction).not.toHaveBeenCalled();

    // Only actual typed non-zero values enter the payload
    const inputs = screen.getAllByRole("textbox");
    await user.type(inputs[0], "7");
    await user.type(inputs[1], "35000");
    await user.type(inputs[2], "70000");

    await user.click(screen.getByRole("button", { name: /Simpan Snapshot/i }));
    await screen.findByText("Snapshot berhasil disimpan.");

    expect(createPixelSnapshotAction).toHaveBeenCalledWith(
      expect.objectContaining({
        items: [
          {
            metaCampaignId: "c-1",
            metaLeads: 7,
            spend: "35000",
            metaConversionValue: "70000",
          },
        ],
      }),
    );
  });

  describe("Coverage Authority UI Semantics (S25-S28)", () => {
    it("S25: AVAILABLE UI renders Sudah diimpor", () => {
      render(
        <PixelClient
          activeLPs={[]}
          initialPreview={mockPreviewAVAILABLE}
          initialPreviewError={null}
        />,
      );
      expect(screen.getByText("Sudah diimpor")).toBeInTheDocument();
    });

    it("S26: UNKNOWN UI renders Belum diimpor", () => {
      render(
        <PixelClient
          activeLPs={[]}
          initialPreview={mockPreviewUNKNOWN}
          initialPreviewError={null}
        />,
      );
      expect(screen.getByText("Belum diimpor")).toBeInTheDocument();
    });

    it("S27: true zero UI renders 0 for WEB leads", () => {
      const mockZeroAvailable: PixelSnapshotPreview = {
        ...mockPreviewAVAILABLE,
        rows: [
          {
            metaCampaignId: "c-1",
            metaCampaignName: "Camp 1",
            adAccountId: "a-1",
            adAccountName: "Acc 1",
            websiteLeads: 0,
          },
        ],
        diagnostics: {
          totalWebsiteLeads: 0,
          unattributedWebsiteLeads: 0,
          inactiveCampaignWebsiteLeads: 0,
        },
      };
      render(
        <PixelClient
          activeLPs={[]}
          initialPreview={mockZeroAvailable}
          initialPreviewError={null}
        />,
      );
      expect(screen.getByText("Sudah diimpor")).toBeInTheDocument();
      const cells = screen.getAllByRole("cell");
      expect(cells[3]).toHaveTextContent("0");
    });

    it("S28: unknown UI renders — for WEB leads and SLSH", () => {
      render(
        <PixelClient
          activeLPs={[]}
          initialPreview={mockPreviewUNKNOWN}
          initialPreviewError={null}
        />,
      );
      expect(screen.getByText("Belum diimpor")).toBeInTheDocument();
      const dashes = screen.getAllByText("—");
      expect(dashes.length).toBeGreaterThanOrEqual(2);
    });
  });
});
