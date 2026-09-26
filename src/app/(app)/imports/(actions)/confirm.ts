"use server";

import { ConfirmWebsiteImportService } from "@/modules/imports/application/confirm-service";
import { getCurrentSession } from "@/modules/auth/session";
import { revalidatePath } from "next/cache";

export async function confirmWebsiteImportAction(batchId: string) {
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

  const service = new ConfirmWebsiteImportService();
  const result = await service.confirmBatch(batchId, session.user.id);

  revalidatePath(`/imports/${batchId}`);
  return result;
}
