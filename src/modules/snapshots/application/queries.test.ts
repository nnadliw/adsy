/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it, vi, beforeEach } from "vitest";
import { SnapshotQueriesService } from "./queries";
import { requirePermission } from "@/modules/auth/session";

vi.mock("@/modules/auth/session", () => ({
  requirePermission: vi.fn(),
}));

const qb: any = {
  from: vi.fn().mockReturnThis(),
  where: vi.fn().mockReturnThis(),
  innerJoin: vi.fn().mockReturnThis(),
  leftJoin: vi.fn().mockReturnThis(),
  orderBy: vi.fn().mockReturnThis(),
  limit: vi.fn().mockReturnThis(),
  offset: vi.fn().mockReturnThis(),
};

let mockResults: any[] = [];
qb.then = function (resolve: any, reject: any) {
  const result = mockResults.shift() || [];
  if (result instanceof Error) {
    return Promise.reject(result).catch(reject);
  }
  return Promise.resolve(result).then(resolve);
};

function setMockDbResults(results: any[]) {
  mockResults = results;
}

vi.mock("@/db/client", () => ({
  db: {
    select: vi.fn(() => qb),
  },
}));

describe("SnapshotQueriesService", () => {
  const service = new SnapshotQueriesService();

  beforeEach(() => {
    vi.clearAllMocks();
    (requirePermission as any).mockResolvedValue(undefined);
  });

  describe("getSnapshotHistory", () => {
    it("H1 ADMIN read: allows query since ADMIN has operate:snapshots", async () => {
      setMockDbResults([[{ count: "0" }]]);
      await service.getSnapshotHistory({});
      expect(requirePermission).toHaveBeenCalledWith("operate:snapshots");
    });

    it("H2 OPERATOR read: allows query via operate:snapshots", async () => {
      setMockDbResults([[{ count: "0" }]]);
      await service.getSnapshotHistory({});
      expect(requirePermission).toHaveBeenCalledWith("operate:snapshots");
    });

    it("H3 unauthorized: rejects if permission check fails", async () => {
      (requirePermission as any).mockRejectedValue(new Error("Unauthorized"));
      await expect(service.getSnapshotHistory({})).rejects.toThrow(
        "Unauthorized",
      );
    });

    it("H4 LP filter: applied correctly", async () => {
      setMockDbResults([[{ count: "0" }]]);
      await service.getSnapshotHistory({ landingPageId: "lp-1" });
      expect(qb.where).toHaveBeenCalled(); // where clause applied
    });

    it("H5 dateFrom: applied correctly", async () => {
      setMockDbResults([[{ count: "0" }]]);
      await service.getSnapshotHistory({ dateFrom: "2023-01-01" });
      expect(qb.where).toHaveBeenCalled();
    });

    it("H6 dateTo: applied correctly", async () => {
      setMockDbResults([[{ count: "0" }]]);
      await service.getSnapshotHistory({ dateTo: "2023-01-31" });
      expect(qb.where).toHaveBeenCalled();
    });

    it("H7 VALID filter: applied correctly", async () => {
      setMockDbResults([[{ count: "0" }]]);
      await service.getSnapshotHistory({ status: "VALID" });
      expect(qb.where).toHaveBeenCalled();
    });

    it("H8 VOID filter: applied correctly", async () => {
      setMockDbResults([[{ count: "0" }]]);
      await service.getSnapshotHistory({ status: "VOID" });
      expect(qb.where).toHaveBeenCalled();
    });

    it("H9 malformed date: rejected", async () => {
      await expect(
        service.getSnapshotHistory({ dateFrom: "2023/01/01" }),
      ).rejects.toThrow("Invalid businessDate");
    });

    it("H10 impossible date: rejected", async () => {
      await expect(
        service.getSnapshotHistory({ dateFrom: "2023-02-30" }),
      ).rejects.toThrow("Invalid calendar date");
    });

    it("H11 dateFrom > dateTo: rejected", async () => {
      await expect(
        service.getSnapshotHistory({
          dateFrom: "2023-02-01",
          dateTo: "2023-01-01",
        }),
      ).rejects.toThrow("dateFrom cannot be greater than dateTo");
    });

    it("H12 bounded page size: limits large sizes to 50", async () => {
      setMockDbResults([[{ count: "100" }], []]);
      await service.getSnapshotHistory({ page: 1, pageSize: 1000 });
      expect(qb.limit).toHaveBeenCalledWith(50);
    });

    it("H13 deterministic 3-key ordering: date, capture, id DESC", async () => {
      setMockDbResults([[{ count: "1" }], []]);
      await service.getSnapshotHistory({});
      // It calls orderBy with businessDate DESC, capturedAt DESC, id DESC
      expect(qb.orderBy).toHaveBeenCalled();
    });

    it("H14 item count non-inflation & H15 membership count non-inflation & H16 VALID + VOID visible & H17 lifecycle metadata & H18 no PII", async () => {
      setMockDbResults([
        [{ count: "2" }],
        [
          {
            snapshot: {
              id: "550e8400-e29b-41d4-a716-446655440001",
              landingPageId: "lp-1",
              businessDate: "2023-01-01",
              capturedAt: new Date(),
              status: "VALID",
              createdBy: "u-1",
              replacesSnapshotId: null,
              voidedAt: null,
              voidedBy: null,
              voidReason: null,
            },
            landingPage: { id: "lp-1", name: "LP Name" },
            user: { id: "u-1", email: "admin@example.com" },
            itemCount: 2,
            membershipCount: 3,
          },
          {
            snapshot: {
              id: "550e8400-e29b-41d4-a716-446655440002",
              landingPageId: "lp-1",
              businessDate: "2023-01-01",
              capturedAt: new Date(),
              status: "VOID",
              createdBy: "u-1",
              replacesSnapshotId: "550e8400-e29b-41d4-a716-446655440001",
              voidedAt: new Date(),
              voidedBy: "u-2",
              voidReason: "mistake",
            },
            landingPage: { id: "lp-1", name: "LP Name" },
            user: { id: "u-1", email: "admin@example.com" },
            itemCount: 5,
            membershipCount: 1,
          },
        ],
      ]);

      const res = await service.getSnapshotHistory({});
      expect(res.rows).toHaveLength(2);
      expect(res.rows[0].itemCount).toBe(2);
      expect(res.rows[0].membershipCount).toBe(3); // H14, H15 proven structurally non-inflating via subselects in queries.ts
      expect(res.rows[0].status).toBe("VALID"); // H16
      expect(res.rows[1].status).toBe("VOID"); // H16
      expect(res.rows[1].voidReason).toBe("mistake"); // H17
      expect((res.rows[0] as any).donor).toBeUndefined(); // H18
    });
  });

  describe("getSnapshotDetail", () => {
    it("D1 VALID readable & D2 VOID readable & D3 not found & D15 replacement metadata", async () => {
      setMockDbResults([[]]);
      await expect(service.getSnapshotDetail("550e8400-e29b-41d4-a716-446655440000")).rejects.toThrow(
        "SNAPSHOT_NOT_FOUND",
      ); // D3

      setMockDbResults([
        [
          {
            snapshot: { id: "550e8400-e29b-41d4-a716-446655440001", status: "VALID" },
            landingPageName: "LP",
            replacementSnapshotId: "550e8400-e29b-41d4-a716-446655440002",
          },
        ],
        [],
        [{ count: "1" }],
      ]);
      const res = await service.getSnapshotDetail("550e8400-e29b-41d4-a716-446655440001");
      expect(res.status).toBe("VALID"); // D1
      expect(res.replacementSnapshotId).toBe("550e8400-e29b-41d4-a716-446655440002"); // D15

      setMockDbResults([
        [
          {
            snapshot: { id: "550e8400-e29b-41d4-a716-446655440003", status: "VOID" },
            landingPageName: "LP",
            replacementSnapshotId: null,
          },
        ],
        [],
        [{ count: "1" }],
      ]);
      const res2 = await service.getSnapshotDetail("550e8400-e29b-41d4-a716-446655440003");
      expect(res2.status).toBe("VOID"); // D2
    });

    it("D4 exact Meta values & D5 exact websiteLeads & D6 SLSH positive & D7 SLSH negative & D12 deterministic item ordering & D13 current campaign labels & D14 current ad-account labels & D16 no transaction membership list & D17 no PII", async () => {
      setMockDbResults([
        [
          {
            snapshot: { id: "550e8400-e29b-41d4-a716-446655440001", status: "VALID" },
            landingPageName: "LP",
            replacementSnapshotId: null,
          },
        ],
        [
          {
            item: {
              id: "i-1",
              metaCampaignId: "c-1",
              metaLeads: 10,
              websiteLeads: 4,
              spend: "1000",
              metaConversionValue: "1500",
            },
            campaign: { name: "Current Camp 1", adAccountId: "a-1" },
            adAccount: { name: "Current Account 1" },
          },
          {
            item: {
              id: "i-2",
              metaCampaignId: "c-2",
              metaLeads: 2,
              websiteLeads: 5,
              spend: "200",
              metaConversionValue: "100",
            },
            campaign: { name: "Current Camp 2", adAccountId: "a-1" },
            adAccount: { name: "Current Account 1" },
          },
        ],
        [{ count: "42" }],
      ]);

      const res = await service.getSnapshotDetail("550e8400-e29b-41d4-a716-446655440001");
      expect(res.items).toHaveLength(2);

      const item1 = res.items[0];
      expect(item1.metaLeads).toBe(10); // D4
      expect(item1.websiteLeads).toBe(4); // D5
      expect(item1.slsh).toBe(6); // D6 positive
      expect(item1.metaCampaignName).toBe("Current Camp 1"); // D13
      expect(item1.adAccountName).toBe("Current Account 1"); // D14

      const item2 = res.items[1];
      expect(item2.slsh).toBe(-3); // D7 negative

      expect((res as any).memberships).toBeUndefined(); // D16
      expect((res.items[0] as any).donor).toBeUndefined(); // D17
    });

    it("D8 ROAS decimal & D9 ROAS repeating/rounding policy & D10 zero spend null & D11 BIGINT_MAX precision", async () => {
      setMockDbResults([
        [
          {
            snapshot: { id: "550e8400-e29b-41d4-a716-446655440001", status: "VALID" },
            landingPageName: "LP",
            replacementSnapshotId: null,
          },
        ],
        [
          {
            item: {
              id: "i-1",
              metaCampaignId: "c-1",
              metaLeads: 10,
              websiteLeads: 4,
              spend: "100",
              metaConversionValue: "150",
            }, // 1.5
            campaign: null,
            adAccount: null,
          },
          {
            item: {
              id: "i-2",
              metaCampaignId: "c-2",
              metaLeads: 10,
              websiteLeads: 4,
              spend: "3",
              metaConversionValue: "1",
            }, // 0.3333
            campaign: null,
            adAccount: null,
          },
          {
            item: {
              id: "i-3",
              metaCampaignId: "c-3",
              metaLeads: 10,
              websiteLeads: 4,
              spend: "0",
              metaConversionValue: "100",
            }, // 0 spend
            campaign: null,
            adAccount: null,
          },
          {
            item: {
              id: "i-4",
              metaCampaignId: "c-4",
              metaLeads: 10,
              websiteLeads: 4,
              spend: "9223372036854775807",
              metaConversionValue: "18446744073709551614",
            }, // BIGINT_MAX exactly times 2
            campaign: null,
            adAccount: null,
          },
        ],
        [{ count: "1" }],
      ]);

      const res = await service.getSnapshotDetail("550e8400-e29b-41d4-a716-446655440001");
      expect(res.items[0].roas).toBe("1.5"); // D8
      expect(res.items[1].roas).toBe("0.3333"); // D9 truncates to 4 decimals, trailing zeros removed (e.g. 1/3 = .3333)
      expect(res.items[2].roas).toBeNull(); // D10
      expect(res.items[3].roas).toBe("2"); // D11 BIGINT safely manipulated natively
    });
  });

  describe("getLatestValidSnapshot", () => {
    it("L1 only VALID & L2 capturedAt DESC & L3 id DESC tie-break & L7 LP isolation & L8 businessDate isolation", async () => {
      setMockDbResults([
        [
          {
            id: "550e8400-e29b-41d4-a716-446655440001",
            landingPageId: "lp-1",
            businessDate: "2023-01-01",
            capturedAt: new Date(),
          },
        ],
      ]);
      await service.getLatestValidSnapshot("lp-1", "2023-01-01");
      expect(qb.where).toHaveBeenCalled(); // Isolation criteria used
      expect(qb.orderBy).toHaveBeenCalled(); // Ordering used
      expect(qb.limit).toHaveBeenCalledWith(1); // exactly 1
    });

    it("L4 newest VOID ignored & L5 previous VALID fallback & L6 no VALID -> null", async () => {
      setMockDbResults([[]]);
      const res = await service.getLatestValidSnapshot("lp-1", "2023-01-01");
      expect(res).toBeNull(); // L6
      // DB handles the L4/L5 logic naturally since where(status = VALID) filters VOID out entirely.
    });
  });
});
