import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import ReplaceSnapshotPage from "./page";
import { requirePermission } from "@/modules/auth/session";
import { notFound } from "next/navigation";
import type { SnapshotDetail } from "@/modules/snapshots/application/queries";
import type { PixelSnapshotPreview } from "@/modules/snapshots/application/preview-service";

vi.mock("@/modules/auth/session", () => ({
  requirePermission: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  notFound: vi.fn(),
}));

const mockGetSnapshotDetail = vi.fn();
vi.mock("@/modules/snapshots/application/queries", () => ({
  SnapshotQueriesService: class {
    getSnapshotDetail = mockGetSnapshotDetail;
  },
}));

const mockGetPixelSnapshotPreview = vi.fn();
vi.mock("@/modules/snapshots/application/preview-service", () => ({
  getPixelSnapshotPreview: (...args: unknown[]) =>
    mockGetPixelSnapshotPreview(...args),
}));

interface MockReplaceClientProps {
  targetDetail: SnapshotDetail;
  initialPreview: PixelSnapshotPreview;
}

vi.mock("./replace-pixel-client", () => ({
  ReplacePixelClient: (props: MockReplaceClientProps) => (
    <div data-testid="replace-pixel-client">
      Replace Client Mock for {props.targetDetail.snapshotId}
    </div>
  ),
}));

const mockDetail: SnapshotDetail = {
  snapshotId: "snap-123",
  landingPageId: "lp-1",
  landingPageName: "LP 1",
  businessDate: "2026-10-10",
  capturedAt: new Date("2026-10-10T10:00:00Z"),
  status: "VALID",
  createdBy: "usr-1",
  replacesSnapshotId: null,
  replacementSnapshotId: null,
  voidedAt: null,
  voidedBy: null,
  voidReason: null,
  membershipCount: 1,
  items: [],
};

const mockPreview: PixelSnapshotPreview = {
  landingPage: { id: "lp-1", name: "LP 1" },
  businessDate: "2026-10-10",
  campaignMembershipFingerprint: "fp-1",
  websiteDataStatus: "AVAILABLE",
  diagnostics: {
    totalWebsiteLeads: 5,
    unattributedWebsiteLeads: 0,
    inactiveCampaignWebsiteLeads: 0,
  },
  rows: [],
};

describe("ReplaceSnapshotPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requirePermission).mockResolvedValue({
      user: { id: "u-admin", role: "ADMIN" },
    } as unknown as Awaited<ReturnType<typeof requirePermission>>);
    mockGetSnapshotDetail.mockResolvedValue(mockDetail);
    mockGetPixelSnapshotPreview.mockResolvedValue(mockPreview);
  });

  afterEach(() => {
    cleanup();
  });

  it("V5, V6, A1: OPERATOR direct Replace page access rejected server-side before queries", async () => {
    vi.mocked(requirePermission).mockRejectedValue(new Error("FORBIDDEN"));
    await expect(
      ReplaceSnapshotPage({ params: { snapshotId: "snap-123" } }),
    ).rejects.toThrow("FORBIDDEN");
    expect(requirePermission).toHaveBeenCalledWith("manage:snapshots");
    expect(mockGetSnapshotDetail).not.toHaveBeenCalled();
    expect(mockGetPixelSnapshotPreview).not.toHaveBeenCalled();
  });

  it("V7: ADMIN Replace allowed and renders functional replacement page", async () => {
    const jsx = await ReplaceSnapshotPage({
      params: { snapshotId: "snap-123" },
    });
    render(jsx);
    expect(requirePermission).toHaveBeenCalledWith("manage:snapshots");
    expect(screen.getByTestId("replace-pixel-client")).toBeInTheDocument();
  });

  it("RP2, A7: Target VOID direct URL renders controlled unavailable state, no preview queried, NOT fake 404", async () => {
    mockGetSnapshotDetail.mockResolvedValue({ ...mockDetail, status: "VOID" });
    const jsx = await ReplaceSnapshotPage({
      params: { snapshotId: "snap-123" },
    });
    render(jsx);
    expect(
      screen.getByText("Tidak dapat mengganti snapshot"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Snapshot ini sudah VOID dan tidak dapat diganti."),
    ).toBeInTheDocument();
    expect(notFound).not.toHaveBeenCalled();
    expect(mockGetPixelSnapshotPreview).not.toHaveBeenCalled();
    expect(
      screen.queryByTestId("replace-pixel-client"),
    ).not.toBeInTheDocument();
  });

  it("RP2, RP3: VALID target loads fresh preview authority using target LP and businessDate", async () => {
    const jsx = await ReplaceSnapshotPage({
      params: { snapshotId: "snap-123" },
    });
    render(jsx);
    expect(screen.getByTestId("replace-pixel-client")).toBeInTheDocument();
    expect(mockGetPixelSnapshotPreview).toHaveBeenCalledWith({
      landingPageId: "lp-1",
      businessDate: "2026-10-10",
    });
  });

  it("SNAPSHOT_NOT_FOUND handled safely via notFound()", async () => {
    mockGetSnapshotDetail.mockRejectedValue(new Error("SNAPSHOT_NOT_FOUND"));
    await ReplaceSnapshotPage({ params: { snapshotId: "nonexistent" } });
    expect(notFound).toHaveBeenCalledTimes(1);
    expect(mockGetPixelSnapshotPreview).not.toHaveBeenCalled();
  });
});
