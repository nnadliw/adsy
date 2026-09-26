import { describe, it, expect, vi, beforeEach } from "vitest";
import { ImportQueriesService } from "./queries";
import { db } from "@/db/client";

import { getCurrentSession } from "@/modules/auth/session";

vi.mock("@/db/client", () => ({
  db: {
    select: vi.fn(),
  },
}));

vi.mock("@/modules/auth/session", () => ({
  getCurrentSession: vi.fn(),
}));

describe("ImportQueriesService", () => {
  let service: ImportQueriesService;

  beforeEach(() => {
    service = new ImportQueriesService();
    vi.clearAllMocks();
    vi.mocked(getCurrentSession).mockResolvedValue({
      user: { id: "user-1", role: "ADMIN" },
    } as any);
  });

  describe("getImportHistory", () => {
    it("paginates safely with newest first", async () => {
      const mockQuery = {
        from: vi.fn().mockReturnThis(),
        leftJoin: vi.fn().mockReturnThis(),
        orderBy: vi.fn().mockReturnThis(),
        limit: vi.fn().mockReturnThis(),
        offset: vi.fn().mockReturnThis(),
      };

      const mockResult = [{ id: "550e8400-e29b-41d4-a716-446655440000", fileName: "test.xlsx" }];
      mockQuery.offset.mockResolvedValueOnce(mockResult);

      const mockCountQuery = {
        from: vi.fn().mockResolvedValueOnce([{ count: 25 }]),
      };

      vi.mocked(db.select)
        .mockReturnValueOnce(mockQuery as unknown as never)
        .mockReturnValueOnce(mockCountQuery as unknown as never);

      const res = await service.getImportHistory("user-1", {
        page: 2,
        pageSize: 20,
      });
      expect(res.data).toBe(mockResult);
      expect(res.total).toBe(25);
      expect(res.page).toBe(2);
      expect(res.pageSize).toBe(20);
      expect(res.totalPages).toBe(2);

      expect(mockQuery.limit).toHaveBeenCalledWith(20);
      expect(mockQuery.offset).toHaveBeenCalledWith(20); // page 2, pageSize 20
    });

    it("normalizes invalid page sizes safely", async () => {
      const mockQuery = {
        from: vi.fn().mockReturnThis(),
        leftJoin: vi.fn().mockReturnThis(),
        orderBy: vi.fn().mockReturnThis(),
        limit: vi.fn().mockReturnThis(),
        offset: vi.fn().mockReturnThis(),
      };
      mockQuery.offset.mockResolvedValueOnce([]);

      const mockCountQuery = {
        from: vi.fn().mockResolvedValueOnce([{ count: 0 }]),
      };

      vi.mocked(db.select)
        .mockReturnValueOnce(mockQuery as unknown as never)
        .mockReturnValueOnce(mockCountQuery as unknown as never);

      await service.getImportHistory("user-1", {
        page: -5,
        pageSize: -10,
      });

      expect(mockQuery.limit).toHaveBeenCalledWith(20);
      expect(mockQuery.offset).toHaveBeenCalledWith(0);
    });

    it("normalizes NaN and Infinity safely", async () => {
      const mockQuery = {
        from: vi.fn().mockReturnThis(),
        leftJoin: vi.fn().mockReturnThis(),
        orderBy: vi.fn().mockReturnThis(),
        limit: vi.fn().mockReturnThis(),
        offset: vi.fn().mockReturnThis(),
      };
      mockQuery.offset.mockResolvedValueOnce([]);
      const mockCountQuery = {
        from: vi.fn().mockResolvedValueOnce([{ count: 0 }]),
      };

      vi.mocked(db.select)
        .mockReturnValueOnce(mockQuery as unknown as never)
        .mockReturnValueOnce(mockCountQuery as unknown as never);

      await service.getImportHistory("user-1", {
        page: NaN,
        pageSize: Infinity,
      });

      expect(mockQuery.limit).toHaveBeenCalledWith(20);
      expect(mockQuery.offset).toHaveBeenCalledWith(0);
    });

    it("blocks unauthorized users before DB access", async () => {
      vi.mocked(getCurrentSession).mockResolvedValueOnce({
        user: { id: "user-2", role: "GUEST" },
      } as any);

      await expect(
        service.getImportHistory("user-2", { page: 1, pageSize: 20 }),
      ).rejects.toThrow("Forbidden");

      expect(db.select).not.toHaveBeenCalled();
    });

    it("allows OPERATOR access", async () => {
      vi.mocked(getCurrentSession).mockResolvedValueOnce({
        user: { id: "user-2", role: "OPERATOR" },
      } as any);

      const mockQuery = {
        from: vi.fn().mockReturnThis(),
        leftJoin: vi.fn().mockReturnThis(),
        orderBy: vi.fn().mockReturnThis(),
        limit: vi.fn().mockReturnThis(),
        offset: vi.fn().mockReturnThis(),
      };
      mockQuery.offset.mockResolvedValueOnce([]);
      const mockCountQuery = {
        from: vi.fn().mockResolvedValueOnce([{ count: 0 }]),
      };

      vi.mocked(db.select)
        .mockReturnValueOnce(mockQuery as unknown as never)
        .mockReturnValueOnce(mockCountQuery as unknown as never);

      await service.getImportHistory("user-2", { page: 1, pageSize: 20 });
      expect(db.select).toHaveBeenCalled();
    });
  });

  describe("getBatchDetail", () => {
    it("returns null if batch not found", async () => {
      const mockQuery = {
        from: vi.fn().mockReturnThis(),
        leftJoin: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValueOnce([]),
      };
      vi.mocked(db.select).mockReturnValueOnce(mockQuery as unknown as never);

      const res = await service.getBatchDetail("user-1", "550e8400-e29b-41d4-a716-446655440001");
      expect(res).toBeNull();
    });

    it("returns batch detail successfully", async () => {
      const mockResult = [{ id: "550e8400-e29b-41d4-a716-446655440000", stagedData: {} }];
      const mockQuery = {
        from: vi.fn().mockReturnThis(),
        leftJoin: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValueOnce(mockResult),
      };
      vi.mocked(db.select).mockReturnValueOnce(mockQuery as unknown as never);

      const res = await service.getBatchDetail("user-1", "550e8400-e29b-41d4-a716-446655440000");
      expect(res).toBe(mockResult[0]);
    });
  });
});
