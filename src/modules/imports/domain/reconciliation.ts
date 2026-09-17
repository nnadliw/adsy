import type {
  CanonicalWebsiteTransaction,
  ReconciliationResult,
} from "./types";
import type { StagedWebsiteRow } from "./staging-schema";

export type ConflictReason = "EQUAL_TIMESTAMP_DIFFERENT_PAYLOAD";

export interface ReconciliationOutcome {
  sourceRowNumber: number;
  invoiceId: string;
  outcome: ReconciliationResult;
  conflictReason?: ConflictReason;
}

export interface ReconciliationBatchResult {
  version: 1;
  rows: ReconciliationOutcome[];
}

export function isCanonicalStateIdentical(
  incoming: StagedWebsiteRow,
  current: CanonicalWebsiteTransaction,
): boolean {
  if (!incoming.transactionDate) return false;
  const incomingDate = new Date(incoming.transactionDate);
  if (incomingDate.getTime() !== current.transactionDate.getTime()) {
    return false;
  }

  if (incoming.canonicalStatus !== current.status) return false;
  if (incoming.rawPaymentStatus !== current.rawPaymentStatus) return false;
  if (incoming.canonicalRevenue !== current.revenue) return false;
  if (incoming.rawUtmSource !== current.utm.source) return false;
  if (incoming.rawUtmMedium !== current.utm.medium) return false;
  if (incoming.rawUtmCampaign !== current.utm.campaign) return false;
  if (incoming.rawUtmTerm !== current.utm.term) return false;
  if (incoming.rawUtmContent !== current.utm.content) return false;
  if (incoming.rawUtmId !== current.utm.id) return false;
  if (incoming.sourceProgram !== current.sourceProgram) return false;

  return true;
}

export function determineReconciliationOutcome(
  incomingRow: StagedWebsiteRow,
  currentTx: CanonicalWebsiteTransaction | null,
  incomingSourceExportTimestamp: Date,
): { outcome: ReconciliationResult; conflictReason?: ConflictReason } {
  if (!currentTx) {
    return { outcome: "INSERTED" };
  }

  const incomingTs = incomingSourceExportTimestamp.getTime();
  const currentTs = currentTx.sourceExportTimestamp.getTime();

  if (incomingTs < currentTs) {
    return { outcome: "STALE" };
  }

  const identical = isCanonicalStateIdentical(incomingRow, currentTx);

  if (incomingTs === currentTs) {
    if (identical) {
      return { outcome: "UNCHANGED" };
    } else {
      return {
        outcome: "CONFLICT",
        conflictReason: "EQUAL_TIMESTAMP_DIFFERENT_PAYLOAD",
      };
    }
  }

  if (identical) {
    return { outcome: "UNCHANGED" };
  } else {
    return { outcome: "UPDATED" };
  }
}
