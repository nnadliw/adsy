import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import SnapshotDetailPage from "./page";
import { requirePermission } from "@/modules/auth/session";
import { notFound } from "next/navigation";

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

vi.mock("./snapshot-detail", () => ({
  SnapshotDetailView: (props: { detail: { snapshotId: string } }) => (
    <div data-testid="snapshot-detail-view">
      <div data-testid="snapshot-id">{props.detail.snapshotId}</div>
    </div>
  ),
}));

const mockDetail = {
  snapshotId: "snap-123",
  landingPageId: "lp-1",
  landingPageName: "LP 1",
  businessDate: "2026-10-10",
  capturedAt: new Date("2026-10-10T12:00:00+07:00"),
  status: "VALID" as const,
  createdBy: "usr-admin",
  replacesSnapshotId: null,
  replacementSnapshotId: null,
  voidedAt: null,
  voidedBy: null,
  voidReason: null,
  membershipCount: 1,
  items: [],
};

describe("SnapshotDetailPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requirePermission).mockResolvedValue({
      user: { id: "u-1", role: "ADMIN" },
    } as unknown as Awaited<ReturnType<typeof requirePermission>>);
    mockGetSnapshotDetail.mockResolvedValue(mockDetail);
  });

  afterEach(() => {
    cleanup();
  });

  it("D1: detail requires operate:snapshots", async () => {
    vi.mocked(requirePermission).mockRejectedValue(new Error("UNAUTHORIZED"));
    await expect(
      SnapshotDetailPage({ params: { snapshotId: "snap-123" } }),
    ).rejects.toThrow("UNAUTHORIZED");
    expect(requirePermission).toHaveBeenCalledWith("operate:snapshots");
  });

  it("D2: ADMIN can view detail", async () => {
    vi.mocked(requirePermission).mockResolvedValue({
      user: { id: "u-admin", role: "ADMIN" },
    } as unknown as Awaited<ReturnType<typeof requirePermission>>);
    render(await SnapshotDetailPage({ params: { snapshotId: "snap-123" } }));
    expect(screen.getByTestId("snapshot-detail-view")).toBeInTheDocument();
  });

  it("D3: OPERATOR can view detail", async () => {
    vi.mocked(requirePermission).mockResolvedValue({
      user: { id: "u-operator", role: "OPERATOR" },
    } as unknown as Awaited<ReturnType<typeof requirePermission>>);
    render(await SnapshotDetailPage({ params: { snapshotId: "snap-123" } }));
    expect(screen.getByTestId("snapshot-detail-view")).toBeInTheDocument();
  });

  it("D4: detail uses getSnapshotDetail with correct id", async () => {
    render(await SnapshotDetailPage({ params: { snapshotId: "snap-123" } }));
    expect(mockGetSnapshotDetail).toHaveBeenCalledWith("snap-123");
  });

  it("D5: SNAPSHOT_NOT_FOUND handled safely via notFound()", async () => {
    mockGetSnapshotDetail.mockRejectedValue(new Error("SNAPSHOT_NOT_FOUND"));
    await SnapshotDetailPage({ params: { snapshotId: "nonexistent" } });
    expect(notFound).toHaveBeenCalledTimes(1);
  });

  it("D6: unrelated errors not disguised as not-found", async () => {
    mockGetSnapshotDetail.mockRejectedValue(
      new Error("Database connection timed out"),
    );
    await expect(
      SnapshotDetailPage({ params: { snapshotId: "snap-123" } }),
    ).rejects.toThrow("Database connection timed out");
    expect(notFound).not.toHaveBeenCalled();
  });

  it("X7: adversarial not-found substring does NOT become 404", async () => {
    mockGetSnapshotDetail.mockRejectedValue(
      new Error(
        "database wrapper failed while logging SNAPSHOT_NOT_FOUND diagnostic",
      ),
    );
    await expect(
      SnapshotDetailPage({ params: { snapshotId: "snap-123" } }),
    ).rejects.toThrow(
      "database wrapper failed while logging SNAPSHOT_NOT_FOUND diagnostic",
    );
    expect(notFound).not.toHaveBeenCalled();
  });
});
