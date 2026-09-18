import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApplicationError } from "@/lib/errors";

vi.mock("@/modules/master-data/repository", () => ({
  DrizzleMasterDataRepository: class {},
}));

vi.mock("./execution-service", () => ({
  AttributionExecutionService: class {},
}));

vi.mock("./landing-page-reevaluation-repository", () => ({
  MAX_LANDING_PAGE_REEVALUATION_PAGE_SIZE: 100,
  DrizzleLandingPageReevaluationRepository: class {},
}));

import {
  DEFAULT_LANDING_PAGE_REEVALUATION_CHUNK_SIZE,
  LANDING_PAGE_REEVALUATION_ERROR_DETAIL_CAP,
  LandingPageReevaluationService,
  type LandingPageReevaluationTrigger,
} from "./landing-page-reevaluation-service";

const actor = { userId: "admin-1", role: "ADMIN" as const };
const landingPage = { id: "lp-1" };

function makeDependencies() {
  return {
    enumerationRepository: { listTransactionPage: vi.fn() },
    landingPages: { getLandingPage: vi.fn().mockResolvedValue(landingPage) },
    executor: { evaluateTransactionAttribution: vi.fn() },
    auditWriter: { recordCompletedRun: vi.fn().mockResolvedValue(undefined) },
  };
}

function createService(
  dependencies: ReturnType<typeof makeDependencies>,
  options: { chunkSize?: number; errorDetailCap?: number } = {},
) {
  return new LandingPageReevaluationService(
    dependencies.enumerationRepository,
    dependencies.landingPages as never,
    dependencies.executor as never,
    dependencies.auditWriter,
    options,
  );
}

describe("LandingPageReevaluationService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects a nonexistent Landing Page before enumeration", async () => {
    const dependencies = makeDependencies();
    dependencies.landingPages.getLandingPage.mockResolvedValueOnce(null);
    const service = createService(dependencies);

    await expect(
      service.reevaluateLandingPageAttribution(
        "missing-lp",
        "MAPPING_CREATED",
        actor,
      ),
    ).rejects.toMatchObject({
      code: "MASTER_DATA_NOT_FOUND",
      status: 404,
    } satisfies Partial<ApplicationError>);
    expect(
      dependencies.enumerationRepository.listTransactionPage,
    ).not.toHaveBeenCalled();
  });

  it("uses bounded keyset chunks and passes each enumerated batch as expectedBatchId", async () => {
    const dependencies = makeDependencies();
    dependencies.enumerationRepository.listTransactionPage
      .mockResolvedValueOnce([
        { websiteTransactionId: "tx-1", importBatchId: "batch-1" },
        { websiteTransactionId: "tx-2", importBatchId: "batch-2" },
      ])
      .mockResolvedValueOnce([
        { websiteTransactionId: "tx-3", importBatchId: "batch-3" },
      ]);
    dependencies.executor.evaluateTransactionAttribution.mockResolvedValue(
      "NO_CHANGE",
    );
    const service = createService(dependencies, { chunkSize: 2 });

    const result = await service.reevaluateLandingPageAttribution(
      "lp-1",
      "MAPPING_CREATED",
      actor,
    );

    expect(
      dependencies.enumerationRepository.listTransactionPage,
    ).toHaveBeenNthCalledWith(1, {
      landingPageId: "lp-1",
      cursor: null,
      limit: 2,
    });
    expect(
      dependencies.enumerationRepository.listTransactionPage,
    ).toHaveBeenNthCalledWith(2, {
      landingPageId: "lp-1",
      cursor: "tx-2",
      limit: 2,
    });
    expect(
      dependencies.executor.evaluateTransactionAttribution,
    ).toHaveBeenNthCalledWith(1, "tx-1", "MAPPING_CREATED", "batch-1");
    expect(
      dependencies.executor.evaluateTransactionAttribution,
    ).toHaveBeenNthCalledWith(3, "tx-3", "MAPPING_CREATED", "batch-3");
    expect(result).toMatchObject({ total: 3, processed: 3, noChange: 3 });
  });

  it("advances from the last enumerated ID after failures and terminates after a full page followed by an empty page", async () => {
    const dependencies = makeDependencies();
    dependencies.enumerationRepository.listTransactionPage
      .mockResolvedValueOnce([
        { websiteTransactionId: "tx-A", importBatchId: "batch-A" },
        { websiteTransactionId: "tx-B", importBatchId: "batch-B" },
      ])
      .mockResolvedValueOnce([]);
    dependencies.executor.evaluateTransactionAttribution.mockRejectedValue(
      new Error("evaluation failed"),
    );

    const result = await createService(dependencies, {
      chunkSize: 2,
    }).reevaluateLandingPageAttribution("lp-1", "MAPPING_UPDATED", actor);

    expect(
      dependencies.enumerationRepository.listTransactionPage,
    ).toHaveBeenNthCalledWith(2, {
      landingPageId: "lp-1",
      cursor: "tx-B",
      limit: 2,
    });
    expect(
      dependencies.enumerationRepository.listTransactionPage,
    ).toHaveBeenCalledTimes(2);
    expect(result).toMatchObject({
      total: 2,
      processed: 2,
      failed: 2,
    });
  });

  it("terminates across multiple full pages when every transaction is superseded", async () => {
    const dependencies = makeDependencies();
    dependencies.enumerationRepository.listTransactionPage
      .mockResolvedValueOnce([
        { websiteTransactionId: "tx-A", importBatchId: "batch-A" },
        { websiteTransactionId: "tx-B", importBatchId: "batch-B" },
      ])
      .mockResolvedValueOnce([
        { websiteTransactionId: "tx-C", importBatchId: "batch-C" },
        { websiteTransactionId: "tx-D", importBatchId: "batch-D" },
      ])
      .mockResolvedValueOnce([]);
    dependencies.executor.evaluateTransactionAttribution.mockResolvedValue(
      "SKIPPED_SUPERSEDED",
    );

    const result = await createService(dependencies, {
      chunkSize: 2,
    }).reevaluateLandingPageAttribution("lp-1", "MAPPING_UPDATED", actor);

    expect(
      dependencies.enumerationRepository.listTransactionPage,
    ).toHaveBeenNthCalledWith(2, {
      landingPageId: "lp-1",
      cursor: "tx-B",
      limit: 2,
    });
    expect(
      dependencies.enumerationRepository.listTransactionPage,
    ).toHaveBeenNthCalledWith(3, {
      landingPageId: "lp-1",
      cursor: "tx-D",
      limit: 2,
    });
    expect(result).toMatchObject({
      total: 4,
      processed: 4,
      skipped: 4,
      failed: 0,
    });
  });

  it("uses the conservative default chunk size and caps internal overrides", async () => {
    const defaultDependencies = makeDependencies();
    defaultDependencies.enumerationRepository.listTransactionPage.mockResolvedValueOnce(
      [],
    );
    await createService(defaultDependencies).reevaluateLandingPageAttribution(
      "lp-1",
      "MAPPING_UPDATED",
      actor,
    );
    expect(
      defaultDependencies.enumerationRepository.listTransactionPage,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        limit: DEFAULT_LANDING_PAGE_REEVALUATION_CHUNK_SIZE,
      }),
    );

    const cappedDependencies = makeDependencies();
    cappedDependencies.enumerationRepository.listTransactionPage.mockResolvedValueOnce(
      [],
    );
    await createService(cappedDependencies, {
      chunkSize: 10_000,
    }).reevaluateLandingPageAttribution("lp-1", "MAPPING_UPDATED", actor);
    expect(
      cappedDependencies.enumerationRepository.listTransactionPage,
    ).toHaveBeenCalledWith(expect.objectContaining({ limit: 100 }));
  });

  it.each([
    ["null -> A", "ATTRIBUTED_CHANGED", "changed", 1],
    ["A -> B", "ATTRIBUTED_CHANGED", "changed", 1],
    ["A -> null", "UNATTRIBUTED_CHANGED", "changed", 1],
    ["A -> A", "NO_CHANGE", "noChange", 1],
    ["null -> null", "NO_CHANGE", "noChange", 1],
    ["superseded", "SKIPPED_SUPERSEDED", "skipped", 1],
  ] as const)("counts %s as %s", async (_label, outcome, counter, count) => {
    const dependencies = makeDependencies();
    dependencies.enumerationRepository.listTransactionPage.mockResolvedValueOnce(
      [{ websiteTransactionId: "tx-1", importBatchId: "batch-1" }],
    );
    dependencies.executor.evaluateTransactionAttribution.mockResolvedValueOnce(
      outcome,
    );
    const service = createService(dependencies);

    const result = await service.reevaluateLandingPageAttribution(
      "lp-1",
      "MAPPING_UPDATED",
      actor,
    );

    expect(result[counter]).toBe(count);
    expect(result.total).toBe(1);
    expect(result.processed).toBe(1);
  });

  it("isolates failures, continues, and reports deterministic aggregate counters", async () => {
    const dependencies = makeDependencies();
    dependencies.enumerationRepository.listTransactionPage.mockResolvedValueOnce(
      [
        { websiteTransactionId: "tx-A", importBatchId: "batch-A" },
        { websiteTransactionId: "tx-B", importBatchId: "batch-B" },
        { websiteTransactionId: "tx-C", importBatchId: "batch-C" },
        { websiteTransactionId: "tx-D", importBatchId: "batch-D" },
      ],
    );
    dependencies.executor.evaluateTransactionAttribution
      .mockResolvedValueOnce("ATTRIBUTED_CHANGED")
      .mockRejectedValueOnce(
        new ApplicationError({
          code: "AMBIGUOUS_ATTRIBUTION_CONFIGURATION",
          message: "Unsafe internal detail",
        }),
      )
      .mockResolvedValueOnce("NO_CHANGE")
      .mockResolvedValueOnce("SKIPPED_SUPERSEDED");
    const service = createService(dependencies);

    const result = await service.reevaluateLandingPageAttribution(
      "lp-1",
      "MAPPING_DEACTIVATED",
      actor,
    );

    expect(result).toEqual({
      total: 4,
      processed: 4,
      changed: 1,
      noChange: 1,
      skipped: 1,
      failed: 1,
      errors: [
        {
          transactionId: "tx-B",
          error: "AMBIGUOUS_ATTRIBUTION_CONFIGURATION",
        },
      ],
    });
    expect(
      dependencies.executor.evaluateTransactionAttribution,
    ).toHaveBeenCalledTimes(4);
  });

  it("caps sanitized error details while retaining the actual failure count", async () => {
    const dependencies = makeDependencies();
    const failures = Array.from({ length: 75 }, (_, index) => ({
      websiteTransactionId: `tx-${String(index).padStart(3, "0")}`,
      importBatchId: `batch-${index}`,
    }));
    dependencies.enumerationRepository.listTransactionPage.mockResolvedValueOnce(
      failures,
    );
    dependencies.executor.evaluateTransactionAttribution.mockRejectedValue(
      new Error("secret database detail"),
    );
    const service = createService(dependencies);

    const result = await service.reevaluateLandingPageAttribution(
      "lp-1",
      "MAPPING_CREATED",
      actor,
    );

    expect(result.failed).toBe(failures.length);
    expect(result.errors).toHaveLength(
      LANDING_PAGE_REEVALUATION_ERROR_DETAIL_CAP,
    );
    expect(result.errors[0]).toEqual({
      transactionId: "tx-000",
      error: "TRANSACTION_EVALUATION_FAILED",
    });
  });

  it("is safe to rerun after convergence because every transaction still delegates to the 4.3 executor", async () => {
    const dependencies = makeDependencies();
    dependencies.enumerationRepository.listTransactionPage.mockResolvedValue([
      { websiteTransactionId: "tx-1", importBatchId: "batch-1" },
    ]);
    dependencies.executor.evaluateTransactionAttribution.mockResolvedValue(
      "NO_CHANGE",
    );
    const service = createService(dependencies);

    const first = await service.reevaluateLandingPageAttribution(
      "lp-1",
      "MAPPING_UPDATED",
      actor,
    );
    const second = await service.reevaluateLandingPageAttribution(
      "lp-1",
      "MAPPING_UPDATED",
      actor,
    );

    expect(first.changed).toBe(0);
    expect(second.changed).toBe(0);
    expect(second.noChange).toBe(1);
    expect(
      dependencies.executor.evaluateTransactionAttribution,
    ).toHaveBeenCalledTimes(2);
  });

  it.each([
    "MAPPING_CREATED",
    "MAPPING_UPDATED",
    "MAPPING_DEACTIVATED",
    "MANUAL_REEVALUATION",
  ] as const)(
    "passes the %s trigger unchanged to the executor",
    async (trigger) => {
      const dependencies = makeDependencies();
      dependencies.enumerationRepository.listTransactionPage.mockResolvedValueOnce(
        [{ websiteTransactionId: "tx-1", importBatchId: "batch-1" }],
      );
      dependencies.executor.evaluateTransactionAttribution.mockResolvedValueOnce(
        "NO_CHANGE",
      );

      await createService(dependencies).reevaluateLandingPageAttribution(
        "lp-1",
        trigger satisfies LandingPageReevaluationTrigger,
        actor,
      );

      expect(
        dependencies.executor.evaluateTransactionAttribution,
      ).toHaveBeenCalledWith("tx-1", trigger, "batch-1");
    },
  );

  it("records one best-effort operation audit without converting an audit failure into run failure", async () => {
    const dependencies = makeDependencies();
    dependencies.enumerationRepository.listTransactionPage.mockResolvedValueOnce(
      [],
    );
    dependencies.auditWriter.recordCompletedRun.mockRejectedValueOnce(
      new Error("audit unavailable"),
    );
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const result = await createService(
      dependencies,
    ).reevaluateLandingPageAttribution("lp-1", "MAPPING_CREATED", actor);

    expect(result.processed).toBe(0);
    expect(dependencies.auditWriter.recordCompletedRun).toHaveBeenCalledOnce();
    expect(consoleSpy).toHaveBeenCalledOnce();
    consoleSpy.mockRestore();
  });
});
