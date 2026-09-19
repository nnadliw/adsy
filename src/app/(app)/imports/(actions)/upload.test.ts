import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { uploadWebsiteWorkbookAction } from "./upload";
import * as sessionModule from "@/modules/auth/session";
import { db } from "@/db/client";
import { LocalDiskWorkbookStorage } from "@/modules/imports/infrastructure/local-storage";
import * as parser from "@/modules/imports/domain/workbook-parser";

// Use vi.hoisted to ensure mocks are initialized before the module is imported
const mockStorageStore = vi.hoisted(() => vi.fn());
const mockStorageRemove = vi.hoisted(() => vi.fn());

// Mock dependencies
vi.mock("@/modules/auth/session", () => ({
  getCurrentSession: vi.fn(),
}));

vi.mock("@/db/client", () => ({
  db: {
    query: {
      landingPages: {
        findFirst: vi.fn(),
      },
    },
    insert: vi.fn(),
    transaction: vi.fn(async (cb) => {
      // Pass the db mock itself as the transaction object
      return await cb({
        insert: (table: any) => {
          return db.insert(table);
        },
      });
    }),
  },
}));

vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
}));

vi.mock("@/modules/imports/infrastructure/local-storage", () => {
  return {
    LocalDiskWorkbookStorage: class {
      store = mockStorageStore;
      remove = mockStorageRemove;
    },
  };
});

describe("uploadWebsiteWorkbookAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("fails if user is not authorized", async () => {
    vi.mocked(sessionModule.getCurrentSession).mockResolvedValue(null);
    const formData = new FormData();
    const result = await uploadWebsiteWorkbookAction(null, formData);
    expect(result).toEqual({ error: "Unauthorized access" });
  });

  it("workbook-level failure creates no batch and returns error", async () => {
    // @ts-ignore
    vi.mocked(sessionModule.getCurrentSession).mockResolvedValue({
      user: {
        id: "1",
        role: "ADMIN",
        name: "Admin",
        email: "admin@example.com",
        emailVerified: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      session: {
        id: "sess",
        userId: "1",
        token: "tok",
        expiresAt: new Date(),
        ipAddress: null,
        userAgent: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    } as any);

    const formData = new FormData();
    formData.append("landingPageId", "lp-1");
    formData.append("coverageBusinessDate", "2026-09-19");
    // Append fake file
    const file = new File(["dummy"], "dummy.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    formData.append("file", file);

    vi.mocked(db.query.landingPages.findFirst).mockResolvedValue({
      id: "lp-1",
      status: "ACTIVE",
    } as any);

    // Mock parser to return workbook-level error
    vi.spyOn(parser, "parseWebsiteWorkbook").mockReturnValueOnce({
      workbookLevelError: "Missing REQUIRED headers",
      totalTransactionRows: 0,
      ignoredEmptyRowCount: 0,
      validRows: [],
      rejectedRows: [],
      counters: { validCount: 0, rejectedCount: 0 },
      // @ts-ignore
      sourceExportTimestamp: null,
      headerRowNumber: 1,
    });

    const result = await uploadWebsiteWorkbookAction(null, formData);

    expect(result).toEqual({ error: "Missing REQUIRED headers" });
    expect(mockStorageStore).not.toHaveBeenCalled();
    expect(db.insert).not.toHaveBeenCalled();
  });

  it("DB batch failure triggers best-effort stored-file cleanup", async () => {
    // @ts-ignore
    vi.mocked(sessionModule.getCurrentSession).mockResolvedValue({
      user: {
        id: "1",
        role: "ADMIN",
        name: "Admin",
        email: "admin@example.com",
        emailVerified: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      session: {
        id: "sess",
        userId: "1",
        token: "tok",
        expiresAt: new Date(),
        ipAddress: null,
        userAgent: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    } as any);

    const formData = new FormData();
    formData.append("landingPageId", "lp-1");
    formData.append("coverageBusinessDate", "2026-09-19");
    const file = new File(["dummy"], "valid.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    formData.append("file", file);

    vi.mocked(db.query.landingPages.findFirst).mockResolvedValue({
      id: "lp-1",
      status: "ACTIVE",
    } as any);

    vi.spyOn(parser, "parseWebsiteWorkbook").mockReturnValueOnce({
      totalTransactionRows: 1,
      ignoredEmptyRowCount: 0,
      headerRowNumber: 1,
      validRows: [
        {
          sourceRowNumber: 1,
          invoiceId: "INV-1",
          transactionDate: new Date(),
          status: "SUCCESS",
          rawPaymentStatus: "SUCCESS",
          revenue: 1000n,
          utm: {
            source: null,
            medium: null,
            campaign: null,
            term: null,
            content: null,
            id: null,
          },
          sourceProgram: "Prog",
          sourceExportTimestamp: new Date(),
          importBatchId: "batch-1",
        },
      ],
      rejectedRows: [],
      counters: { validCount: 1, rejectedCount: 0 },
      sourceExportTimestamp: new Date(),
    });

    mockStorageStore.mockResolvedValueOnce({
      fileName: "valid.xlsx",
      storageKey: "wb_123.xlsx",
    });

    // Mock DB insert to throw
    vi.mocked(db.insert).mockImplementationOnce(() => {
      throw new Error("DB Connection Error");
    });

    const result = await uploadWebsiteWorkbookAction(null, formData);

    expect(result).toEqual({ error: "Failed to create import batch record" });
    expect(mockStorageRemove).toHaveBeenCalledWith("wb_123.xlsx");
  });

  it("duplicate uploads produce distinct batch IDs/storage keys", async () => {
    // @ts-ignore
    vi.mocked(sessionModule.getCurrentSession).mockResolvedValue({
      user: {
        id: "1",
        role: "ADMIN",
        name: "Admin",
        email: "admin@example.com",
        emailVerified: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      session: {
        id: "sess",
        userId: "1",
        token: "tok",
        expiresAt: new Date(),
        ipAddress: null,
        userAgent: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    } as any);

    const mockInsert1 = vi.fn().mockResolvedValue([{ id: "batch-1" }]);
    const mockInsert2 = vi.fn().mockResolvedValue([{ id: "batch-2" }]);

    vi.mocked(db.query.landingPages.findFirst).mockResolvedValue({
      id: "lp-1",
      status: "ACTIVE",
    } as any);

    vi.spyOn(parser, "parseWebsiteWorkbook").mockReturnValue({
      totalTransactionRows: 1,
      headerRowNumber: 1,
      ignoredEmptyRowCount: 0,
      validRows: [
        {
          sourceRowNumber: 1,
          invoiceId: "INV-1",
          transactionDate: new Date(),
          status: "SUCCESS",
          rawPaymentStatus: "SUCCESS",
          revenue: 1000n,
          utm: {
            source: null,
            medium: null,
            campaign: null,
            term: null,
            content: null,
            id: null,
          },
          sourceProgram: "Prog",
          sourceExportTimestamp: new Date(),
          importBatchId: "batch-1",
        },
      ],
      rejectedRows: [],
      counters: { validCount: 1, rejectedCount: 0 },
      sourceExportTimestamp: new Date(),
    });

    // Upload 1
    mockStorageStore.mockResolvedValueOnce({
      fileName: "same.xlsx",
      storageKey: "wb_uuid_A.xlsx",
    });
    vi.mocked(db.insert).mockReturnValue({
      values: vi.fn().mockReturnValue({
        returning: vi.fn().mockResolvedValue([{ id: "batch-1" }]),
      }),
    } as any);

    const formData1 = new FormData();
    formData1.append("landingPageId", "lp-1");
    formData1.append("coverageBusinessDate", "2026-09-19");
    formData1.append(
      "file",
      new File(["dup"], "same.xlsx", {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
    );

    await expect(uploadWebsiteWorkbookAction(null, formData1)).rejects.toThrow(
      "REDIRECT:/imports/batch-1",
    );

    // Upload 2 (same file content)
    mockStorageStore.mockResolvedValueOnce({
      fileName: "same.xlsx",
      storageKey: "wb_uuid_B.xlsx", // Distinct storage key!
    });
    vi.mocked(db.insert).mockReturnValue({
      values: vi.fn().mockReturnValue({
        returning: vi.fn().mockResolvedValue([{ id: "batch-2" }]),
      }),
    } as any);

    const formData2 = new FormData();
    formData2.append("landingPageId", "lp-1");
    formData2.append("coverageBusinessDate", "2026-09-19");
    formData2.append(
      "file",
      new File(["dup"], "same.xlsx", {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
    );

    await expect(uploadWebsiteWorkbookAction(null, formData2)).rejects.toThrow(
      "REDIRECT:/imports/batch-2",
    );

    // the actual distinct mock store calls have run!
    expect(mockStorageStore).toHaveBeenCalledTimes(2);
  });

  describe("Date validation (B1-B4)", () => {
    it("rejects blank date", async () => {
      // @ts-expect-error mock
      vi.mocked(sessionModule.getCurrentSession).mockResolvedValue({ user: { role: "ADMIN" } });
      const formData = new FormData();
      formData.append("landingPageId", "lp-1");
      formData.append("file", new File(["dummy"], "a.xlsx", { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
      // @ts-expect-error mock
      vi.mocked(db.query.landingPages.findFirst).mockResolvedValue({ id: "lp-1", status: "ACTIVE" });

      const result = await uploadWebsiteWorkbookAction(null, formData);
      expect(result).toEqual({ error: "Tanggal Data (Business Date) is required" });
    });

    it("rejects malformed date", async () => {
      // @ts-expect-error mock
      vi.mocked(sessionModule.getCurrentSession).mockResolvedValue({ user: { role: "ADMIN" } });
      const formData = new FormData();
      formData.append("landingPageId", "lp-1");
      formData.append("coverageBusinessDate", "19-09-2026");
      formData.append("file", new File(["dummy"], "a.xlsx", { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
      // @ts-expect-error mock
      vi.mocked(db.query.landingPages.findFirst).mockResolvedValue({ id: "lp-1", status: "ACTIVE" });

      const result = await uploadWebsiteWorkbookAction(null, formData);
      expect(result).toEqual({ error: "Tanggal Data format harus YYYY-MM-DD" });
    });

    it("rejects impossible Gregorian date (e.g., Feb 30)", async () => {
      // @ts-expect-error mock
      vi.mocked(sessionModule.getCurrentSession).mockResolvedValue({ user: { role: "ADMIN" } });
      const formData = new FormData();
      formData.append("landingPageId", "lp-1");
      formData.append("coverageBusinessDate", "2026-02-30");
      formData.append("file", new File(["dummy"], "a.xlsx", { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
      // @ts-expect-error mock
      vi.mocked(db.query.landingPages.findFirst).mockResolvedValue({ id: "lp-1", status: "ACTIVE" });

      const result = await uploadWebsiteWorkbookAction(null, formData);
      expect(result).toEqual({ error: "Tanggal kalender tidak valid" });
    });
  });
});
