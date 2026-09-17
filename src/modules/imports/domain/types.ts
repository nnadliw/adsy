import type { Money } from "@/lib/money";

export type ImportBatchStatus = "PENDING_REVIEW" | "CONFIRMED" | "ABORTED";
export type WebsiteTransactionStatus = "SUCCESS" | "WAITING";

export type ReconciliationResult =
  "INSERTED" | "UPDATED" | "UNCHANGED" | "STALE" | "CONFLICT";

export interface RawUtmData {
  readonly source: string | null;
  readonly medium: string | null;
  readonly campaign: string | null;
  readonly term: string | null;
  readonly content: string | null;
  readonly id: string | null;
}

export interface CanonicalWebsiteTransaction {
  readonly invoiceId: string;
  readonly transactionDate: Date;
  readonly status: WebsiteTransactionStatus;
  readonly rawPaymentStatus: string;
  readonly revenue: Money;
  readonly utm: RawUtmData;
  readonly sourceProgram: string | null;
  readonly sourceRowNumber: number;
  readonly sourceExportTimestamp: Date;
  readonly importBatchId: string;
}

export interface ImportBatchCounters {
  readonly totalRows: number;
  readonly validCount: number;
  readonly rejectedCount: number;
  readonly insertedCount: number;
  readonly updatedCount: number;
  readonly unchangedCount: number;
  readonly staleCount: number;
  readonly conflictCount: number;
}
