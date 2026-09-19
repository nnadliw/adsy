import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
  afterEach,
  type Mock,
} from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import HimpunanAllReportPage from "./page";
import { requirePermission } from "@/modules/auth/session";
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

const mockGetHimpunanAllReport = vi.fn();
vi.mock("@/modules/reports/application/daily-report-queries", () => ({
  DailyReportQueriesService: class {
    getHimpunanAllReport = mockGetHimpunanAllReport;
  },
}));

vi.mock("./client", () => ({
  HimpunanReportClient: (props: {
    landingPages: Array<{ id: string; name: string; status: string }>;
    reportData: {
      rows: unknown[];
      total: number;
      totalPages: number;
      page: number;
    };
    error?: string | null;
    filters: { lp?: string; dateFrom?: string; dateTo?: string; page?: number };
  }) => (
    <div data-testid="himpunan-report-client">
      <div data-testid="lp-count">{props.landingPages.length}</div>
      <div data-testid="rows-count">{props.reportData.rows.length}</div>
      <div data-testid="error-message">{props.error || ""}</div>
      <div data-testid="filter-lp">{props.filters.lp || ""}</div>
      <div data-testid="filter-dateFrom">{props.filters.dateFrom || ""}</div>
      <div data-testid="filter-dateTo">{props.filters.dateTo || ""}</div>
      <div data-testid="filter-page">{props.filters.page || 1}</div>
    </div>
  ),
}));

describe("HimpunanAllReportPage (Server Component)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (requirePermission as unknown as Mock).mockResolvedValue({
      user: { id: "u-1", role: "ADMIN" },
    });
    vi.mocked(db.query.landingPages.findMany).mockResolvedValue([
      { id: "lp-1", name: "Landing 1", status: "ACTIVE" },
      { id: "lp-2", name: "Landing 2", status: "INACTIVE" },
    ] as never);
    mockGetHimpunanAllReport.mockResolvedValue({
      rows: [{ landingPageId: "lp-1", businessDate: "2026-09-01" }],
      page: 1,
      pageSize: 20,
      total: 1,
      totalPages: 1,
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("U1, U2: Enforces operate:snapshots server permission", async () => {
    (requirePermission as unknown as Mock).mockRejectedValueOnce(
      new Error("UNAUTHORIZED"),
    );

    await expect(
      HimpunanAllReportPage({ searchParams: Promise.resolve({}) }),
    ).rejects.toThrow("UNAUTHORIZED");

    expect(requirePermission).toHaveBeenCalledWith("operate:snapshots");
  });

  it("U3: ADMIN permitted through accepted permission system", async () => {
    (requirePermission as unknown as Mock).mockResolvedValueOnce({
      user: { id: "admin-1", role: "ADMIN" },
    });

    const jsx = await HimpunanAllReportPage({
      searchParams: Promise.resolve({}),
    });
    render(jsx);

    expect(requirePermission).toHaveBeenCalledWith("operate:snapshots");
    expect(screen.getByTestId("himpunan-report-client")).toBeDefined();
  });

  it("U4: OPERATOR permitted through accepted permission system", async () => {
    (requirePermission as unknown as Mock).mockResolvedValueOnce({
      user: { id: "op-1", role: "OPERATOR" },
    });

    const jsx = await HimpunanAllReportPage({
      searchParams: Promise.resolve({}),
    });
    render(jsx);

    expect(requirePermission).toHaveBeenCalledWith("operate:snapshots");
    expect(screen.getByTestId("himpunan-report-client")).toBeDefined();
  });

  it("U5: Normalizes URL filters and passes them to DailyReportQueriesService", async () => {
    const validLpId = "11111111-1111-4111-8111-111111111111";
    const jsx = await HimpunanAllReportPage({
      searchParams: Promise.resolve({
        lp: validLpId,
        dateFrom: "2026-09-01",
        dateTo: "2026-09-05",
        page: "2",
      }),
    });
    render(jsx);

    expect(mockGetHimpunanAllReport).toHaveBeenCalledWith({
      landingPageId: validLpId,
      dateFrom: "2026-09-01",
      dateTo: "2026-09-05",
      page: 2,
      pageSize: 20,
    });
  });

  it("U21: Master data query includes both active and inactive landing pages for client dropdown", async () => {
    const jsx = await HimpunanAllReportPage({
      searchParams: Promise.resolve({}),
    });
    render(jsx);

    expect(db.query.landingPages.findMany).toHaveBeenCalled();
    expect(screen.getByTestId("lp-count").textContent).toBe("2");
  });

  it("U21 fallback: Master data query failure safely defaults to empty list without crashing", async () => {
    vi.mocked(db.query.landingPages.findMany).mockRejectedValueOnce(
      new Error("DB error on landing pages"),
    );

    const jsx = await HimpunanAllReportPage({
      searchParams: Promise.resolve({}),
    });
    render(jsx);

    expect(screen.getByTestId("lp-count").textContent).toBe("0");
    expect(screen.getByTestId("himpunan-report-client")).toBeDefined();
  });

  it("U22: dateFrom > dateTo displays controlled error message without calling service", async () => {
    const jsx = await HimpunanAllReportPage({
      searchParams: Promise.resolve({
        dateFrom: "2026-09-10",
        dateTo: "2026-09-01",
      }),
    });
    render(jsx);

    expect(mockGetHimpunanAllReport).not.toHaveBeenCalled();
    expect(screen.getByTestId("error-message").textContent).toBe(
      "Tanggal Dari tidak boleh lebih besar dari Tanggal Sampai.",
    );
  });

  it("U22: Invalid calendar dates (e.g. 2026-02-29, 2026-13-01, 2026-09-31) display controlled error", async () => {
    const jsx1 = await HimpunanAllReportPage({
      searchParams: Promise.resolve({ dateFrom: "2026-02-29" }),
    });
    const { unmount: unmount1 } = render(jsx1);
    expect(mockGetHimpunanAllReport).not.toHaveBeenCalled();
    expect(screen.getByTestId("error-message").textContent).toBe(
      "Format tanggal dari tidak valid.",
    );
    unmount1();

    const jsx2 = await HimpunanAllReportPage({
      searchParams: Promise.resolve({ dateTo: "2026-13-01" }),
    });
    const { unmount: unmount2 } = render(jsx2);
    expect(screen.getByTestId("error-message").textContent).toBe(
      "Format tanggal sampai tidak valid.",
    );
    unmount2();

    const jsx3 = await HimpunanAllReportPage({
      searchParams: Promise.resolve({ dateFrom: "2026-09-31" }),
    });
    render(jsx3);
    expect(screen.getByTestId("error-message").textContent).toBe(
      "Format tanggal dari tidak valid.",
    );
  });

  it("U23: Malformed LP UUID triggers controlled validation state without DB error", async () => {
    const jsx = await HimpunanAllReportPage({
      searchParams: Promise.resolve({
        lp: "not-a-valid-uuid",
      }),
    });
    render(jsx);

    expect(mockGetHimpunanAllReport).not.toHaveBeenCalled();
    expect(screen.getByTestId("error-message").textContent).toBe(
      "Landing Page tidak valid.",
    );
  });

  it("U24: Valid unknown LP UUID safely calls service and produces empty result", async () => {
    const unknownLpId = "00000000-0000-4000-8000-000000000000";
    mockGetHimpunanAllReport.mockResolvedValueOnce({
      rows: [],
      page: 1,
      pageSize: 20,
      total: 0,
      totalPages: 0,
    });

    const jsx = await HimpunanAllReportPage({
      searchParams: Promise.resolve({
        lp: unknownLpId,
      }),
    });
    render(jsx);

    expect(mockGetHimpunanAllReport).toHaveBeenCalledWith(
      expect.objectContaining({ landingPageId: unknownLpId }),
    );
    expect(screen.getByTestId("rows-count").textContent).toBe("0");
    expect(screen.getByTestId("error-message").textContent).toBe("");
  });

  it("U27: Service query error caught and rendered safely", async () => {
    mockGetHimpunanAllReport.mockRejectedValueOnce(
      new Error("Database connection dropped SELECT * FROM table"),
    );

    const jsx = await HimpunanAllReportPage({
      searchParams: Promise.resolve({}),
    });
    render(jsx);

    expect(screen.getByTestId("error-message").textContent).toBe(
      "Gagal memuat data laporan Himpunan All. Silakan coba beberapa saat lagi.",
    );
  });

  it("U34: Page parameter sanitized (invalid page numbers default to 1)", async () => {
    const jsx = await HimpunanAllReportPage({
      searchParams: Promise.resolve({
        page: "-5",
      }),
    });
    render(jsx);

    expect(mockGetHimpunanAllReport).toHaveBeenCalledWith(
      expect.objectContaining({ page: 1 }),
    );
  });
});
