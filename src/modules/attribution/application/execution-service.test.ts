import { describe, it, expect, vi, beforeEach } from "vitest";
import { AttributionExecutionService } from "./execution-service";
import { db } from "@/db/client";
import { ApplicationError } from "@/lib/errors";

vi.mock("@/db/client", () => ({
  db: {
    transaction: vi.fn(),
    select: vi.fn().mockReturnThis(),
    from: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    insert: vi.fn().mockReturnThis(),
    values: vi.fn(),
  },
}));

const mockEvaluateAttribution = vi.fn();
vi.mock("../domain/matcher", () => ({
  evaluateAttribution: (...args: unknown[]) => mockEvaluateAttribution(...args),
}));

interface MockTx {
  select: ReturnType<typeof vi.fn>;
  from: ReturnType<typeof vi.fn>;
  where: ReturnType<typeof vi.fn>;
  execute: ReturnType<typeof vi.fn>;
  update?: ReturnType<typeof vi.fn>;
  set?: ReturnType<typeof vi.fn>;
  insert?: ReturnType<typeof vi.fn>;
  values?: ReturnType<typeof vi.fn>;
}

type DbMock = typeof db & {
  where: ReturnType<typeof vi.fn>;
  insert: ReturnType<typeof vi.fn>;
  transaction: ReturnType<typeof vi.fn>;
};

describe("AttributionExecutionService", () => {
  let service: AttributionExecutionService;

  beforeEach(() => {
    service = new AttributionExecutionService();
    vi.clearAllMocks();
  });

  describe("runAttributionForConfirmedImport", () => {
    it("skips non-confirmed batches", async () => {
      vi.mocked((db as unknown as DbMock).where).mockResolvedValueOnce([
        { status: "PENDING_REVIEW" },
      ] as unknown[]);

      await expect(
        service.runAttributionForConfirmedImport("batch-1", {
          userId: "1",
          role: "ADMIN",
        }),
      ).rejects.toThrow("Batch not confirmed");
    });

    it("processes only INSERTED and UPDATED rows", async () => {
      vi.mocked((db as unknown as DbMock).where)
        .mockResolvedValueOnce([
          {
            status: "CONFIRMED",
            outcomes: {
              rows: [
                { invoiceId: "INV-1", outcome: "INSERTED" },
                { invoiceId: "INV-2", outcome: "UNCHANGED" },
                { invoiceId: "INV-3", outcome: "UPDATED" },
              ],
            },
          },
        ] as unknown[])
        .mockResolvedValueOnce([
          { invoiceId: "INV-1", id: "tx-1" },
          { invoiceId: "INV-3", id: "tx-3" },
        ] as unknown[]);

      vi.mocked((db as unknown as DbMock).insert).mockReturnThis();

      const evaluateSpy = vi
        .spyOn(service, "evaluateTransactionAttribution")
        .mockResolvedValueOnce("ATTRIBUTED_CHANGED") // tx-1
        .mockResolvedValueOnce("SKIPPED_SUPERSEDED"); // tx-3

      const result = await service.runAttributionForConfirmedImport("batch-1", {
        userId: "1",
        role: "ADMIN",
      });

      expect(result.processed).toBe(2);
      expect(result.changed).toBe(1);
      expect(result.noChange).toBe(0);
      expect(result.skipped).toBe(1);
      expect(result.failed).toBe(0);

      expect(evaluateSpy).toHaveBeenCalledWith(
        "tx-1",
        "IMPORT_EVALUATION",
        "batch-1",
      );
      expect(evaluateSpy).toHaveBeenCalledWith(
        "tx-3",
        "TRANSACTION_UPDATED",
        "batch-1",
      );
    });

    it("isolates failures correctly (A success, B fail, C success)", async () => {
      vi.mocked((db as unknown as DbMock).where)
        .mockResolvedValueOnce([
          {
            status: "CONFIRMED",
            outcomes: {
              rows: [
                { invoiceId: "INV-A", outcome: "INSERTED" },
                { invoiceId: "INV-B", outcome: "INSERTED" },
                { invoiceId: "INV-C", outcome: "INSERTED" },
              ],
            },
          },
        ] as unknown[])
        .mockResolvedValueOnce([
          { invoiceId: "INV-A", id: "tx-A" },
          { invoiceId: "INV-B", id: "tx-B" },
          { invoiceId: "INV-C", id: "tx-C" },
        ] as unknown[]);

      vi.mocked((db as unknown as DbMock).insert).mockReturnThis();

      vi.spyOn(service, "evaluateTransactionAttribution")
        .mockResolvedValueOnce("ATTRIBUTED_CHANGED") // tx-A
        .mockRejectedValueOnce(new Error("Fake failure")) // tx-B
        .mockResolvedValueOnce("NO_CHANGE"); // tx-C

      const result = await service.runAttributionForConfirmedImport("batch-1", {
        userId: "1",
        role: "ADMIN",
      });

      expect(result.processed).toBe(3);
      expect(result.changed).toBe(1);
      expect(result.noChange).toBe(1);
      expect(result.skipped).toBe(0);
      expect(result.failed).toBe(1);
    });
  });

  describe("evaluateTransactionAttribution", () => {
    it("fails on 0 versions", async () => {
      const mockTx: MockTx = {
        select: vi.fn().mockReturnThis(),
        from: vi.fn().mockReturnThis(),
        where: vi.fn(),
        execute: vi.fn(),
      };

      vi.mocked((db as unknown as DbMock).transaction).mockImplementation(
        async (cb) =>
          cb(mockTx as unknown as Parameters<Parameters<typeof db.transaction>[0]>[0]),
      );

      mockTx.where.mockResolvedValueOnce([{ importBatchId: "batch-1" }]);
      mockTx.where.mockResolvedValueOnce([{ landingPageId: "lp-1" }]);
      mockTx.where.mockReturnValueOnce({
        for: vi
          .fn()
          .mockResolvedValueOnce([{ id: "tx-1", importBatchId: "batch-1" }]),
      } as unknown);
      mockTx.where.mockResolvedValueOnce([{ landingPageId: "lp-1" }]);
      mockTx.where.mockResolvedValueOnce([]); // 0 versions

      await expect(
        service.evaluateTransactionAttribution("tx-1", "IMPORT_EVALUATION"),
      ).rejects.toThrow("No version found");
    });

    it("fails on >1 versions", async () => {
      const mockTx: MockTx = {
        select: vi.fn().mockReturnThis(),
        from: vi.fn().mockReturnThis(),
        where: vi.fn(),
        execute: vi.fn(),
      };

      vi.mocked((db as unknown as DbMock).transaction).mockImplementation(
        async (cb) =>
          cb(mockTx as unknown as Parameters<Parameters<typeof db.transaction>[0]>[0]),
      );

      mockTx.where.mockResolvedValueOnce([{ importBatchId: "batch-1" }]);
      mockTx.where.mockResolvedValueOnce([{ landingPageId: "lp-1" }]);
      mockTx.where.mockReturnValueOnce({
        for: vi
          .fn()
          .mockResolvedValueOnce([{ id: "tx-1", importBatchId: "batch-1" }]),
      } as unknown);
      mockTx.where.mockResolvedValueOnce([{ landingPageId: "lp-1" }]);
      mockTx.where.mockResolvedValueOnce([{ id: "v1" }, { id: "v2" }]);

      await expect(
        service.evaluateTransactionAttribution("tx-1", "IMPORT_EVALUATION"),
      ).rejects.toThrow("Multiple versions found");
    });

    it("null -> A (ATTRIBUTED_CHANGED)", async () => {
      const mockTx: MockTx = {
        select: vi.fn().mockReturnThis(),
        from: vi.fn().mockReturnThis(),
        where: vi.fn(),
        execute: vi.fn(),
        update: vi.fn().mockReturnThis(),
        set: vi.fn().mockReturnThis(),
        insert: vi.fn().mockReturnThis(),
        values: vi.fn(),
      };

      vi.mocked((db as unknown as DbMock).transaction).mockImplementation(
        async (cb) =>
          cb(mockTx as unknown as Parameters<Parameters<typeof db.transaction>[0]>[0]),
      );

      mockTx.where.mockResolvedValueOnce([{ importBatchId: "batch-1" }]);
      mockTx.where.mockResolvedValueOnce([{ landingPageId: "lp-1" }]);
      mockTx.where.mockReturnValueOnce({
        for: vi.fn().mockResolvedValueOnce([
          {
            id: "tx-1",
            importBatchId: "batch-1",
            metaCampaignId: null,
            attributionMappingId: null,
          },
        ]),
      } as unknown);
      mockTx.where.mockResolvedValueOnce([{ landingPageId: "lp-1" }]);
      // pass immutable UTMs
      mockTx.where.mockResolvedValueOnce([{ id: "v1", rawUtmSource: "fb" }]);
      mockTx.where.mockResolvedValueOnce([
        { id: "map-A", landingPageId: "lp-1" },
      ]);

      mockEvaluateAttribution.mockReturnValueOnce({
        status: "ATTRIBUTED",
        mappingId: "map-A",
        metaCampaignId: "mc-A",
      });

      const res = await service.evaluateTransactionAttribution(
        "tx-1",
        "IMPORT_EVALUATION",
      );
      expect(res).toBe("ATTRIBUTED_CHANGED");

      expect(mockEvaluateAttribution).toHaveBeenCalledWith(
        expect.objectContaining({ rawUtmSource: "fb", landingPageId: "lp-1" }),
        expect.any(Array),
      );

      expect(mockTx.set).toHaveBeenCalledWith({
        metaCampaignId: "mc-A",
        attributionMappingId: "map-A",
      });
      expect(mockTx.values).toHaveBeenCalledWith({
        websiteTransactionId: "tx-1",
        transactionVersionId: "v1",
        fromMetaCampaignId: null,
        toMetaCampaignId: "mc-A",
        attributionMappingId: "map-A",
        trigger: "IMPORT_EVALUATION",
      });
    });

    it("A -> B (ATTRIBUTED_CHANGED)", async () => {
      const mockTx: MockTx = {
        select: vi.fn().mockReturnThis(),
        from: vi.fn().mockReturnThis(),
        where: vi.fn(),
        execute: vi.fn(),
        update: vi.fn().mockReturnThis(),
        set: vi.fn().mockReturnThis(),
        insert: vi.fn().mockReturnThis(),
        values: vi.fn(),
      };

      vi.mocked((db as unknown as DbMock).transaction).mockImplementation(
        async (cb) =>
          cb(mockTx as unknown as Parameters<Parameters<typeof db.transaction>[0]>[0]),
      );

      mockTx.where.mockResolvedValueOnce([{ importBatchId: "batch-1" }]);
      mockTx.where.mockResolvedValueOnce([{ landingPageId: "lp-1" }]);
      mockTx.where.mockReturnValueOnce({
        for: vi.fn().mockResolvedValueOnce([
          {
            id: "tx-1",
            importBatchId: "batch-1",
            metaCampaignId: "mc-A",
            attributionMappingId: "map-A",
          },
        ]),
      } as unknown);
      mockTx.where.mockResolvedValueOnce([{ landingPageId: "lp-1" }]);
      mockTx.where.mockResolvedValueOnce([{ id: "v2", rawUtmSource: "ig" }]);
      mockTx.where.mockResolvedValueOnce([
        { id: "map-B", landingPageId: "lp-1" },
      ]);

      mockEvaluateAttribution.mockReturnValueOnce({
        status: "ATTRIBUTED",
        mappingId: "map-B",
        metaCampaignId: "mc-B",
      });

      const res = await service.evaluateTransactionAttribution(
        "tx-1",
        "TRANSACTION_UPDATED",
      );
      expect(res).toBe("ATTRIBUTED_CHANGED");

      expect(mockTx.values).toHaveBeenCalledWith({
        websiteTransactionId: "tx-1",
        transactionVersionId: "v2",
        fromMetaCampaignId: "mc-A",
        toMetaCampaignId: "mc-B",
        attributionMappingId: "map-B",
        trigger: "TRANSACTION_UPDATED",
      });
    });

    it("A -> null (UNATTRIBUTED_CHANGED)", async () => {
      const mockTx: MockTx = {
        select: vi.fn().mockReturnThis(),
        from: vi.fn().mockReturnThis(),
        where: vi.fn(),
        execute: vi.fn(),
        update: vi.fn().mockReturnThis(),
        set: vi.fn().mockReturnThis(),
        insert: vi.fn().mockReturnThis(),
        values: vi.fn(),
      };

      vi.mocked((db as unknown as DbMock).transaction).mockImplementation(
        async (cb) =>
          cb(mockTx as unknown as Parameters<Parameters<typeof db.transaction>[0]>[0]),
      );

      mockTx.where.mockResolvedValueOnce([{ importBatchId: "batch-1" }]);
      mockTx.where.mockResolvedValueOnce([{ landingPageId: "lp-1" }]);
      mockTx.where.mockReturnValueOnce({
        for: vi.fn().mockResolvedValueOnce([
          {
            id: "tx-1",
            importBatchId: "batch-1",
            metaCampaignId: "mc-A",
            attributionMappingId: "map-A",
          },
        ]),
      } as unknown);
      mockTx.where.mockResolvedValueOnce([{ landingPageId: "lp-1" }]);
      mockTx.where.mockResolvedValueOnce([{ id: "v3", rawUtmSource: "" }]);
      mockTx.where.mockResolvedValueOnce([]);

      mockEvaluateAttribution.mockReturnValueOnce({
        status: "UNATTRIBUTED",
      });

      const res = await service.evaluateTransactionAttribution(
        "tx-1",
        "MANUAL_REEVALUATION",
      );
      expect(res).toBe("UNATTRIBUTED_CHANGED");

      expect(mockTx.set).toHaveBeenCalledWith({
        metaCampaignId: null,
        attributionMappingId: null,
      });

      expect(mockTx.values).toHaveBeenCalledWith({
        websiteTransactionId: "tx-1",
        transactionVersionId: "v3",
        fromMetaCampaignId: "mc-A",
        toMetaCampaignId: null,
        attributionMappingId: null,
        trigger: "MANUAL_REEVALUATION",
      });
    });

    it("null -> null (NO_CHANGE)", async () => {
      const mockTx: MockTx = {
        select: vi.fn().mockReturnThis(),
        from: vi.fn().mockReturnThis(),
        where: vi.fn(),
        execute: vi.fn(),
        update: vi.fn().mockReturnThis(),
        set: vi.fn().mockReturnThis(),
        insert: vi.fn().mockReturnThis(),
        values: vi.fn(),
      };

      vi.mocked((db as unknown as DbMock).transaction).mockImplementation(
        async (cb) =>
          cb(mockTx as unknown as Parameters<Parameters<typeof db.transaction>[0]>[0]),
      );

      mockTx.where.mockResolvedValueOnce([{ importBatchId: "batch-1" }]);
      mockTx.where.mockResolvedValueOnce([{ landingPageId: "lp-1" }]);
      mockTx.where.mockReturnValueOnce({
        for: vi.fn().mockResolvedValueOnce([
          {
            id: "tx-1",
            importBatchId: "batch-1",
            metaCampaignId: null,
            attributionMappingId: null,
          },
        ]),
      } as unknown);
      mockTx.where.mockResolvedValueOnce([{ landingPageId: "lp-1" }]);
      mockTx.where.mockResolvedValueOnce([{ id: "v4" }]);
      mockTx.where.mockResolvedValueOnce([]);

      mockEvaluateAttribution.mockReturnValueOnce({
        status: "UNATTRIBUTED",
      });

      const res = await service.evaluateTransactionAttribution(
        "tx-1",
        "IMPORT_EVALUATION",
      );
      expect(res).toBe("NO_CHANGE");
      expect(mockTx.update).not.toHaveBeenCalled();
      expect(mockTx.insert).not.toHaveBeenCalled();
    });

    it("A -> A (NO_CHANGE)", async () => {
      const mockTx: MockTx = {
        select: vi.fn().mockReturnThis(),
        from: vi.fn().mockReturnThis(),
        where: vi.fn(),
        execute: vi.fn(),
        update: vi.fn().mockReturnThis(),
        set: vi.fn().mockReturnThis(),
        insert: vi.fn().mockReturnThis(),
        values: vi.fn(),
      };

      vi.mocked((db as unknown as DbMock).transaction).mockImplementation(
        async (cb) =>
          cb(mockTx as unknown as Parameters<Parameters<typeof db.transaction>[0]>[0]),
      );

      mockTx.where.mockResolvedValueOnce([{ importBatchId: "batch-1" }]);
      mockTx.where.mockResolvedValueOnce([{ landingPageId: "lp-1" }]);
      mockTx.where.mockReturnValueOnce({
        for: vi.fn().mockResolvedValueOnce([
          {
            id: "tx-1",
            importBatchId: "batch-1",
            metaCampaignId: "mc-A",
            attributionMappingId: "map-A",
          },
        ]),
      } as unknown);
      mockTx.where.mockResolvedValueOnce([{ landingPageId: "lp-1" }]);
      mockTx.where.mockResolvedValueOnce([{ id: "v5" }]);
      mockTx.where.mockResolvedValueOnce([
        { id: "map-A", landingPageId: "lp-1" },
      ]);

      mockEvaluateAttribution.mockReturnValueOnce({
        status: "ATTRIBUTED",
        mappingId: "map-A",
        metaCampaignId: "mc-A",
      });

      const res = await service.evaluateTransactionAttribution(
        "tx-1",
        "IMPORT_EVALUATION",
      );
      expect(res).toBe("NO_CHANGE");
      expect(mockTx.update).not.toHaveBeenCalled();
      expect(mockTx.insert).not.toHaveBeenCalled();
    });

    it("rolls back on ambiguity error", async () => {
      const mockTx: MockTx = {
        select: vi.fn().mockReturnThis(),
        from: vi.fn().mockReturnThis(),
        where: vi.fn(),
        execute: vi.fn(),
      };

      vi.mocked((db as unknown as DbMock).transaction).mockImplementation(
        async (cb) =>
          cb(mockTx as unknown as Parameters<Parameters<typeof db.transaction>[0]>[0]),
      );

      mockTx.where.mockResolvedValueOnce([{ importBatchId: "batch-1" }]);
      mockTx.where.mockResolvedValueOnce([{ landingPageId: "lp-1" }]);
      mockTx.where.mockReturnValueOnce({
        for: vi
          .fn()
          .mockResolvedValueOnce([{ id: "tx-1", importBatchId: "batch-1" }]),
      } as unknown);
      mockTx.where.mockResolvedValueOnce([{ landingPageId: "lp-1" }]);
      mockTx.where.mockResolvedValueOnce([{ id: "v6" }]);
      mockTx.where.mockResolvedValueOnce([]);

      mockEvaluateAttribution.mockImplementationOnce(() => {
        throw new ApplicationError({
          code: "AMBIGUOUS_ATTRIBUTION_CONFIGURATION",
          message: "Ambiguous",
          status: 409,
        });
      });

      await expect(
        service.evaluateTransactionAttribution("tx-1", "IMPORT_EVALUATION"),
      ).rejects.toThrow("Ambiguous");
    });

    it("verifies LP persistence invariant", async () => {
      const mockTx: MockTx = {
        select: vi.fn().mockReturnThis(),
        from: vi.fn().mockReturnThis(),
        where: vi.fn(),
        execute: vi.fn(),
      };

      vi.mocked((db as unknown as DbMock).transaction).mockImplementation(
        async (cb) =>
          cb(mockTx as unknown as Parameters<Parameters<typeof db.transaction>[0]>[0]),
      );

      mockTx.where.mockResolvedValueOnce([{ importBatchId: "batch-1" }]);
      mockTx.where.mockResolvedValueOnce([{ landingPageId: "lp-1" }]);
      mockTx.where.mockReturnValueOnce({
        for: vi
          .fn()
          .mockResolvedValueOnce([{ id: "tx-1", importBatchId: "batch-1" }]),
      } as unknown);
      mockTx.where.mockResolvedValueOnce([{ landingPageId: "lp-1" }]);
      mockTx.where.mockResolvedValueOnce([{ id: "v1" }]);
      // mapping belongs to lp-2
      mockTx.where.mockResolvedValueOnce([
        { id: "map-A", landingPageId: "lp-2" },
      ]);

      mockEvaluateAttribution.mockReturnValueOnce({
        status: "ATTRIBUTED",
        mappingId: "map-A",
        metaCampaignId: "mc-A",
      });

      await expect(
        service.evaluateTransactionAttribution("tx-1", "IMPORT_EVALUATION"),
      ).rejects.toThrow(
        "Matched mapping does not belong to the authoritative Landing Page",
      );
    });
  });
});
