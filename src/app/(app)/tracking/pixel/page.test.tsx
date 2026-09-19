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

// Mock PixelClient to just render its props
vi.mock("./client", () => ({
  PixelClient: (props: {
    selectedLp?: string;
    selectedDate?: string;
    initialPreviewError?: string | null;
  }) => {
    return (
      <div data-testid="pixel-client">
        <div data-testid="selectedLp">{props.selectedLp || ""}</div>
        <div data-testid="selectedDate">{props.selectedDate || ""}</div>
        <div data-testid="initialPreviewError">
          {props.initialPreviewError || ""}
        </div>
      </div>
    );
  },
}));

describe("TrackingPixelPage", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(requirePermission).mockResolvedValue({
      user: { id: "u-1", role: "ADMIN" },
    } as unknown as Awaited<ReturnType<typeof requirePermission>>);
    vi.mocked(db.query.landingPages.findMany).mockResolvedValue([
      {
        id: "lp-1",
        name: "LP 1",
        status: "ACTIVE",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);
  });

  afterEach(() => {
    cleanup();
  });

  it("P1: dedicated route enforces operate:snapshots", async () => {
    vi.mocked(requirePermission).mockRejectedValue(new Error("UNAUTHORIZED"));
    await expect(TrackingPixelPage({ searchParams: {} })).rejects.toThrow(
      "UNAUTHORIZED",
    );
    expect(requirePermission).toHaveBeenCalledWith("operate:snapshots");
  });

  it("P2: ADMIN can access", async () => {
    vi.mocked(requirePermission).mockResolvedValue({
      user: { id: "u-admin", role: "ADMIN" },
    } as unknown as Awaited<ReturnType<typeof requirePermission>>);
    render(await TrackingPixelPage({ searchParams: {} }));
    expect(screen.getByTestId("pixel-client")).toBeInTheDocument();
  });

  it("P3: OPERATOR can access", async () => {
    vi.mocked(requirePermission).mockResolvedValue({
      user: { id: "u-operator", role: "OPERATOR" },
    } as unknown as Awaited<ReturnType<typeof requirePermission>>);
    render(await TrackingPixelPage({ searchParams: {} }));
    expect(screen.getByTestId("pixel-client")).toBeInTheDocument();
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
});
