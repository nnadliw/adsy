"use server";

import { requirePermission } from "@/modules/auth/session";
import { ApplicationError } from "@/lib/errors";
import { AttributionExecutionService } from "@/modules/attribution/application/execution-service";
import type { AttributionBatchResult } from "@/modules/attribution/application/execution-service";

export async function runAttributionForConfirmedImportAction(
  batchId: string,
): Promise<
  | { success: true; data: AttributionBatchResult }
  | { success: false; error: string }
> {
  try {
    const session = await requirePermission("operate:imports");
    const actor = {
      userId: session.user.id,
      role: session.user.role,
    };

    const service = new AttributionExecutionService();
    const result = await service.runAttributionForConfirmedImport(
      batchId,
      actor,
    );

    return { success: true, data: result };
  } catch (err: unknown) {
    if (err instanceof ApplicationError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan sistem saat menjalankan atribusi.",
    };
  }
}
