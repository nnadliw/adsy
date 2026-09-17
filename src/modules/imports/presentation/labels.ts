export type LifecycleStatus = "PENDING_REVIEW" | "CONFIRMED" | "ABORTED";
export type OutcomeStatus =
  "INSERTED" | "UPDATED" | "UNCHANGED" | "STALE" | "CONFLICT";

export function assertNever(value: never): never {
  throw new Error(`Unexpected value: ${String(value)}`);
}

export function getLifecycleLabel(status: LifecycleStatus): string {
  switch (status) {
    case "PENDING_REVIEW":
      return "Menunggu Konfirmasi";
    case "CONFIRMED":
      return "Selesai";
    case "ABORTED":
      return "Dibatalkan";
    default:
      return assertNever(status);
  }
}

export function getOutcomeLabel(outcome: OutcomeStatus): string {
  switch (outcome) {
    case "INSERTED":
      return "Data Baru";
    case "UPDATED":
      return "Diperbarui";
    case "UNCHANGED":
      return "Tidak Ada Perubahan";
    case "STALE":
      return "Data Usang";
    case "CONFLICT":
      return "Konflik Data";
    default:
      return assertNever(outcome);
  }
}
