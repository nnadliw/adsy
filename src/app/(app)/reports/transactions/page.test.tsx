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
import TransactionAuditPage from "./page";
import { requirePermission } from "@/modules/auth/session";
import { db } from "@/db/client";

vi.mock("@/modules/auth/session", () => ({
  requirePermission: vi.fn(),
}));

vi.mock("@/db/client", () => ({
  db: {
    query: {
      landingPages: {
        findFirst: vi.fn(),
      },
    },
  },
}));

const mockGetTransactionAudit = vi.fn();
vi.mock("@/modules/reports/application/transaction-audit-queries", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/modules/reports/application/transaction-audit-queries")>();
  return {
    ...actual,
    TransactionAuditQueriesService: class {
      getTransactionAudit = mockGetTransactionAudit;
    },
  };
});

vi.mock("./client", () => ({
  TransactionAuditClient: (props: {
    reportData: {
      rows: unknown[];
      total: number;
      totalPages: number;
      page: number;
    };
    landingPageName?: string | null;
    landingPageId?: string;
    businessDate?: string;
    dateFrom?: string;
    dateTo?: string;
    metric?: string;
    status?: string;
    attributionState?: string;
    invoiceIdSearch?: string;
    error?: string | null;
    errorType?: string | null;
  }) => (
    <div data-testid="transaction-audit-client">
      <div data-testid="error-type">{props.errorType || "none"}</div>
      <div data-testid="error-message">{props.error || ""}</div>
      <div data-testid="lp-id">{props.landingPageId || ""}</div>
      <div data-testid="lp-name">{props.landingPageName || ""}</div>
      <div data-testid="metric">{props.metric || ""}</div>
      <div data-testid="status">{props.status || ""}</div>
      <div data-testid="attribution-state">{props.attributionState || ""}</div>
      <div data-testid="total-rows">{props.reportData.total}</div>
    </div>
  ),
}));

describe("TransactionAuditPage (Server Component)", () => {
  const validLpId = "e9f0e1a1-9a70-4f51-b844-482a47e704c3";
  const validCampaignId = "11111111-1111-4111-8111-111111111111";

  beforeEach(() => {
    vi.clearAllMocks();
    (requirePermission as unknown as Mock).mockResolvedValue({
      user: { id: "u-1", role: "ADMIN" },
    });
    vi.mocked(db.query.landingPages.findFirst).mockResolvedValue({
      id: validLpId,
      name: "Alpha Landing Page",
      status: "ACTIVE",
    } as never);
    mockGetTransactionAudit.mockResolvedValue({
      rows: [
        {
          id: "tx-1",
          invoiceId: "INV-001",
          transactionDate: new Date("2026-09-19T10:00:00Z"),
          businessDate: "2026-09-19",
          status: "SUCCESS",
          paymentStatus: "PAID",
          revenue: "5000000",
          landingPageId: validLpId,
          landingPageName: "Alpha Landing Page",
          attributionState: "ATTRIBUTED",
          metaCampaignId: validCampaignId,
          campaignName: "Test Campaign",
          adAccountId: "ad-1",
          adAccountName: "Ad Account 1",
          attributionMappingId: "map-1",
          rawUtmSource: "facebook",
          rawUtmMedium: "cpc",
          rawUtmCampaign: "campaign-1",
          rawUtmContent: null,
          rawUtmTerm: null,
          importBatchId: "batch-1",
          sourceRowNumber: 1,
          sourceExportTimestamp: new Date("2026-09-19T12:00:00Z"),
        },
      ],
      page: 1,
      pageSize: 20,
      total: 1,
      totalPages: 1,
      selectedScope: {
        landingPageId: validLpId,
        businessDate: "2026-09-19",
        metric: "websiteRevenue",
      },
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("U1, U2: Enforces operate:snapshots server-side permission check", async () => {
    (requirePermission as unknown as Mock).mockRejectedValueOnce(
      new Error("UNAUTHORIZED"),
    );

    await expect(
      TransactionAuditPage({ searchParams: Promise.resolve({}) }),
    ).rejects.toThrow("UNAUTHORIZED");

    expect(requirePermission).toHaveBeenCalledWith("operate:snapshots");
  });

  it("U3, U4: Allows ADMIN and OPERATOR through permission gate", async () => {
    for (const role of ["ADMIN", "OPERATOR"]) {
      cleanup();
      (requirePermission as unknown as Mock).mockResolvedValueOnce({
        user: { id: `user-${role}`, role },
      });

      const jsx = await TransactionAuditPage({
        searchParams: Promise.resolve({
          landingPageId: validLpId,
          businessDate: "2026-09-19",
          metric: "websiteRevenue",
        }),
      });
      render(jsx);

      expect(requirePermission).toHaveBeenCalledWith("operate:snapshots");
      expect(screen.getByTestId("transaction-audit-client")).toBeDefined();
    }
  });

  it("U5: Missing landingPageId produces controlled missing_landing_page state without calling service", async () => {
    const jsx = await TransactionAuditPage({
      searchParams: Promise.resolve({
        businessDate: "2026-09-19",
        metric: "websiteRevenue",
      }),
    });
    render(jsx);

    expect(mockGetTransactionAudit).not.toHaveBeenCalled();
    expect(screen.getByTestId("error-type").textContent).toBe("missing_landing_page");
  });

  it("U6: Malformed landingPageId (non-UUID) produces controlled invalid_request state", async () => {
    const jsx = await TransactionAuditPage({
      searchParams: Promise.resolve({
        landingPageId: "not-a-valid-uuid",
        businessDate: "2026-09-19",
        metric: "websiteRevenue",
      }),
    });
    render(jsx);

    expect(mockGetTransactionAudit).not.toHaveBeenCalled();
    expect(screen.getByTestId("error-type").textContent).toBe("invalid_request");
    expect(screen.getByTestId("error-message").textContent).toContain("UUID");
  });

  it("U7: Missing date parameters produces controlled invalid_request state", async () => {
    const jsx = await TransactionAuditPage({
      searchParams: Promise.resolve({
        landingPageId: validLpId,
        metric: "websiteRevenue",
      }),
    });
    render(jsx);

    expect(mockGetTransactionAudit).not.toHaveBeenCalled();
    expect(screen.getByTestId("error-type").textContent).toBe("invalid_request");
    expect(screen.getByTestId("error-message").textContent).toContain("Parameter tanggal");
  });

  it("U8: Mixing businessDate and dateFrom/dateTo produces controlled invalid_request state", async () => {
    const jsx = await TransactionAuditPage({
      searchParams: Promise.resolve({
        landingPageId: validLpId,
        businessDate: "2026-09-19",
        dateFrom: "2026-09-01",
        dateTo: "2026-09-19",
        metric: "websiteRevenue",
      }),
    });
    render(jsx);

    expect(mockGetTransactionAudit).not.toHaveBeenCalled();
    expect(screen.getByTestId("error-type").textContent).toBe("invalid_request");
    expect(screen.getByTestId("error-message").textContent).toContain("Tidak dapat menggabungkan");
  });

  it("U9: Malformed date string (e.g. 2026-13-45) produces controlled invalid_request state", async () => {
    const jsx = await TransactionAuditPage({
      searchParams: Promise.resolve({
        landingPageId: validLpId,
        businessDate: "2026-13-45",
        metric: "websiteRevenue",
      }),
    });
    render(jsx);

    expect(mockGetTransactionAudit).not.toHaveBeenCalled();
    expect(screen.getByTestId("error-type").textContent).toBe("invalid_request");
    expect(screen.getByTestId("error-message").textContent).toContain("tidak valid");
  });

  it("U10: Invalid calendar date (e.g. 2026-02-29 non-leap year) produces controlled invalid_request state", async () => {
    const jsx = await TransactionAuditPage({
      searchParams: Promise.resolve({
        landingPageId: validLpId,
        businessDate: "2026-02-29",
        metric: "websiteRevenue",
      }),
    });
    render(jsx);

    expect(mockGetTransactionAudit).not.toHaveBeenCalled();
    expect(screen.getByTestId("error-type").textContent).toBe("invalid_request");
    expect(screen.getByTestId("error-message").textContent).toContain("Tanggal kalender");
  });

  it("U11: Reversed date range (dateFrom > dateTo) produces controlled invalid_request state", async () => {
    const jsx = await TransactionAuditPage({
      searchParams: Promise.resolve({
        landingPageId: validLpId,
        dateFrom: "2026-09-30",
        dateTo: "2026-09-01",
        metric: "websiteRevenue",
      }),
    });
    render(jsx);

    expect(mockGetTransactionAudit).not.toHaveBeenCalled();
    expect(screen.getByTestId("error-type").textContent).toBe("invalid_request");
    expect(screen.getByTestId("error-message").textContent).toContain(
      "Tanggal Dari tidak boleh lebih besar dari Tanggal Sampai.",
    );
  });

  it("U12: Missing or invalid metric produces controlled invalid_request state", async () => {
    const jsx = await TransactionAuditPage({
      searchParams: Promise.resolve({
        landingPageId: validLpId,
        businessDate: "2026-09-19",
        metric: "invalidMetricName",
      }),
    });
    render(jsx);

    expect(mockGetTransactionAudit).not.toHaveBeenCalled();
    expect(screen.getByTestId("error-type").textContent).toBe("invalid_request");
    expect(screen.getByTestId("error-message").textContent).toContain("metric tidak valid");
  });

  it("U13: Invalid status or attribution filter produces controlled invalid_request state", async () => {
    const jsx1 = await TransactionAuditPage({
      searchParams: Promise.resolve({
        landingPageId: validLpId,
        businessDate: "2026-09-19",
        metric: "websiteRevenue",
        status: "BOGUS_STATUS",
      }),
    });
    render(jsx1);
    expect(screen.getByTestId("error-type").textContent).toBe("invalid_request");
    cleanup();

    const jsx2 = await TransactionAuditPage({
      searchParams: Promise.resolve({
        landingPageId: validLpId,
        businessDate: "2026-09-19",
        metric: "websiteRevenue",
        attributionState: "BOGUS_ATTRIBUTION",
      }),
    });
    render(jsx2);
    expect(screen.getByTestId("error-type").textContent).toBe("invalid_request");
  });

  it("U14: Invalid metaCampaignId produces controlled invalid_request state", async () => {
    const jsx = await TransactionAuditPage({
      searchParams: Promise.resolve({
        landingPageId: validLpId,
        businessDate: "2026-09-19",
        metric: "websiteRevenue",
        metaCampaignId: "not-a-uuid",
      }),
    });
    render(jsx);

    expect(mockGetTransactionAudit).not.toHaveBeenCalled();
    expect(screen.getByTestId("error-type").textContent).toBe("invalid_request");
  });

  it("U15: Valid request invokes service with exact parameters and passes landingPageName", async () => {
    const jsx = await TransactionAuditPage({
      searchParams: Promise.resolve({
        landingPageId: validLpId,
        businessDate: "2026-09-19",
        metric: "successRevenue",
        status: "SUCCESS",
        attributionState: "ATTRIBUTED",
        metaCampaignId: validCampaignId,
        invoiceIdSearch: "INV-99",
        page: "3",
      }),
    });
    render(jsx);

    expect(mockGetTransactionAudit).toHaveBeenCalledWith({
      landingPageId: validLpId,
      businessDate: "2026-09-19",
      dateFrom: undefined,
      dateTo: undefined,
      metric: "successRevenue",
      status: "SUCCESS",
      attributionState: "ATTRIBUTED",
      metaCampaignId: validCampaignId,
      invoiceIdSearch: "INV-99",
      page: 3,
      pageSize: 20,
    });

    expect(screen.getByTestId("error-type").textContent).toBe("none");
    expect(screen.getByTestId("lp-name").textContent).toBe("Alpha Landing Page");
    expect(screen.getByTestId("total-rows").textContent).toBe("1");
  });

  it("U16: Valid range request invokes service with dateFrom and dateTo", async () => {
    const jsx = await TransactionAuditPage({
      searchParams: Promise.resolve({
        landingPageId: validLpId,
        dateFrom: "2026-09-01",
        dateTo: "2026-09-15",
        metric: "webLeads",
      }),
    });
    render(jsx);

    expect(mockGetTransactionAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        landingPageId: validLpId,
        businessDate: undefined,
        dateFrom: "2026-09-01",
        dateTo: "2026-09-15",
        metric: "webLeads",
        page: 1,
      }),
    );
  });

  it("U17: Backend query rejection caught safely producing backend_failure state", async () => {
    mockGetTransactionAudit.mockRejectedValueOnce(new Error("DB Timeout"));

    const jsx = await TransactionAuditPage({
      searchParams: Promise.resolve({
        landingPageId: validLpId,
        businessDate: "2026-09-19",
        metric: "websiteRevenue",
      }),
    });
    render(jsx);

    expect(screen.getByTestId("error-type").textContent).toBe("backend_failure");
    expect(screen.getByTestId("error-message").textContent).toContain("Gagal memuat data audit");
  });

  it("U18: Invalid page parameters (negative, 0, non-numeric) default to page 1", async () => {
    for (const badPage of ["-1", "0", "abc"]) {
      cleanup();
      mockGetTransactionAudit.mockClear();

      const jsx = await TransactionAuditPage({
        searchParams: Promise.resolve({
          landingPageId: validLpId,
          businessDate: "2026-09-19",
          metric: "websiteRevenue",
          page: badPage,
        }),
      });
      render(jsx);

      expect(mockGetTransactionAudit).toHaveBeenCalledWith(
        expect.objectContaining({ page: 1 }),
      );
    }
  });

  it("V6: Impossible Gregorian dates (e.g. 2026-02-30, 2026-13-01) suppress query and produce controlled error", async () => {
    for (const badDate of ["2026-02-30", "2026-13-01"]) {
      cleanup();
      mockGetTransactionAudit.mockClear();

      const jsx = await TransactionAuditPage({
        searchParams: Promise.resolve({
          landingPageId: validLpId,
          businessDate: badDate,
          metric: "websiteRevenue",
        }),
      });
      render(jsx);

      expect(mockGetTransactionAudit).not.toHaveBeenCalled();
      expect(screen.getByTestId("error-type").textContent).toBe("invalid_request");
    }
  });

  it("V8, V9: SUCCESS and WAITING status filters are passed correctly to service", async () => {
    for (const st of ["SUCCESS", "WAITING"]) {
      cleanup();
      mockGetTransactionAudit.mockClear();

      const jsx = await TransactionAuditPage({
        searchParams: Promise.resolve({
          landingPageId: validLpId,
          businessDate: "2026-09-19",
          metric: "websiteRevenue",
          status: st,
        }),
      });
      render(jsx);

      expect(mockGetTransactionAudit).toHaveBeenCalledWith(
        expect.objectContaining({ status: st }),
      );
    }
  });

  it("V10, V11: ATTRIBUTED and UNATTRIBUTED attributionState filters are passed correctly to service", async () => {
    for (const attr of ["ATTRIBUTED", "UNATTRIBUTED"]) {
      cleanup();
      mockGetTransactionAudit.mockClear();

      const jsx = await TransactionAuditPage({
        searchParams: Promise.resolve({
          landingPageId: validLpId,
          businessDate: "2026-09-19",
          metric: "websiteRevenue",
          attributionState: attr,
        }),
      });
      render(jsx);

      expect(mockGetTransactionAudit).toHaveBeenCalledWith(
        expect.objectContaining({ attributionState: attr }),
      );
    }
  });

  it("V12: invoiceIdSearch query parameter is trimmed and passed correctly to service", async () => {
    const jsx = await TransactionAuditPage({
      searchParams: Promise.resolve({
        landingPageId: validLpId,
        businessDate: "2026-09-19",
        metric: "websiteRevenue",
        invoiceIdSearch: "  INV-SPECIAL-001  ",
      }),
    });
    render(jsx);

    expect(mockGetTransactionAudit).toHaveBeenCalledWith(
      expect.objectContaining({ invoiceIdSearch: "INV-SPECIAL-001" }),
    );
  });

  it("V16: Page-size cannot be escalated through URL and remains fixed at 20", async () => {
    const jsx = await TransactionAuditPage({
      searchParams: Promise.resolve({
        landingPageId: validLpId,
        businessDate: "2026-09-19",
        metric: "websiteRevenue",
        pageSize: "1000",
      } as unknown as { [key: string]: string }),
    });
    render(jsx);

    expect(mockGetTransactionAudit).toHaveBeenCalledWith(
      expect.objectContaining({ pageSize: 20 }),
    );
  });
});
