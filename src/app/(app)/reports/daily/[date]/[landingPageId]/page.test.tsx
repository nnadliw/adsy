import { render, screen, cleanup } from "@testing-library/react";
import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
  afterEach,
  type Mock,
} from "vitest";
import DailyDetailPage from "./page";
import { DailyReportQueriesService } from "@/modules/reports/application/daily-report-queries";
import { SnapshotQueriesService } from "@/modules/snapshots/application/queries";
import { requirePermission } from "@/modules/auth/session";

vi.mock("@/modules/auth/session", () => ({
  requirePermission: vi.fn(),
}));

vi.mock("@/modules/reports/application/daily-report-queries", () => ({
  DailyReportQueriesService: vi.fn().mockImplementation(function () {
    return {
      getHimpunanAllReport: vi.fn(),
    };
  }),
}));

vi.mock("@/modules/snapshots/application/queries", () => ({
  SnapshotQueriesService: vi.fn().mockImplementation(function () {
    return {
      getLatestValidSnapshot: vi.fn(),
      getSnapshotDetail: vi.fn(),
    };
  }),
}));

vi.mock("./client", () => ({
  DailyDetailClient: ({
    snapshotDetail,
    summaryRow,
  }: {
    snapshotDetail?: { snapshotId?: string } | null;
    summaryRow?: { landingPageName?: string } | null;
  }) => (
    <div data-testid="daily-detail-client">
      Client Mock - {summaryRow?.landingPageName} -{" "}
      {snapshotDetail?.snapshotId ?? "no-snapshot"}
    </div>
  ),
}));

describe("DailyDetailPage", () => {
  const validUuid = "e9f0e1a1-9a70-4f51-b844-482a47e704c3";
  let mockGetHimpunanAllReport: ReturnType<typeof vi.fn>;
  let mockGetLatestValidSnapshot: ReturnType<typeof vi.fn>;
  let mockGetSnapshotDetail: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();
    (requirePermission as unknown as Mock).mockResolvedValue(undefined);

    mockGetHimpunanAllReport = vi.fn().mockResolvedValue({
      rows: [
        {
          id: "mock-row",
          landingPageName: "LP Alpha",
          landingPageId: validUuid,
          businessDate: "2026-09-19",
        },
      ],
      page: 1,
      pageSize: 1,
      total: 1,
      totalPages: 1,
    });
    mockGetLatestValidSnapshot = vi.fn().mockResolvedValue(null);
    mockGetSnapshotDetail = vi.fn().mockResolvedValue(null);

    (DailyReportQueriesService as unknown as Mock).mockImplementation(
      function () {
        return {
          getHimpunanAllReport: mockGetHimpunanAllReport,
        };
      },
    );
    (SnapshotQueriesService as unknown as Mock).mockImplementation(function () {
      return {
        getLatestValidSnapshot: mockGetLatestValidSnapshot,
        getSnapshotDetail: mockGetSnapshotDetail,
      };
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("D2: Enforces operate:snapshots server permission", async () => {
    const params = { date: "2026-09-19", landingPageId: validUuid };
    (requirePermission as unknown as Mock).mockRejectedValueOnce(
      new Error("Unauthorized"),
    );

    await expect(DailyDetailPage({ params, searchParams: {} })).rejects.toThrow(
      "Unauthorized",
    );
    expect(requirePermission).toHaveBeenCalledWith("operate:snapshots");
  });

  it("D3: ADMIN role permitted through accepted permission system", async () => {
    (requirePermission as unknown as Mock).mockResolvedValueOnce({
      user: { id: "admin-1", role: "ADMIN" },
    });
    const params = { date: "2026-09-19", landingPageId: validUuid };
    const result = await DailyDetailPage({ params, searchParams: {} });
    render(result as React.ReactElement);

    expect(requirePermission).toHaveBeenCalledWith("operate:snapshots");
    expect(screen.getByTestId("daily-detail-client")).toBeInTheDocument();
  });

  it("D4: OPERATOR role permitted through accepted permission system", async () => {
    (requirePermission as unknown as Mock).mockResolvedValueOnce({
      user: { id: "op-1", role: "OPERATOR" },
    });
    const params = { date: "2026-09-19", landingPageId: validUuid };
    const result = await DailyDetailPage({ params, searchParams: {} });
    render(result as React.ReactElement);

    expect(requirePermission).toHaveBeenCalledWith("operate:snapshots");
    expect(screen.getByTestId("daily-detail-client")).toBeInTheDocument();
  });

  it("D1, D5: Validates date strictly and rejects invalid dates without calling queries", async () => {
    const invalidDates = [
      "invalid-date",
      "2026-02-29",
      "2026-09-31",
      "2026-13-01",
      "2026-00-10",
      "2026/09/19",
      "",
    ];

    for (const d of invalidDates) {
      cleanup();
      mockGetHimpunanAllReport.mockClear();
      mockGetLatestValidSnapshot.mockClear();

      const params = { date: d, landingPageId: validUuid };
      const result = await DailyDetailPage({ params, searchParams: {} });
      render(result as React.ReactElement);

      expect(screen.getByRole("alert")).toBeInTheDocument();
      expect(mockGetHimpunanAllReport).not.toHaveBeenCalled();
      expect(mockGetLatestValidSnapshot).not.toHaveBeenCalled();
    }
  });

  it("D5: Accepts valid Gregorian dates including leap year 2028-02-29", async () => {
    const validDates = ["2026-09-19", "2028-02-29"];

    for (const d of validDates) {
      cleanup();
      mockGetHimpunanAllReport.mockClear();

      const params = { date: d, landingPageId: validUuid };
      const result = await DailyDetailPage({ params, searchParams: {} });
      render(result as React.ReactElement);

      expect(mockGetHimpunanAllReport).toHaveBeenCalledWith(
        expect.objectContaining({
          dateFrom: d,
          dateTo: d,
          landingPageId: validUuid,
        }),
      );
    }
  });

  it("D1, D6: Validates LP UUID format and rejects malformed UUID before database invocation", async () => {
    const malformedIds = ["not-a-uuid", "12345", "e9f0e1a1-9a70", ""];

    for (const badId of malformedIds) {
      cleanup();
      mockGetHimpunanAllReport.mockClear();
      mockGetLatestValidSnapshot.mockClear();

      const params = { date: "2026-09-19", landingPageId: badId };
      const result = await DailyDetailPage({ params, searchParams: {} });
      render(result as React.ReactElement);

      expect(
        screen.getByText(/ID Landing Page tidak valid/i),
      ).toBeInTheDocument();
      expect(mockGetHimpunanAllReport).not.toHaveBeenCalled();
      expect(mockGetLatestValidSnapshot).not.toHaveBeenCalled();
    }
  });

  it("D6: Valid UUID but nonexistent LP/date renders safe not found state without SQL errors", async () => {
    mockGetHimpunanAllReport.mockResolvedValueOnce({
      rows: [],
      page: 1,
      pageSize: 1,
      total: 0,
      totalPages: 1,
    });

    const params = { date: "2026-09-19", landingPageId: validUuid };
    const result = await DailyDetailPage({ params, searchParams: {} });
    render(result as React.ReactElement);

    expect(screen.getByText("Data Tidak Ditemukan")).toBeInTheDocument();
    expect(
      screen.getByText(
        /Tidak ada data Himpunan All untuk Landing Page dan Tanggal yang dipilih/i,
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("H26: coverage-only zero summary without a VALID snapshot opens safely", async () => {
    mockGetHimpunanAllReport.mockResolvedValueOnce({
      rows: [
        {
          landingPageName: "LP Covered Zero",
          landingPageId: validUuid,
          businessDate: "2026-09-19",
          successRevenue: "0",
          waitingRevenue: "0",
          websiteRevenue: "0",
          successLeads: 0,
          waitingLeads: 0,
          websiteAcquisition: 0,
          metaLeads: null,
          spend: null,
          metaConversionValue: null,
        },
      ],
      page: 1,
      pageSize: 1,
      total: 1,
      totalPages: 1,
    });
    mockGetLatestValidSnapshot.mockResolvedValueOnce(null);

    const params = { date: "2026-09-19", landingPageId: validUuid };
    const result = await DailyDetailPage({ params, searchParams: {} });
    render(result as React.ReactElement);

    expect(screen.queryByText("Data Tidak Ditemukan")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByTestId("daily-detail-client")).toHaveTextContent(
      "LP Covered Zero - no-snapshot",
    );
    expect(mockGetLatestValidSnapshot).toHaveBeenCalledWith(
      validUuid,
      "2026-09-19",
    );
    expect(mockGetSnapshotDetail).not.toHaveBeenCalled();
  });

  it("D11, D12: Snapshot authority calls getLatestValidSnapshot, and if null does NOT call getSnapshotDetail", async () => {
    mockGetLatestValidSnapshot.mockResolvedValueOnce(null);

    const params = { date: "2026-09-19", landingPageId: validUuid };
    const result = await DailyDetailPage({ params, searchParams: {} });
    render(result as React.ReactElement);

    expect(mockGetLatestValidSnapshot).toHaveBeenCalledWith(
      validUuid,
      "2026-09-19",
    );
    expect(mockGetSnapshotDetail).not.toHaveBeenCalled();
    expect(screen.getByTestId("daily-detail-client")).toHaveTextContent(
      "no-snapshot",
    );
  });

  it("D13, D14, D15, D16: Snapshot detail is loaded when latest valid snapshot exists and inherits lifecycle authority", async () => {
    mockGetLatestValidSnapshot.mockResolvedValueOnce({
      snapshotId: "snap-authoritative-999",
      landingPageId: validUuid,
      businessDate: "2026-09-19",
      capturedAt: new Date("2026-09-19T08:00:00Z"),
    });

    mockGetSnapshotDetail.mockResolvedValueOnce({
      snapshotId: "snap-authoritative-999",
      landingPageId: validUuid,
      businessDate: "2026-09-19",
      capturedAt: new Date("2026-09-19T08:00:00Z"),
      status: "VALID",
      items: [],
      membershipCount: 0,
    });

    const params = { date: "2026-09-19", landingPageId: validUuid };
    const result = await DailyDetailPage({ params, searchParams: {} });
    render(result as React.ReactElement);

    expect(mockGetSnapshotDetail).toHaveBeenCalledWith(
      "snap-authoritative-999",
    );
    expect(screen.getByTestId("daily-detail-client")).toHaveTextContent(
      "snap-authoritative-999",
    );
  });

  it("D43: Safe error handling when summary service or snapshot service throws", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    mockGetHimpunanAllReport.mockRejectedValueOnce(
      new Error(
        "FATAL: pg_hba.conf rejected connection at 10.0.0.1 select * from daily_reports",
      ),
    );

    const params = { date: "2026-09-19", landingPageId: validUuid };
    const result = await DailyDetailPage({ params, searchParams: {} });
    render(result as React.ReactElement);

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(
      "Gagal memuat data detail. Silakan coba beberapa saat lagi.",
    );
    expect(screen.queryByText(/pg_hba.conf/i)).toBeNull();
    expect(screen.queryByText(/select \*/i)).toBeNull();
    consoleSpy.mockRestore();
  });
});
