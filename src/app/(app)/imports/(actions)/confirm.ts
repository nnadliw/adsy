"use server";

import { ConfirmWebsiteImportService } from "@/modules/imports/application/confirm-service";
import { AttributionExecutionService } from "@/modules/attribution/application/execution-service";
import { getCurrentSession } from "@/modules/auth/session";
import { revalidatePath } from "next/cache";

export type ConfirmActionSuccessResult = {
  status: "SUCCESS";
  attributionState: "COMPLETE" | "INCOMPLETE";
  stats?: {
    processed: number;
    changed: number;
    noChange: number;
    skipped: number;
    failed: number;
  };
};

export async function confirmWebsiteImportAction(batchId: string): Promise<string | ConfirmActionSuccessResult> {
  const session = await getCurrentSession();
  if (
    !session ||
    (session.user.role !== "ADMIN" && session.user.role !== "OPERATOR")
  ) {
    throw new Error("Unauthorized access");
  }

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(batchId)) {
    throw new Error("Invalid batch ID");
  }

  const confirmService = new ConfirmWebsiteImportService();
  const confirmResult = await confirmService.confirmBatch(batchId, session.user.id);

  if (confirmResult !== "SUCCESS") {
    return confirmResult;
  }

  const attributionService = new AttributionExecutionService();
  const actor = { userId: session.user.id, role: session.user.role as "ADMIN" | "OPERATOR" };

  let attributionState: "COMPLETE" | "INCOMPLETE" = "COMPLETE";
  let stats;

  try {
    const attributionResult = await attributionService.runAttributionForConfirmedImport(batchId, actor);
    stats = {
      processed: attributionResult.processed,
      changed: attributionResult.changed,
      noChange: attributionResult.noChange,
      skipped: attributionResult.skipped,
      failed: attributionResult.failed,
    };
    if (attributionResult.failed > 0) {
      attributionState = "INCOMPLETE";
    }
  } catch (err) {
    console.error("Post-confirm attribution failed:", err);
    attributionState = "INCOMPLETE";
  }

  revalidatePath(`/imports/${batchId}`);
  return { status: "SUCCESS", attributionState, stats };
}
