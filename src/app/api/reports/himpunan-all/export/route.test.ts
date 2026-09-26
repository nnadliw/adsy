import { describe, it, expect, vi, beforeEach } from "vitest";
import { GET } from "./route";
import { NextRequest } from "next/server";
import { requirePermission } from "@/modules/auth/session";

vi.mock("@/modules/auth/session", () => ({
  requirePermission: vi.fn(),
}));

const mockGenerateExport = vi.fn().mockResolvedValue(Buffer.from("mock excel data"));

vi.mock("@/modules/reports/application/himpunan-export-service", () => {
  return {
    HimpunanExportService: class {
      generateExport = mockGenerateExport;
    },
  };
});

vi.mock("@/modules/reports/application/daily-report-queries", () => ({
  DailyReportQueriesService: vi.fn(),
}));

describe("GET /api/reports/himpunan-all/export", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("Permission Enforcement", () => {
    it("returns 401 when requirePermission throws Unauthorized", async () => {
      vi.mocked(requirePermission).mockRejectedValueOnce(new Error("Unauthorized"));
      const req = new NextRequest("http://localhost/api/reports/himpunan-all/export");

      const res = await GET(req);
      expect(res.status).toBe(401);
      expect(await res.text()).toBe("Unauthorized");
      expect(mockGenerateExport).not.toHaveBeenCalled();
    });

    it("returns 403 when requirePermission throws Forbidden", async () => {
      vi.mocked(requirePermission).mockRejectedValueOnce(new Error("Forbidden"));
      const req = new NextRequest("http://localhost/api/reports/himpunan-all/export");

      const res = await GET(req);
      expect(res.status).toBe(403);
      expect(await res.text()).toBe("Forbidden");
      expect(mockGenerateExport).not.toHaveBeenCalled();
    });
  });

  describe("Server Validation", () => {
    it("returns 400 for invalid LP UUID", async () => {
      const req = new NextRequest(
        "http://localhost/api/reports/himpunan-all/export?lp=not-a-valid-uuid",
      );

      const res = await GET(req);
      expect(res.status).toBe(400);
      expect(await res.text()).toBe("Invalid landing page ID");
      expect(mockGenerateExport).not.toHaveBeenCalled();
    });

    it("accepts valid LP UUID", async () => {
      const validUuid = "550e8400-e29b-41d4-a716-446655440000";
      const req = new NextRequest(
        `http://localhost/api/reports/himpunan-all/export?lp=${validUuid}`,
      );

      const res = await GET(req);
      expect(res.status).toBe(200);
      expect(mockGenerateExport).toHaveBeenCalledWith({
        dateFrom: undefined,
        dateTo: undefined,
        landingPageId: validUuid,
      });
    });

    it("returns 400 for malformed dateFrom", async () => {
      const req = new NextRequest(
        "http://localhost/api/reports/himpunan-all/export?dateFrom=2026-99-99",
      );

      const res = await GET(req);
      expect(res.status).toBe(400);
      expect(await res.text()).toBe("Invalid dateFrom");
      expect(mockGenerateExport).not.toHaveBeenCalled();
    });

    it("returns 400 for impossible Gregorian date (e.g. Feb 30)", async () => {
      const req = new NextRequest(
        "http://localhost/api/reports/himpunan-all/export?dateFrom=2026-02-30",
      );

      const res = await GET(req);
      expect(res.status).toBe(400);
      expect(await res.text()).toBe("Invalid dateFrom");
      expect(mockGenerateExport).not.toHaveBeenCalled();
    });

    it("returns 400 for malformed dateTo", async () => {
      const req = new NextRequest(
        "http://localhost/api/reports/himpunan-all/export?dateTo=not-a-date",
      );

      const res = await GET(req);
      expect(res.status).toBe(400);
      expect(await res.text()).toBe("Invalid dateTo");
      expect(mockGenerateExport).not.toHaveBeenCalled();
    });

    it("returns 400 for reversed date range", async () => {
      const req = new NextRequest(
        "http://localhost/api/reports/himpunan-all/export?dateFrom=2026-09-30&dateTo=2026-09-01",
      );

      const res = await GET(req);
      expect(res.status).toBe(400);
      expect(await res.text()).toBe("Invalid date range");
      expect(mockGenerateExport).not.toHaveBeenCalled();
    });

    it("accepts valid dateFrom only", async () => {
      const req = new NextRequest(
        "http://localhost/api/reports/himpunan-all/export?dateFrom=2026-09-01",
      );

      const res = await GET(req);
      expect(res.status).toBe(200);
      expect(mockGenerateExport).toHaveBeenCalledWith({
        dateFrom: "2026-09-01",
        dateTo: undefined,
        landingPageId: undefined,
      });
      expect(res.headers.get("Content-Disposition")).toBe(
        'attachment; filename="himpunan-all_2026-09-01.xlsx"',
      );
    });

    it("accepts valid dateTo only", async () => {
      const req = new NextRequest(
        "http://localhost/api/reports/himpunan-all/export?dateTo=2026-09-30",
      );

      const res = await GET(req);
      expect(res.status).toBe(200);
      expect(mockGenerateExport).toHaveBeenCalledWith({
        dateFrom: undefined,
        dateTo: "2026-09-30",
        landingPageId: undefined,
      });
      expect(res.headers.get("Content-Disposition")).toBe(
        'attachment; filename="himpunan-all_2026-09-30.xlsx"',
      );
    });

    it("returns 400 when Export limit exceeded is thrown by service", async () => {
      mockGenerateExport.mockRejectedValueOnce(
        new Error("Export limit exceeded: Total pages (1001) exceeds maximum allowed pages (1000)."),
      );

      const req = new NextRequest("http://localhost/api/reports/himpunan-all/export");
      const res = await GET(req);
      expect(res.status).toBe(400);
      expect(await res.text()).toContain("Export limit exceeded");
    });
  });

  describe("Filenames & Headers", () => {
    it("generates filename correctly for date range", async () => {
      const validUuid = "550e8400-e29b-41d4-a716-446655440000";
      const req = new NextRequest(
        `http://localhost/api/reports/himpunan-all/export?dateFrom=2026-09-01&dateTo=2026-09-30&lp=${validUuid}`,
      );

      const res = await GET(req);
      expect(res.status).toBe(200);
      expect(res.headers.get("Content-Type")).toBe(
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      );
      expect(res.headers.get("Content-Disposition")).toBe(
        'attachment; filename="himpunan-all_2026-09-01_2026-09-30.xlsx"',
      );

      const buffer = await res.arrayBuffer();
      expect(Buffer.from(buffer).toString()).toBe("mock excel data");
    });

    it("generates filename correctly for single day filter where dateFrom equals dateTo", async () => {
      const req = new NextRequest(
        "http://localhost/api/reports/himpunan-all/export?dateFrom=2026-09-15&dateTo=2026-09-15",
      );

      const res = await GET(req);
      expect(res.status).toBe(200);
      expect(res.headers.get("Content-Disposition")).toBe(
        'attachment; filename="himpunan-all_2026-09-15.xlsx"',
      );
    });

    it("generates filename correctly when no dates are provided", async () => {
      const req = new NextRequest("http://localhost/api/reports/himpunan-all/export");

      const res = await GET(req);
      expect(res.status).toBe(200);
      expect(res.headers.get("Content-Disposition")).toBe(
        'attachment; filename="himpunan-all.xlsx"',
      );
    });
  });
});
