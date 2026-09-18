"use server";

import { requireSession } from "@/modules/auth/session";
import { AttributionExecutionService } from "@/modules/attribution/application/execution-service";
import { revalidatePath } from "next/cache";

export async function runManualAttributionAction(
  websiteTransactionId: string,
): Promise<{ status: "success" | "error"; message: string }> {
  try {
    const session = await requireSession();

    if (session.user.role !== "ADMIN") {
      throw new Error("Only ADMIN users can manually trigger attribution.");
    }

    const service = new AttributionExecutionService();
    const result = await service.evaluateTransactionAttribution(
      websiteTransactionId,
      "MANUAL_REEVALUATION",
    );

    revalidatePath("/unattributed");

    if (result === "ATTRIBUTED_CHANGED") {
      return {
        status: "success",
        message: "Transaksi berhasil diatribusikan.",
      };
    } else if (result === "UNATTRIBUTED_CHANGED") {
      return {
        status: "success",
        message: "Atribusi transaksi berhasil direset.",
      };
    } else {
      return {
        status: "success",
        message: "Tidak ada perubahan atribusi yang diterapkan.",
      };
    }
  } catch (error) {
    return {
      status: "error",
      message:
        error instanceof Error
          ? error.message
          : "Terjadi kesalahan saat memproses atribusi manual.",
    };
  }
}
