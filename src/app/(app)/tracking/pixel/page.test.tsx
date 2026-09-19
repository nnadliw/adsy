import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import TrackingPixelPage from "./page";
import { requirePermission } from "@/modules/auth/session";
import { getPixelSnapshotPreview } from "@/modules/snapshots/application/preview-service";
import { db } from "@/db/client";

vi.mock("@/modules/auth/session", () => ({
  requirePermission: vi.fn(),
}));

vi.mock("@/db/client", () => ({
  db: {
    query: {
      landingPages: {
        findMany: vi.fn(),
      },
    },
  },
}));

vi.mock("@/modules/snapshots/application/preview-service", () => ({
  getPixelSnapshotPreview: vi.fn(),
}));

const mockGetSnapshotHistory = vi.fn();
vi.mock("@/modules/snapshots/application/queries", () => ({
  SnapshotQueriesService: class {
    getSnapshotHistory = mockGetSnapshotHistory;
  },
}));

// Mock PixelClient to just render its props
vi.mock("./client", () => ({
  PixelClient: (props: {
    activeLPs?: Array<{ id: string; name: string }>;
    selectedLp?: string;
    selectedDate?: string;
    initialPreviewError?: string | null;
  }) => {
    return (
      <div data-testid="pixel-client">
        <div data-testid="active-lps">
          {props.activeLPs?.map((lp) => lp.id).join(",") || ""}
        </div>
        <div data-testid="selectedLp">{props.selectedLp || ""}</div>
        <div data-testid="selectedDate">{props.selectedDate || ""}</div>
        <div data-testid="initialPreviewError">
          {props.initialPreviewError || ""}
        </div>
      </div>
    );
  },
}));

// Mock SnapshotHistory to just render its props
vi.mock("./snapshot-history", () => ({
  SnapshotHistory: (props: {
    landingPages?: Array<{ id: string; name: string }>;
    historyData: { rows: unknown[]; total: number };
    historyError?: string | null;
    filters: Record<string, unknown>;
  }) => (
    <div data-testid="snapshot-history">
      <div data-testid="history-lps">
        {props.landingPages?.map((lp) => lp.id).join(",") || ""}
      </div>
      <div data-testid="history-error">{props.historyError || ""}</div>
      <div data-testid="history-total">{props.historyData.total}</div>
    </div>
  ),
}));

describe("TrackingPixelPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requirePermission).mockResolvedValue({
      user: { id: "u-1", role: "ADMIN" },
    } as unknown as Awaited<ReturnType<typeof requirePermission>>);
    vi.mocked(db.query.landingPages.findMany).mockImplementation(
      (async (args?: { where?: unknown }) => {
        if (args?.where) {
          return [
            {
              id: "lp-1",
              name: "LP 1",
              status: "ACTIVE",
              createdAt: new Date(),
              updatedAt: new Date(),
            },
          ];
        }
        return [
          {
            id: "lp-1",
            name: "LP 1",
            status: "ACTIVE",
            createdAt: new Date(),
            updatedAt: new Date(),
          },
          {
            id: "lp-inactive",
            name: "LP Inactive",
            status: "INACTIVE",
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        ];
      }) as unknown as typeof db.query.landingPages.findMany,
    );
    mockGetSnapshotHistory.mockResolvedValue({
      rows: [],
      page: 1,
      pageSize: 20,
      total: 0,
      totalPages: 0,
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("P1, H1: dedicated route enforces operate:snapshots", async () => {
    vi.mocked(requirePermission).mockRejectedValue(new Error("UNAUTHORIZED"));
    await expect(TrackingPixelPage({ searchParams: {} })).rejects.toThrow(
      "UNAUTHORIZED",
    );
    expect(requirePermission).toHaveBeenCalledWith("operate:snapshots");
  });

  it("P2, H2: ADMIN can access", async () => {
    vi.mocked(requirePermission).mockResolvedValue({
      user: { id: "u-admin", role: "ADMIN" },
    } as unknown as Awaited<ReturnType<typeof requirePermission>>);
    render(await TrackingPixelPage({ searchParams: {} }));
    expect(screen.getByTestId("pixel-client")).toBeInTheDocument();
    expect(screen.getByTestId("snapshot-history")).toBeInTheDocument();
  });

  it("P3, H3: OPERATOR can access", async () => {
    vi.mocked(requirePermission).mockResolvedValue({
      user: { id: "u-operator", role: "OPERATOR" },
    } as unknown as Awaited<ReturnType<typeof requirePermission>>);
    render(await TrackingPixelPage({ searchParams: {} }));
    expect(screen.getByTestId("pixel-client")).toBeInTheDocument();
    expect(screen.getByTestId("snapshot-history")).toBeInTheDocument();
  });

  it("P4: active LP options only", async () => {
    render(await TrackingPixelPage({ searchParams: {} }));
    expect(db.query.landingPages.findMany).toHaveBeenCalledWith({
      where: expect.any(Object),
      orderBy: expect.any(Object),
    });
  });

  it("P5: no preview without complete LP/date selection", async () => {
    render(await TrackingPixelPage({ searchParams: { lp: "lp-1" } })); // missing date
    expect(getPixelSnapshotPreview).not.toHaveBeenCalled();
    expect(screen.getByTestId("initialPreviewError").textContent).toBe("");
  });

  it("fails safely when URL manually specifies inactive or nonexistent LP", async () => {
    render(
      await TrackingPixelPage({
        searchParams: { lp: "inactive-lp", date: "2026-10-10" },
      }),
    );
    expect(getPixelSnapshotPreview).not.toHaveBeenCalled();
    expect(screen.getByTestId("initialPreviewError").textContent).toBe(
      "Landing Page tidak aktif atau tidak ditemukan.",
    );
  });

  it("fetches preview when lp and date are provided and LP is active", async () => {
    vi.mocked(getPixelSnapshotPreview).mockResolvedValue({
      landingPage: { id: "lp-1", name: "LP 1" },
      businessDate: "2026-10-10",
      websiteDataStatus: "AVAILABLE",
      campaignMembershipFingerprint: "fingerprint-1",
      rows: [],
      diagnostics: {
        totalWebsiteLeads: 0,
        unattributedWebsiteLeads: 0,
        inactiveCampaignWebsiteLeads: 0,
      },
    });
    render(
      await TrackingPixelPage({
        searchParams: { lp: "lp-1", date: "2026-10-10" },
      }),
    );
    expect(getPixelSnapshotPreview).toHaveBeenCalledWith({
      landingPageId: "lp-1",
      businessDate: "2026-10-10",
    });
  });

  it("H4: history query defaults page=1/pageSize=20", async () => {
    render(await TrackingPixelPage({ searchParams: {} }));
    expect(mockGetSnapshotHistory).toHaveBeenCalledWith({
      landingPageId: undefined,
      dateFrom: undefined,
      dateTo: undefined,
      status: undefined,
      page: 1,
      pageSize: 20,
    });
  });

  it("H5: history filters map correctly to query service", async () => {
    render(
      await TrackingPixelPage({
        searchParams: {
          historyLp: "lp-historical",
          dateFrom: "2026-10-01",
          dateTo: "2026-10-15",
          status: "VALID",
          page: "3",
        },
      }),
    );
    expect(mockGetSnapshotHistory).toHaveBeenCalledWith({
      landingPageId: "lp-historical",
      dateFrom: "2026-10-01",
      dateTo: "2026-10-15",
      status: "VALID",
      page: 3,
      pageSize: 20,
    });
  });

  it("X1: operational selector remains ACTIVE-only", async () => {
    render(await TrackingPixelPage({ searchParams: {} }));
    const activeLps = screen.getByTestId("active-lps").textContent;
    expect(activeLps).toContain("lp-1");
    expect(activeLps).not.toContain("lp-inactive");
  });

  it("X2: history selector includes inactive LP", async () => {
    render(await TrackingPixelPage({ searchParams: {} }));
    const historyLps = screen.getByTestId("history-lps").textContent;
    expect(historyLps).toContain("lp-1");
    expect(historyLps).toContain("lp-inactive");
  });

  it("X4: malformed history page handled safely (defaults to page 1)", async () => {
    render(await TrackingPixelPage({ searchParams: { page: "-5" } }));
    expect(mockGetSnapshotHistory).toHaveBeenCalledWith(
      expect.objectContaining({ page: 1 }),
    );

    render(await TrackingPixelPage({ searchParams: { page: "abc" } }));
    expect(mockGetSnapshotHistory).toHaveBeenCalledWith(
      expect.objectContaining({ page: 1 }),
    );

    render(await TrackingPixelPage({ searchParams: { page: "2.5" } }));
    expect(mockGetSnapshotHistory).toHaveBeenCalledWith(
      expect.objectContaining({ page: 1 }),
    );
  });

  it("X5: invalid history status handled safely (passes undefined to query)", async () => {
    render(await TrackingPixelPage({ searchParams: { status: "MALICIOUS" } }));
    expect(mockGetSnapshotHistory).toHaveBeenCalledWith(
      expect.objectContaining({ status: undefined }),
    );
  });

  it("X6: invalid date range handled safely without throwing raw error", async () => {
    mockGetSnapshotHistory.mockRejectedValueOnce(
      new Error("dateFrom cannot be greater than dateTo"),
    );
    render(
      await TrackingPixelPage({
        searchParams: { dateFrom: "2026-10-10", dateTo: "2026-10-01" },
      }),
    );
    expect(screen.getByTestId("history-error")).toHaveTextContent(
      "Tanggal Dari tidak boleh lebih besar dari Tanggal Sampai.",
    );
  });
});
