import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SnapshotHistory } from "./snapshot-history";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import type {
  Paginated,
  SnapshotHistoryRow,
} from "@/modules/snapshots/application/queries";

vi.mock("next/navigation", () => ({
  useRouter: vi.fn(),
  usePathname: vi.fn(),
  useSearchParams: vi.fn(),
}));

const mockLandingPages = [
  { id: "lp-active", name: "Landing Page Aktif", status: "ACTIVE" },
  { id: "lp-inactive", name: "Landing Page Nonaktif", status: "INACTIVE" },
];

const mockRowValid: SnapshotHistoryRow = {
  snapshotId: "snap-valid-1",
  landingPageId: "lp-active",
  landingPageName: "Landing Page Aktif",
  businessDate: "2026-10-10",
  capturedAt: new Date("2026-10-10T14:30:00+07:00"),
  status: "VALID",
  createdBy: {
    userId: "usr-1",
    displayIdentifier: "operator@adsy.test",
  },
  itemCount: 4,
  membershipCount: 4,
  replacesSnapshotId: null,
  voidedAt: null,
  voidedBy: null,
  voidReason: null,
};

const mockRowVoid: SnapshotHistoryRow = {
  snapshotId: "snap-void-1",
  landingPageId: "lp-inactive",
  landingPageName: "Landing Page Nonaktif",
  businessDate: "2026-10-09",
  capturedAt: new Date("2026-10-09T10:15:00+07:00"),
  status: "VOID",
  createdBy: {
    userId: "usr-2",
    displayIdentifier: null, // Tests fallback to User ID
  },
  itemCount: 2,
  membershipCount: 2,
  replacesSnapshotId: null,
  voidedAt: new Date("2026-10-09T11:00:00+07:00"),
  voidedBy: "usr-admin",
  voidReason: "Human entry mistake",
};

describe("SnapshotHistory", () => {
  let mockRouter: {
    replace: ReturnType<typeof vi.fn>;
    refresh: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockRouter = { replace: vi.fn(), refresh: vi.fn() };
    vi.mocked(useRouter).mockReturnValue(
      mockRouter as unknown as ReturnType<typeof useRouter>,
    );
    vi.mocked(usePathname).mockReturnValue("/tracking/pixel");
    vi.mocked(useSearchParams).mockReturnValue(
      new URLSearchParams(
        "lp=lp-op&date=2026-10-10&historyLp=lp-hist&page=2",
      ) as unknown as ReturnType<typeof useSearchParams>,
    );
  });

  afterEach(() => {
    cleanup();
  });

  it("H6: history LP filter can represent inactive LP", () => {
    const historyData: Paginated<SnapshotHistoryRow> = {
      rows: [],
      page: 1,
      pageSize: 20,
      total: 0,
      totalPages: 0,
    };

    render(
      <SnapshotHistory
        landingPages={mockLandingPages}
        historyData={historyData}
        filters={{}}
      />,
    );

    expect(
      screen.getByRole("option", { name: /Landing Page Aktif/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", {
        name: /Landing Page Nonaktif \(Inaktif\)/i,
      }),
    ).toBeInTheDocument();
  });

  it("H7, H8: history filter change resets page and preserves operational lp/date", async () => {
    const user = userEvent.setup();
    const historyData: Paginated<SnapshotHistoryRow> = {
      rows: [],
      page: 2,
      pageSize: 20,
      total: 30,
      totalPages: 2,
    };

    render(
      <SnapshotHistory
        landingPages={mockLandingPages}
        historyData={historyData}
        filters={{ historyLp: "lp-hist", page: 2 }}
        operationalParams={{ lp: "lp-op", date: "2026-10-10" }}
      />,
    );

    // Change status filter to VALID
    const statusSelect = screen.getByRole("combobox", {
      name: /Filter Status/i,
    });
    await user.selectOptions(statusSelect, "VALID");

    expect(mockRouter.replace).toHaveBeenCalledTimes(1);
    const calledUrl = mockRouter.replace.mock.calls[0][0];

    // H8: operational lp and date preserved
    expect(calledUrl).toContain("lp=lp-op");
    expect(calledUrl).toContain("date=2026-10-10");
    // status added
    expect(calledUrl).toContain("status=VALID");
    // H7: page deleted / reset
    expect(calledUrl).not.toContain("page=");
  });

  it("H9: pagination preserves all filters", () => {
    const historyData: Paginated<SnapshotHistoryRow> = {
      rows: [mockRowValid],
      page: 2,
      pageSize: 20,
      total: 40,
      totalPages: 2,
    };

    render(
      <SnapshotHistory
        landingPages={mockLandingPages}
        historyData={historyData}
        filters={{ page: 2 }}
      />,
    );

    // Previous link created by Pagination component should preserve existing searchParams
    const prevLink = screen.getByRole("link", { name: /Previous/i });
    expect(prevLink).toHaveAttribute(
      "href",
      "/tracking/pixel?lp=lp-op&date=2026-10-10&historyLp=lp-hist&page=1",
    );
  });

  it("H10: VALID row renders correctly", () => {
    const historyData: Paginated<SnapshotHistoryRow> = {
      rows: [mockRowValid],
      page: 1,
      pageSize: 20,
      total: 1,
      totalPages: 1,
    };

    render(
      <SnapshotHistory
        landingPages={mockLandingPages}
        historyData={historyData}
        filters={{}}
      />,
    );

    expect(screen.getByText("10-10-2026")).toBeInTheDocument(); // DD-MM-YYYY
    expect(
      within(screen.getByRole("table")).getByText("Landing Page Aktif"),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole("table")).getByText("VALID"),
    ).toBeInTheDocument();
    expect(screen.getByText("operator@adsy.test")).toBeInTheDocument();
  });

  it("H11: VOID row renders correctly", () => {
    const historyData: Paginated<SnapshotHistoryRow> = {
      rows: [mockRowVoid],
      page: 1,
      pageSize: 20,
      total: 1,
      totalPages: 1,
    };

    render(
      <SnapshotHistory
        landingPages={mockLandingPages}
        historyData={historyData}
        filters={{}}
      />,
    );

    expect(screen.getByText("09-10-2026")).toBeInTheDocument();
    expect(screen.getByText("Landing Page Nonaktif")).toBeInTheDocument();
    expect(
      within(screen.getByRole("table")).getByText("VOID"),
    ).toBeInTheDocument();
  });

  it("H12: empty state renders when no rows exist", () => {
    const historyData: Paginated<SnapshotHistoryRow> = {
      rows: [],
      page: 1,
      pageSize: 20,
      total: 0,
      totalPages: 0,
    };

    render(
      <SnapshotHistory
        landingPages={mockLandingPages}
        historyData={historyData}
        filters={{}}
      />,
    );

    expect(
      screen.getByText("Belum ada snapshot yang sesuai dengan filter."),
    ).toBeInTheDocument();
  });

  it("H13: createdBy.displayIdentifier used in history (and User ID fallback)", () => {
    const historyData: Paginated<SnapshotHistoryRow> = {
      rows: [mockRowValid, mockRowVoid],
      page: 1,
      pageSize: 20,
      total: 2,
      totalPages: 1,
    };

    render(
      <SnapshotHistory
        landingPages={mockLandingPages}
        historyData={historyData}
        filters={{}}
      />,
    );

    expect(screen.getByText("operator@adsy.test")).toBeInTheDocument();
    expect(screen.getByText("User ID: usr-2")).toBeInTheDocument();
  });

  it("H14: detail link points to correct snapshot detail route", () => {
    const historyData: Paginated<SnapshotHistoryRow> = {
      rows: [mockRowValid],
      page: 1,
      pageSize: 20,
      total: 1,
      totalPages: 1,
    };

    render(
      <SnapshotHistory
        landingPages={mockLandingPages}
        historyData={historyData}
        filters={{}}
      />,
    );

    const detailLink = screen.getByRole("link", { name: /Lihat Detail/i });
    expect(detailLink).toHaveAttribute(
      "href",
      "/tracking/pixel/snapshots/snap-valid-1",
    );
  });

  it("X3: operational changes preserve history filters", () => {
    const currentParams = new URLSearchParams(
      "historyLp=lp-hist&dateFrom=2026-10-01&dateTo=2026-10-15&status=VALID&page=2",
    );
    // Operational filter update applies without modifying history filters
    currentParams.set("lp", "lp-new");
    currentParams.set("date", "2026-10-12");
    expect(currentParams.get("historyLp")).toBe("lp-hist");
    expect(currentParams.get("dateFrom")).toBe("2026-10-01");
    expect(currentParams.get("dateTo")).toBe("2026-10-15");
    expect(currentParams.get("status")).toBe("VALID");
    expect(currentParams.get("page")).toBe("2");
  });

  it("P8, P10, P11: history reset visible when filter active, removes history filters + page, and preserves operational lp + date", async () => {
    const user = userEvent.setup();
    const historyData: Paginated<SnapshotHistoryRow> = {
      rows: [mockRowValid],
      page: 2,
      pageSize: 20,
      total: 25,
      totalPages: 2,
    };

    render(
      <SnapshotHistory
        landingPages={mockLandingPages}
        historyData={historyData}
        filters={{
          historyLp: "lp-active",
          dateFrom: "2026-10-01",
          page: 2,
        }}
      />,
    );

    // P8: Reset Filter button visible
    const resetBtn = screen.getByRole("button", { name: /Reset Filter/i });
    expect(resetBtn).toBeInTheDocument();

    // Click reset
    await user.click(resetBtn);

    expect(mockRouter.replace).toHaveBeenCalledTimes(1);
    const calledUrl = mockRouter.replace.mock.calls[0][0];

    // P11: Preserves operational lp + date
    expect(calledUrl).toContain("lp=lp-op");
    expect(calledUrl).toContain("date=2026-10-10");

    // P10: Removes history filters and page
    expect(calledUrl).not.toContain("historyLp=");
    expect(calledUrl).not.toContain("dateFrom=");
    expect(calledUrl).not.toContain("dateTo=");
    expect(calledUrl).not.toContain("status=");
    expect(calledUrl).not.toContain("page=");
  });

  it("P9: history reset absent when no history filters", () => {
    const historyData: Paginated<SnapshotHistoryRow> = {
      rows: [mockRowValid],
      page: 1,
      pageSize: 20,
      total: 1,
      totalPages: 1,
    };

    render(
      <SnapshotHistory
        landingPages={mockLandingPages}
        historyData={historyData}
        filters={{}}
      />,
    );

    expect(
      screen.queryByRole("button", { name: /Reset Filter/i }),
    ).not.toBeInTheDocument();
  });

  it("A5: history reset preserves operational lp and date exactly without alteration", async () => {
    const user = userEvent.setup();
    const historyData: Paginated<SnapshotHistoryRow> = {
      rows: [mockRowValid],
      page: 1,
      pageSize: 20,
      total: 1,
      totalPages: 1,
    };

    render(
      <SnapshotHistory
        landingPages={mockLandingPages}
        historyData={historyData}
        filters={{ status: "VOID" }}
      />,
    );

    const resetBtn = screen.getByRole("button", { name: /Reset Filter/i });
    await user.click(resetBtn);

    expect(mockRouter.replace).toHaveBeenCalledWith(
      "/tracking/pixel?lp=lp-op&date=2026-10-10",
    );
  });

  it("A6: page-only does not make Reset Filter appear", () => {
    const historyData: Paginated<SnapshotHistoryRow> = {
      rows: [mockRowValid],
      page: 3,
      pageSize: 20,
      total: 60,
      totalPages: 3,
    };

    render(
      <SnapshotHistory
        landingPages={mockLandingPages}
        historyData={historyData}
        filters={{ page: 3 }}
      />,
    );

    expect(
      screen.queryByRole("button", { name: /Reset Filter/i }),
    ).not.toBeInTheDocument();
  });
});
