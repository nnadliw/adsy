import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  render,
  screen,
  fireEvent,
  waitFor,
  cleanup,
} from "@testing-library/react";
import { ReplacePixelClient } from "./replace-pixel-client";
import { replacePixelSnapshotAction } from "../../../../../snapshots/(actions)/replace";
import { useRouter } from "next/navigation";
import type { SnapshotDetail } from "@/modules/snapshots/application/queries";
import type { PixelSnapshotPreview } from "@/modules/snapshots/application/preview-service";

vi.mock("../../../../../snapshots/(actions)/replace", () => ({
  replacePixelSnapshotAction: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: vi.fn(),
}));

const mockTargetDetail: SnapshotDetail = {
  snapshotId: "target-123",
  landingPageId: "lp-1",
  landingPageName: "LP Target Utama",
  businessDate: "2026-10-10",
  capturedAt: new Date("2026-10-10T12:00:00Z"),
  status: "VALID",
  createdBy: "usr-creator",
  replacesSnapshotId: null,
  replacementSnapshotId: null,
  voidedAt: null,
  voidedBy: null,
  voidReason: null,
  membershipCount: 1,
  items: [
    {
      snapshotItemId: "old-item-1",
      metaCampaignId: "c-old",
      metaCampaignName: "Old Historical Campaign",
      adAccountId: "act-1",
      adAccountName: "Act 1",
      metaLeads: 5,
      websiteLeads: 99, // Should NOT be used
      slsh: 94,
      spend: "1000",
      metaConversionValue: "2000",
      roas: "2",
    },
  ],
};

const mockPreview: PixelSnapshotPreview = {
  landingPage: { id: "lp-1", name: "LP Target Utama" },
  businessDate: "2026-10-10",
  campaignMembershipFingerprint: "fingerprint-1",
  websiteDataStatus: "AVAILABLE",
  diagnostics: {
    totalWebsiteLeads: 3, // Fresh WEB=3
    unattributedWebsiteLeads: 0,
    inactiveCampaignWebsiteLeads: 0,
  },
  rows: [
    {
      metaCampaignId: "c-active-1",
      metaCampaignName: "Current Active Campaign",
      adAccountId: "act-1",
      adAccountName: "Ad Account 1",
      websiteLeads: 3, // Fresh WEB=3
    },
  ],
};

function getFormInputs(): HTMLInputElement[] {
  return screen
    .getAllByRole("textbox")
    .filter((el) => el.tagName === "INPUT") as HTMLInputElement[];
}

describe("ReplacePixelClient", () => {
  const mockPush = vi.fn();
  const mockRefresh = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useRouter).mockReturnValue({
      push: mockPush,
      refresh: mockRefresh,
      replace: vi.fn(),
      back: vi.fn(),
      forward: vi.fn(),
      prefetch: vi.fn(),
    } as unknown as ReturnType<typeof useRouter>);
  });

  afterEach(() => {
    cleanup();
  });

  it("RP1, RP3, RP6, A2: target LP/date read-only, fresh preview authority (old WEB 99 vs fresh WEB 3), manual inputs start blank", () => {
    render(
      <ReplacePixelClient
        targetDetail={mockTargetDetail}
        initialPreview={mockPreview}
      />,
    );

    // RP1: Target LP and business date displayed
    expect(screen.getByText("LP Target Utama")).toBeInTheDocument();
    expect(screen.getByText("10-10-2026")).toBeInTheDocument();

    // RP3, A2: Fresh preview WEB=3 authoritative, old frozen WEB=99 not rendered
    expect(screen.getByRole("cell", { name: "3" })).toBeInTheDocument();
    expect(screen.queryByText("99")).not.toBeInTheDocument();
    expect(
      screen.queryByText("Old Historical Campaign"),
    ).not.toBeInTheDocument();

    // RP6: Initial manual inputs blank
    const inputs = getFormInputs();
    expect(inputs[0]).toHaveValue(""); // IKLAN
    expect(inputs[1]).toHaveValue(""); // Spend
    expect(inputs[2]).toHaveValue(""); // Meta Conversion Value

    // Submit disabled initially because inputs and reason are blank
    const submitBtn = screen.getByRole("button", {
      name: /Replace Snapshot/i,
    });
    expect(submitBtn).toBeDisabled();
  });

  it("RP4, RP5: websiteDataStatus UNKNOWN displays warning and disables submit", () => {
    const unknownPreview: PixelSnapshotPreview = {
      ...mockPreview,
      websiteDataStatus: "UNKNOWN",
      diagnostics: {
        totalWebsiteLeads: 0,
        unattributedWebsiteLeads: 0,
        inactiveCampaignWebsiteLeads: 0,
      },
      rows: [],
    };

    render(
      <ReplacePixelClient
        targetDetail={mockTargetDetail}
        initialPreview={unknownPreview}
      />,
    );

    expect(
      screen.getByText(
        /Data website belum tersedia untuk Landing Page dan tanggal ini\. Penggantian tidak dapat dilakukan\./i,
      ),
    ).toBeInTheDocument();

    const submitBtn = screen.getByRole("button", {
      name: /Replace Snapshot/i,
    });
    expect(submitBtn).toBeDisabled();
  });

  it("RP7, RP8, RP9, RP10, RP11: client validation for IKLAN, Spend, Meta Conversion Value, reason, SLSH and ROAS presentation", () => {
    render(
      <ReplacePixelClient
        targetDetail={mockTargetDetail}
        initialPreview={mockPreview}
      />,
    );

    const inputs = getFormInputs();
    const reasonArea = screen.getByLabelText(/Alasan Penggantian/i);
    const submitBtn = screen.getByRole("button", {
      name: /Replace Snapshot/i,
    });

    // Enter valid inputs: IKLAN=10 (WEB=3 -> SLSH = 10 - 3 = 7), Spend=50000, CV=100000 (ROAS = 2)
    fireEvent.change(inputs[0], { target: { value: "10" } });
    fireEvent.change(inputs[1], { target: { value: "50000" } });
    fireEvent.change(inputs[2], { target: { value: "100000" } });
    fireEvent.change(reasonArea, { target: { value: "Valid reason text" } });

    // RP9: SLSH is 7
    expect(screen.getByRole("cell", { name: "7" })).toBeInTheDocument();
    // RP10: ROAS is 2
    expect(screen.getByRole("cell", { name: "2" })).toBeInTheDocument();
    expect(submitBtn).not.toBeDisabled();

    // RP7: IKLAN invalid (negative)
    fireEvent.change(inputs[0], { target: { value: "-1" } });
    expect(submitBtn).toBeDisabled();

    // IKLAN valid 0
    fireEvent.change(inputs[0], { target: { value: "0" } });
    expect(submitBtn).not.toBeDisabled();

    // RP8: Spend > 2^63 - 1 (9223372036854775808n) invalid
    fireEvent.change(inputs[1], {
      target: { value: "9223372036854775808" },
    });
    expect(submitBtn).toBeDisabled();

    // Spend = 2^63 - 1 (9223372036854775807n) valid
    fireEvent.change(inputs[1], {
      target: { value: "9223372036854775807" },
    });
    expect(submitBtn).not.toBeDisabled();

    // RP11: reason blank or whitespace-only invalid
    fireEvent.change(reasonArea, { target: { value: "   " } });
    expect(submitBtn).toBeDisabled();
  });

  it("RP12, RP13, RP15: exact payload sent, excluded fields absent, success navigates to new snapshot ID", async () => {
    vi.mocked(replacePixelSnapshotAction).mockResolvedValue({
      oldSnapshotId: "target-123",
      newSnapshotId: "snap-new-999",
      status: "VALID",
      capturedAt: new Date(),
      landingPageId: "lp-1",
      businessDate: "2026-10-10",
      oldSnapshotStatus: "VOID",
    });

    render(
      <ReplacePixelClient
        targetDetail={mockTargetDetail}
        initialPreview={mockPreview}
      />,
    );

    const inputs = getFormInputs();
    fireEvent.change(inputs[0], { target: { value: "15" } });
    fireEvent.change(inputs[1], { target: { value: "75.000" } });
    fireEvent.change(inputs[2], { target: { value: "150.000" } });

    const reasonArea = screen.getByLabelText(/Alasan Penggantian/i);
    fireEvent.change(reasonArea, {
      target: { value: "  Correction of Meta numbers  " },
    });

    const submitBtn = screen.getByRole("button", {
      name: /Replace Snapshot/i,
    });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(replacePixelSnapshotAction).toHaveBeenCalledTimes(1);
      expect(replacePixelSnapshotAction).toHaveBeenCalledWith({
        targetSnapshotId: "target-123",
        campaignMembershipFingerprint: "fingerprint-1",
        reason: "Correction of Meta numbers",
        items: [
          {
            metaCampaignId: "c-active-1",
            metaLeads: 15,
            spend: "75000",
            metaConversionValue: "150000",
          },
        ],
      });

      // RP13: Explicit check that no unauthorized fields are present in payload
      const callArg = vi.mocked(replacePixelSnapshotAction).mock.calls[0][0];
      expect(Object.keys(callArg).sort()).toEqual([
        "campaignMembershipFingerprint",
        "items",
        "reason",
        "targetSnapshotId",
      ]);
      const itemKeys = Object.keys(callArg.items[0]).sort();
      expect(itemKeys).toEqual([
        "metaCampaignId",
        "metaConversionValue",
        "metaLeads",
        "spend",
      ]);

      // RP15: Navigates to /tracking/pixel/snapshots/<newSnapshotId>
      expect(mockPush).toHaveBeenCalledWith(
        "/tracking/pixel/snapshots/snap-new-999",
      );
    });
  });

  it("RP14, A6: rapid double submit invokes replace action exactly once", async () => {
    let resolveAction!: (val: unknown) => void;
    const actionPromise = new Promise((resolve) => {
      resolveAction = resolve;
    });
    vi.mocked(replacePixelSnapshotAction).mockImplementation(
      () =>
        actionPromise as unknown as Promise<{
          oldSnapshotId: string;
          newSnapshotId: string;
          status: string;
          capturedAt: Date;
          landingPageId: string;
          businessDate: string;
          oldSnapshotStatus: string;
        }>,
    );

    render(
      <ReplacePixelClient
        targetDetail={mockTargetDetail}
        initialPreview={mockPreview}
      />,
    );

    const inputs = getFormInputs();
    fireEvent.change(inputs[0], { target: { value: "10" } });
    fireEvent.change(inputs[1], { target: { value: "1000" } });
    fireEvent.change(inputs[2], { target: { value: "2000" } });
    fireEvent.change(screen.getByLabelText(/Alasan Penggantian/i), {
      target: { value: "Test double submit" },
    });

    const submitBtn = screen.getByRole("button", {
      name: /Replace Snapshot/i,
    });

    // Rapid double click
    fireEvent.click(submitBtn);
    fireEvent.click(submitBtn);
    fireEvent.click(submitBtn);

    expect(replacePixelSnapshotAction).toHaveBeenCalledTimes(1);

    resolveAction({ newSnapshotId: "snap-double-1" });

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith(
        "/tracking/pixel/snapshots/snap-double-1",
      );
    });
  });

  it("RP16: normal action failure preserves inputs and reason", async () => {
    vi.mocked(replacePixelSnapshotAction).mockRejectedValue(
      new Error("Invalid metaLeads"),
    );

    render(
      <ReplacePixelClient
        targetDetail={mockTargetDetail}
        initialPreview={mockPreview}
      />,
    );

    const inputs = getFormInputs();
    fireEvent.change(inputs[0], { target: { value: "10" } });
    fireEvent.change(inputs[1], { target: { value: "1000" } });
    fireEvent.change(inputs[2], { target: { value: "2000" } });

    const reasonArea = screen.getByLabelText(
      /Alasan Penggantian/i,
    ) as HTMLTextAreaElement;
    fireEvent.change(reasonArea, { target: { value: "Keep this reason" } });

    fireEvent.click(screen.getByRole("button", { name: /Replace Snapshot/i }));

    await waitFor(() => {
      expect(screen.getByText("Nilai IKLAN tidak valid.")).toBeInTheDocument();
      expect(inputs[0]).toHaveValue("10");
      expect(inputs[1]).toHaveValue("1000");
      expect(inputs[2]).toHaveValue("2000");
      expect(reasonArea.value).toBe("Keep this reason");
    });
  });

  it("RP17-RP25, A3: stale reconciliation (A, B -> A, C), survives router.refresh(), review gate clears gate only, refreshed fingerprint used", async () => {
    vi.mocked(replacePixelSnapshotAction).mockRejectedValueOnce(
      new Error("SNAPSHOT_CAMPAIGN_MEMBERSHIP_CHANGED"),
    );

    const twoCampaignPreview: PixelSnapshotPreview = {
      ...mockPreview,
      campaignMembershipFingerprint: "fingerprint-1",
      rows: [
        {
          metaCampaignId: "c-A",
          metaCampaignName: "Campaign A",
          adAccountId: "act-1",
          adAccountName: "Act 1",
          websiteLeads: 10,
        },
        {
          metaCampaignId: "c-B",
          metaCampaignName: "Campaign B",
          adAccountId: "act-1",
          adAccountName: "Act 1",
          websiteLeads: 20,
        },
      ],
    };

    const { rerender } = render(
      <ReplacePixelClient
        targetDetail={mockTargetDetail}
        initialPreview={twoCampaignPreview}
      />,
    );

    // Populate values for A and B
    const initialInputs = getFormInputs();
    // A:
    fireEvent.change(initialInputs[0], { target: { value: "12" } });
    fireEvent.change(initialInputs[1], { target: { value: "50000" } });
    fireEvent.change(initialInputs[2], { target: { value: "100000" } });
    // B:
    fireEvent.change(initialInputs[3], { target: { value: "25" } });
    fireEvent.change(initialInputs[4], { target: { value: "80000" } });
    fireEvent.change(initialInputs[5], { target: { value: "160000" } });

    const reasonArea = screen.getByLabelText(
      /Alasan Penggantian/i,
    ) as HTMLTextAreaElement;
    fireEvent.change(reasonArea, {
      target: { value: "Preserved reason on stale" },
    });

    // First submit fails with SNAPSHOT_CAMPAIGN_MEMBERSHIP_CHANGED
    const submitBtn = screen.getByRole("button", {
      name: /Replace Snapshot/i,
    });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      // RP17: Triggers router.refresh()
      expect(mockRefresh).toHaveBeenCalledTimes(1);
      // RP22: Review gate active
      expect(
        screen.getByText(/Daftar Campaign telah berubah di server\./i),
      ).toBeInTheDocument();
    });

    // RP23: No auto-resubmit occurred
    expect(replacePixelSnapshotAction).toHaveBeenCalledTimes(1);

    // Simulate server delivering refreshed props (A survives, B dropped, C added)
    const refreshedPreview: PixelSnapshotPreview = {
      ...mockPreview,
      campaignMembershipFingerprint: "fingerprint-2",
      rows: [
        {
          metaCampaignId: "c-A", // Surviving
          metaCampaignName: "Campaign A",
          adAccountId: "act-1",
          adAccountName: "Act 1",
          websiteLeads: 10,
        },
        {
          metaCampaignId: "c-C", // New campaign
          metaCampaignName: "Campaign C",
          adAccountId: "act-1",
          adAccountName: "Act 1",
          websiteLeads: 30,
        },
      ],
    };

    rerender(
      <ReplacePixelClient
        targetDetail={mockTargetDetail}
        initialPreview={refreshedPreview}
      />,
    );

    // RP21: Reason preserved across prop refresh
    expect(reasonArea.value).toBe("Preserved reason on stale");

    const refreshedInputs = getFormInputs();
    // RP18: Surviving campaign A values preserved
    expect(refreshedInputs[0]).toHaveValue("12");
    expect(refreshedInputs[1]).toHaveValue("50000");
    expect(refreshedInputs[2]).toHaveValue("100000");

    // RP19, RP20: Removed campaign B dropped, New campaign C initialized blank
    expect(screen.queryByText("Campaign B")).not.toBeInTheDocument();
    expect(screen.getByText("Campaign C")).toBeInTheDocument();
    expect(refreshedInputs[3]).toHaveValue("");
    expect(refreshedInputs[4]).toHaveValue("");
    expect(refreshedInputs[5]).toHaveValue("");

    // Submit remains disabled because requiresReview is true and campaign C is blank
    expect(submitBtn).toBeDisabled();

    // RP24: Acknowledgement clears review gate only, does NOT auto-submit
    const ackBtn = screen.getByRole("button", {
      name: /Saya sudah memeriksa data terbaru/i,
    });
    fireEvent.click(ackBtn);
    expect(
      screen.queryByText(/Daftar Campaign telah berubah di server\./i),
    ).not.toBeInTheDocument();
    expect(replacePixelSnapshotAction).toHaveBeenCalledTimes(1); // No new call yet

    // Now fill in values for Campaign C
    fireEvent.change(refreshedInputs[3], { target: { value: "35" } });
    fireEvent.change(refreshedInputs[4], { target: { value: "90000" } });
    fireEvent.change(refreshedInputs[5], { target: { value: "180000" } });

    expect(submitBtn).not.toBeDisabled();

    // Subsequent manual submit uses refreshed fingerprint-2
    vi.mocked(replacePixelSnapshotAction).mockResolvedValueOnce({
      oldSnapshotId: "target-123",
      newSnapshotId: "snap-reconciled-ok",
      status: "VALID",
      capturedAt: new Date(),
      landingPageId: "lp-1",
      businessDate: "2026-10-10",
      oldSnapshotStatus: "VOID",
    });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(replacePixelSnapshotAction).toHaveBeenCalledTimes(2);
      // RP25: Refreshed fingerprint-2 used
      expect(replacePixelSnapshotAction).toHaveBeenLastCalledWith({
        targetSnapshotId: "target-123",
        campaignMembershipFingerprint: "fingerprint-2",
        reason: "Preserved reason on stale",
        items: [
          {
            metaCampaignId: "c-A",
            metaLeads: 12,
            spend: "50000",
            metaConversionValue: "100000",
          },
          {
            metaCampaignId: "c-C",
            metaLeads: 35,
            spend: "90000",
            metaConversionValue: "180000",
          },
        ],
      });
      expect(mockPush).toHaveBeenCalledWith(
        "/tracking/pixel/snapshots/snap-reconciled-ok",
      );
    });
  });

  it("RP26: SNAPSHOT_REPLACEMENT_TARGET_NOT_VALID handled safely", async () => {
    vi.mocked(replacePixelSnapshotAction).mockRejectedValue(
      new Error("SNAPSHOT_REPLACEMENT_TARGET_NOT_VALID"),
    );

    render(
      <ReplacePixelClient
        targetDetail={mockTargetDetail}
        initialPreview={mockPreview}
      />,
    );

    const inputs = getFormInputs();
    fireEvent.change(inputs[0], { target: { value: "10" } });
    fireEvent.change(inputs[1], { target: { value: "1000" } });
    fireEvent.change(inputs[2], { target: { value: "2000" } });
    fireEvent.change(screen.getByLabelText(/Alasan Penggantian/i), {
      target: { value: "Target void test" },
    });

    fireEvent.click(screen.getByRole("button", { name: /Replace Snapshot/i }));

    await waitFor(() => {
      expect(
        screen.getByText(
          "Target snapshot tidak lagi VALID (mungkin sudah di-VOID).",
        ),
      ).toBeInTheDocument();
    });
  });

  it("RP27: SNAPSHOT_REPLACEMENT_ALREADY_EXISTS handled safely", async () => {
    vi.mocked(replacePixelSnapshotAction).mockRejectedValue(
      new Error("SNAPSHOT_REPLACEMENT_ALREADY_EXISTS"),
    );

    render(
      <ReplacePixelClient
        targetDetail={mockTargetDetail}
        initialPreview={mockPreview}
      />,
    );

    const inputs = getFormInputs();
    fireEvent.change(inputs[0], { target: { value: "10" } });
    fireEvent.change(inputs[1], { target: { value: "1000" } });
    fireEvent.change(inputs[2], { target: { value: "2000" } });
    fireEvent.change(screen.getByLabelText(/Alasan Penggantian/i), {
      target: { value: "Already replaced test" },
    });

    fireEvent.click(screen.getByRole("button", { name: /Replace Snapshot/i }));

    await waitFor(() => {
      expect(
        screen.getByText(
          "Snapshot ini sudah pernah digantikan oleh snapshot lain.",
        ),
      ).toBeInTheDocument();
    });
  });

  it("RP28, A4: raw database error text is hidden and safe Bahasa message rendered", async () => {
    vi.mocked(replacePixelSnapshotAction).mockRejectedValue(
      new Error(
        'ERROR: column "secret_db_field" of relation "pixel_snapshots" does not exist',
      ),
    );

    render(
      <ReplacePixelClient
        targetDetail={mockTargetDetail}
        initialPreview={mockPreview}
      />,
    );

    const inputs = getFormInputs();
    fireEvent.change(inputs[0], { target: { value: "10" } });
    fireEvent.change(inputs[1], { target: { value: "1000" } });
    fireEvent.change(inputs[2], { target: { value: "2000" } });
    fireEvent.change(screen.getByLabelText(/Alasan Penggantian/i), {
      target: { value: "DB error test" },
    });

    fireEvent.click(screen.getByRole("button", { name: /Replace Snapshot/i }));

    await waitFor(() => {
      expect(
        screen.getByText(
          "Operasi tidak dapat diselesaikan. Silakan coba lagi.",
        ),
      ).toBeInTheDocument();
      expect(screen.queryByText(/secret_db_field/)).not.toBeInTheDocument();
      expect(screen.queryByText(/pixel_snapshots/)).not.toBeInTheDocument();
    });
  });

  it("P19: Replace UNKNOWN shows disabled reason", () => {
    const unknownPreview = {
      ...mockPreview,
      websiteDataStatus: "UNKNOWN" as const,
      rows: [],
    };
    render(
      <ReplacePixelClient
        targetDetail={mockTargetDetail}
        initialPreview={unknownPreview}
      />,
    );
    expect(
      screen.getByText(
        "Data website untuk Landing Page dan tanggal ini belum tersedia.",
      ),
    ).toBeInTheDocument();
    const btn = screen.getByRole("button", { name: /Replace Snapshot/i });
    expect(btn).toBeDisabled();
  });

  it("P20: Replace incomplete-input shows disabled reason", () => {
    render(
      <ReplacePixelClient
        targetDetail={mockTargetDetail}
        initialPreview={mockPreview}
      />,
    );
    // Reason is blank initially
    expect(
      screen.getByText("Masukkan alasan penggantian snapshot."),
    ).toBeInTheDocument();

    // Now fill reason, but leave campaign inputs blank
    fireEvent.change(screen.getByLabelText(/Alasan Penggantian/i), {
      target: { value: "A valid reason" },
    });
    expect(
      screen.getByText(
        "Lengkapi IKLAN, Spend, dan Meta Conversion Value untuk semua campaign.",
      ),
    ).toBeInTheDocument();
    const btn = screen.getByRole("button", { name: /Replace Snapshot/i });
    expect(btn).toBeDisabled();
  });

  it("P21, P22: Replace requiresReview shows disabled reason and acknowledgement clears review gate only", async () => {
    vi.mocked(replacePixelSnapshotAction).mockRejectedValueOnce(
      new Error("SNAPSHOT_CAMPAIGN_MEMBERSHIP_CHANGED"),
    );

    render(
      <ReplacePixelClient
        targetDetail={mockTargetDetail}
        initialPreview={mockPreview}
      />,
    );

    const inputs = getFormInputs();
    fireEvent.change(inputs[0], { target: { value: "10" } });
    fireEvent.change(inputs[1], { target: { value: "1000" } });
    fireEvent.change(inputs[2], { target: { value: "2000" } });
    fireEvent.change(screen.getByLabelText(/Alasan Penggantian/i), {
      target: { value: "Stale review test" },
    });

    const btn = screen.getByRole("button", { name: /Replace Snapshot/i });
    fireEvent.click(btn);

    await waitFor(() => {
      // P21: Disabled reason when requiresReview is true
      expect(
        screen.getByText("Periksa data terbaru sebelum melanjutkan."),
      ).toBeInTheDocument();
      expect(btn).toBeDisabled();
    });

    // P22: Click acknowledgement button
    const ackBtn = screen.getByRole("button", {
      name: /Saya sudah memeriksa data terbaru/i,
    });
    fireEvent.click(ackBtn);

    // Clears review gate, disabled reason disappears, submit becomes enabled
    expect(
      screen.queryByText("Periksa data terbaru sebelum melanjutkan."),
    ).not.toBeInTheDocument();
    expect(btn).not.toBeDisabled();
  });

  it("A10: all 5.5.3 stale reconciliation tests remain green and preserve inputs under review gate", async () => {
    vi.mocked(replacePixelSnapshotAction).mockRejectedValueOnce(
      new Error("SNAPSHOT_CAMPAIGN_MEMBERSHIP_CHANGED"),
    );

    render(
      <ReplacePixelClient
        targetDetail={mockTargetDetail}
        initialPreview={mockPreview}
      />,
    );

    const inputs = getFormInputs();
    fireEvent.change(inputs[0], { target: { value: "10" } });
    fireEvent.change(inputs[1], { target: { value: "1000" } });
    fireEvent.change(inputs[2], { target: { value: "2000" } });
    fireEvent.change(screen.getByLabelText(/Alasan Penggantian/i), {
      target: { value: "Reconciliation check" },
    });

    fireEvent.click(screen.getByRole("button", { name: /Replace Snapshot/i }));

    await waitFor(() => {
      expect(
        screen.getByText("Periksa data terbaru sebelum melanjutkan."),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: /Replace Snapshot/i }),
      ).toBeDisabled();
    });

    expect(inputs[0]).toHaveValue("10");
    expect(inputs[1]).toHaveValue("1000");
    expect(inputs[2]).toHaveValue("2000");
  });
});
