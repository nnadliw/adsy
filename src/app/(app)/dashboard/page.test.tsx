import { describe, it, expect, vi, beforeEach, afterEach, type Mock } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import DashboardPage from "./page";
import { requirePermission } from "@/modules/auth/session";
import * as datetimeModule from "@/lib/datetime";

vi.mock("@/db/client", () => ({
  db: {},
}));

vi.mock("@/modules/auth/session", () => ({
  requirePermission: vi.fn(),
}));

const mockGetDashboardReport = vi.fn();
vi.mock("@/modules/reports/application/dashboard-queries", () => ({
  DashboardQueriesService: class {
    getDashboardReport = mockGetDashboardReport;
  },
}));

vi.mock("./client", () => ({
  DashboardClient: (props: { report: { selectedDate: string } }) => (
    <div data-testid="dashboard-client">
      <span data-testid="selected-date">{props.report.selectedDate}</span>
    </div>
  ),
}));

describe("DashboardPage (Server Component)", () => {
  const dummyReport = {
    selectedDate: "2026-09-25",
    landingPageRows: [],
    completeness: {
      websiteState: "COMPLETE" as const,
      metaState: "COMPLETE" as const,
      relevantLandingPageCount: 1,
      websiteKnownLandingPageCount: 1,
      metaKnownLandingPageCount: 1,
    },
    latestSnapshotContext: {
      authoritativeSnapshotCount: 1,
      latestCapturedAt: "2026-09-25T10:00:00Z",
    },
    overview: {
      metaLeads: 5,
      webLeads: 2,
      trackingGap: 3,
      adSpend: "1000",
      metaConversionValue: "3000",
      websiteRevenue: "1500",
    },
    roas: {
      metaRoas: "3",
      websiteRoas: "1.5",
      successRoas: "1",
    },
    campaignRows: [],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    (requirePermission as unknown as Mock).mockResolvedValue(undefined);
    mockGetDashboardReport.mockResolvedValue(dummyReport);
  });

  afterEach(() => {
    cleanup();
  });

  it("U1 — permission enforced: calls requirePermission('operate:snapshots')", async () => {
    (requirePermission as unknown as Mock).mockRejectedValueOnce(
      new Error("Forbidden"),
    );

    await expect(
      DashboardPage({ searchParams: Promise.resolve({}) }),
    ).rejects.toThrow("Forbidden");

    expect(requirePermission).toHaveBeenCalledWith("operate:snapshots");
  });

  it("U2 — default date uses Jakarta business date helper when no date provided", async () => {
    const toBusinessDateSpy = vi.spyOn(datetimeModule, "toBusinessDate");

    const jsx = await DashboardPage({
      searchParams: Promise.resolve({}),
    });
    render(jsx);

    expect(toBusinessDateSpy).toHaveBeenCalled();
    expect(mockGetDashboardReport).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("dashboard-client")).toBeInTheDocument();
  });

  it("U3 — valid date accepted and passed to read model", async () => {
    const jsx = await DashboardPage({
      searchParams: Promise.resolve({ date: "2026-09-25" }),
    });
    render(jsx);

    expect(mockGetDashboardReport).toHaveBeenCalledWith("2026-09-25");
    expect(screen.getByTestId("dashboard-client")).toBeInTheDocument();
  });

  it("U4 — malformed date rejected with controlled error message", async () => {
    const jsx = await DashboardPage({
      searchParams: Promise.resolve({ date: "2026-09" }),
    });
    render(jsx);

    expect(
      screen.getByText(
        "Format tanggal tidak valid. Harap gunakan format YYYY-MM-DD.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(mockGetDashboardReport).not.toHaveBeenCalled();
  });

  it("U5 — impossible Gregorian date rejected with controlled error message", async () => {
    const jsx = await DashboardPage({
      searchParams: Promise.resolve({ date: "2026-02-29" }),
    });
    render(jsx);

    expect(
      screen.getByText(
        "Format tanggal tidak valid. Harap gunakan format YYYY-MM-DD.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(mockGetDashboardReport).not.toHaveBeenCalled();
  });

  it("U6 — leap date accepted in leap year (e.g. 2024-02-29)", async () => {
    const jsx = await DashboardPage({
      searchParams: Promise.resolve({ date: "2024-02-29" }),
    });
    render(jsx);

    expect(mockGetDashboardReport).toHaveBeenCalledWith("2024-02-29");
    expect(screen.getByTestId("dashboard-client")).toBeInTheDocument();
  });

  it("U7 — invalid date does not call read model", async () => {
    const jsx = await DashboardPage({
      searchParams: Promise.resolve({ date: "invalid-date" }),
    });
    render(jsx);

    expect(mockGetDashboardReport).not.toHaveBeenCalled();
  });

  it("U8 — read model called exactly once for valid date", async () => {
    const jsx = await DashboardPage({
      searchParams: Promise.resolve({ date: "2026-09-25" }),
    });
    render(jsx);

    expect(mockGetDashboardReport).toHaveBeenCalledTimes(1);
  });

  it("U9 — backend failure renders controlled error without leaking stack traces", async () => {
    mockGetDashboardReport.mockRejectedValueOnce(
      new Error("Database connection pool timeout"),
    );

    const jsx = await DashboardPage({
      searchParams: Promise.resolve({ date: "2026-09-25" }),
    });
    render(jsx);

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(
      "Gagal memuat Dashboard. Silakan coba beberapa saat lagi.",
    );
    expect(screen.queryByText(/connection pool/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/timeout/i)).not.toBeInTheDocument();
  });
});
