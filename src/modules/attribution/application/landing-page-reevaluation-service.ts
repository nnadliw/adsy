import { ApplicationError } from "@/lib/errors";
import type { Actor } from "@/modules/master-data/domain";
import type { MasterDataRepository } from "@/modules/master-data/ports";
import { DrizzleMasterDataRepository } from "@/modules/master-data/repository";
import {
  AttributionExecutionService,
  type AttributionExecutionTrigger,
} from "./execution-service";
import {
  DrizzleLandingPageReevaluationRepository,
  MAX_LANDING_PAGE_REEVALUATION_PAGE_SIZE,
  type LandingPageReevaluationAuditWriter,
  type LandingPageTransactionEnumerationRepository,
} from "./landing-page-reevaluation-repository";

export const DEFAULT_LANDING_PAGE_REEVALUATION_CHUNK_SIZE = 100;
export const LANDING_PAGE_REEVALUATION_ERROR_DETAIL_CAP = 50;

export type LandingPageReevaluationTrigger = Extract<
  AttributionExecutionTrigger,
  | "MAPPING_CREATED"
  | "MAPPING_UPDATED"
  | "MAPPING_DEACTIVATED"
  | "MANUAL_REEVALUATION"
>;

export interface LandingPageReevaluationError {
  readonly transactionId: string;
  readonly error: string;
}

export interface LandingPageReevaluationResult {
  /** Transactions enumerated during this best-effort sweep. */
  readonly total: number;
  /** Always changed + noChange + skipped + failed. */
  readonly processed: number;
  readonly changed: number;
  readonly noChange: number;
  readonly skipped: number;
  readonly failed: number;
  readonly errors: readonly LandingPageReevaluationError[];
}

type LandingPageLookup = Pick<MasterDataRepository, "getLandingPage">;
type TransactionEvaluator = Pick<
  AttributionExecutionService,
  "evaluateTransactionAttribution"
>;

function boundedChunkSize(value: number): number {
  if (!Number.isFinite(value)) {
    return DEFAULT_LANDING_PAGE_REEVALUATION_CHUNK_SIZE;
  }

  return Math.min(
    MAX_LANDING_PAGE_REEVALUATION_PAGE_SIZE,
    Math.max(1, Math.trunc(value)),
  );
}

function sanitizedEvaluationError(error: unknown): string {
  if (error instanceof ApplicationError) return error.code;
  return "TRANSACTION_EVALUATION_FAILED";
}

export class LandingPageReevaluationService {
  private readonly chunkSize: number;

  constructor(
    private readonly enumerationRepository: LandingPageTransactionEnumerationRepository = new DrizzleLandingPageReevaluationRepository(),
    private readonly landingPages: LandingPageLookup = new DrizzleMasterDataRepository(),
    private readonly executor: TransactionEvaluator = new AttributionExecutionService(),
    private readonly auditWriter: LandingPageReevaluationAuditWriter = new DrizzleLandingPageReevaluationRepository(),
    options: { chunkSize?: number; errorDetailCap?: number } = {},
  ) {
    this.chunkSize = boundedChunkSize(
      options.chunkSize ?? DEFAULT_LANDING_PAGE_REEVALUATION_CHUNK_SIZE,
    );
    this.errorDetailCap = Math.min(
      LANDING_PAGE_REEVALUATION_ERROR_DETAIL_CAP,
      Math.max(
        0,
        Math.trunc(
          options.errorDetailCap ?? LANDING_PAGE_REEVALUATION_ERROR_DETAIL_CAP,
        ),
      ),
    );
  }

  private readonly errorDetailCap: number;

  /**
   * Performs a best-effort current Landing Page sweep, not a snapshot job.
   * Concurrent inserts can enter a later keyset page only when their IDs sort
   * after the cursor. Every evaluation uses its enumerated batch as the 4.3
   * expectedBatchId, and mapping configuration is resolved afresh under the
   * executor's per-transaction Landing Page lock. Rerun to converge after
   * concurrent imports, mapping mutations, failures, or interruption.
   */
  async reevaluateLandingPageAttribution(
    landingPageId: string,
    trigger: LandingPageReevaluationTrigger,
    actor: Actor,
  ): Promise<LandingPageReevaluationResult> {
    const landingPage = await this.landingPages.getLandingPage(landingPageId);
    if (!landingPage) {
      throw new ApplicationError({
        code: "MASTER_DATA_NOT_FOUND",
        message: "Halaman Landing tidak ditemukan.",
        status: 404,
      });
    }

    let cursor: string | null = null;
    let total = 0;
    let changed = 0;
    let noChange = 0;
    let skipped = 0;
    let failed = 0;
    const errors: LandingPageReevaluationError[] = [];

    while (true) {
      const page = await this.enumerationRepository.listTransactionPage({
        landingPageId,
        cursor,
        limit: this.chunkSize,
      });

      if (page.length === 0) break;

      for (const transaction of page) {
        total++;
        try {
          const outcome = await this.executor.evaluateTransactionAttribution(
            transaction.websiteTransactionId,
            trigger,
            transaction.importBatchId,
          );

          if (outcome === "NO_CHANGE") {
            noChange++;
          } else if (outcome === "SKIPPED_SUPERSEDED") {
            skipped++;
          } else {
            changed++;
          }
        } catch (error) {
          failed++;
          if (errors.length < this.errorDetailCap) {
            errors.push({
              transactionId: transaction.websiteTransactionId,
              error: sanitizedEvaluationError(error),
            });
          }
        }
      }

      cursor = page[page.length - 1].websiteTransactionId;
      if (page.length < this.chunkSize) break;
    }

    const result: LandingPageReevaluationResult = {
      total,
      processed: changed + noChange + skipped + failed,
      changed,
      noChange,
      skipped,
      failed,
      errors,
    };

    try {
      await this.auditWriter.recordCompletedRun({
        actorUserId: actor.userId,
        landingPageId,
        trigger,
        total,
        changed,
        noChange,
        skipped,
        failed,
      });
    } catch (error) {
      console.error(
        "Best-effort audit logging failed for Landing Page reevaluation",
        error,
      );
    }

    return result;
  }
}
