"use server";

import { revalidatePath } from "next/cache";

import { ApplicationError } from "@/lib/errors";
import { PERMISSIONS } from "@/modules/auth/permissions";
import {
  getCurrentSession,
  requirePermission,
  requireSession,
} from "@/modules/auth/session";
import type { ExactSignatureInput } from "@/modules/attribution/domain/signature";
import {
  LandingPageReevaluationService,
  type LandingPageReevaluationResult,
  type LandingPageReevaluationTrigger,
} from "@/modules/attribution/application/landing-page-reevaluation-service";
import type { EntityStatus } from "@/modules/master-data/domain";
import { AttributionMappingQueries } from "@/modules/master-data/attribution-mapping-queries";
import { DrizzleMasterDataRepository } from "@/modules/master-data/repository";
import { MasterDataService } from "@/modules/master-data/service";

// In a real app we'd inject this via DI, but for now we instantiate directly
const repository = new DrizzleMasterDataRepository();
const service = new MasterDataService(repository);
const mappingQueries = new AttributionMappingQueries();

export type LandingPageReevaluationReason =
  | "mappingCreated"
  | "mappingUpdated"
  | "mappingDeactivated"
  | "mappingReactivated"
  | "manualReevaluation";

const reevaluationTriggers: Readonly<
  Record<LandingPageReevaluationReason, LandingPageReevaluationTrigger>
> = {
  mappingCreated: "MAPPING_CREATED",
  mappingUpdated: "MAPPING_UPDATED",
  mappingDeactivated: "MAPPING_DEACTIVATED",
  mappingReactivated: "MAPPING_UPDATED",
  manualReevaluation: "MANUAL_REEVALUATION",
};

function revalidateMappingViews() {
  revalidatePath("/master/meta-campaigns");
  revalidatePath("/master/attribution-mappings");
}

export type MappingMutationActionResult =
  | {
      success: true;
      code:
        | "MAPPING_CREATED"
        | "MAPPING_UPDATED"
        | "MAPPING_DEACTIVATED"
        | "MAPPING_REACTIVATED"
        | "ALREADY_INACTIVE"
        | "ALREADY_ACTIVE";
      message: string;
    }
  | { success: false; code: string; message: string };

const mappingErrorMessages: Readonly<Record<string, string>> = {
  EMPTY_ATTRIBUTION_SIGNATURE: "Pilih minimal satu field UTM.",
  MISSING_ATTRIBUTION_SIGNATURE_VALUE:
    "Isi nilai untuk setiap field UTM yang dipilih.",
  INVALID_CAMPAIGN_COMPARISON_MODE:
    "Case-insensitive hanya dapat digunakan ketika utm_campaign dipilih.",
  ATTRIBUTION_MAPPING_OVERLAP:
    "Mapping ini tumpang tindih dengan mapping aktif lain pada Halaman Landing yang sama.",
  INACTIVE_ATTRIBUTION_TARGET_CAMPAIGN:
    "Meta Campaign tujuan tidak aktif. Aktifkan campaign terlebih dahulu.",
  META_CAMPAIGN_LANDING_PAGE_HAS_MAPPINGS:
    "Halaman Landing Meta Campaign tidak dapat diubah selama campaign masih memiliki attribution mapping.",
};

function mappingMutationFailure(
  error: unknown,
): Extract<MappingMutationActionResult, { success: false }> {
  if (error instanceof ApplicationError) {
    if (
      error.code === "MASTER_DATA_NOT_FOUND" ||
      error.code === "NOT_FOUND" ||
      error.code === "ATTRIBUTION_LP_PERSISTENCE_INVARIANT"
    ) {
      return { success: false, code: error.code, message: error.message };
    }

    const message = mappingErrorMessages[error.code];
    if (message) return { success: false, code: error.code, message };
  }

  throw error;
}

async function getMappingActor() {
  const session = await requirePermission(
    PERMISSIONS.MANAGE_ATTRIBUTION_MAPPINGS,
  );
  return { userId: session.user.id, role: session.user.role };
}

async function getActor() {
  const session = await getCurrentSession();
  if (!session?.user) {
    throw new Error("Unauthorized");
  }
  return {
    userId: session.user.id,
    role: session.user.role as "ADMIN" | "OPERATOR",
  };
}

export async function createAdAccountAction(name: string) {
  const actor = await getActor();
  await service.createAdAccount(actor, name);
  revalidatePath("/master/ad-accounts");
}

export async function updateAdAccountAction(id: string, name: string) {
  const actor = await getActor();
  await service.updateAdAccount(actor, id, name);
  revalidatePath("/master/ad-accounts");
}

export async function setAdAccountStatusAction(
  id: string,
  status: EntityStatus,
) {
  const actor = await getActor();
  await service.setAdAccountStatus(actor, id, status);
  revalidatePath("/master/ad-accounts");
}

export async function createLandingPageAction(name: string) {
  const actor = await getActor();
  await service.createLandingPage(actor, name);
  revalidatePath("/master/landing-pages");
}

export async function updateLandingPageAction(id: string, name: string) {
  const actor = await getActor();
  await service.updateLandingPage(actor, id, name);
  revalidatePath("/master/landing-pages");
}

export async function setLandingPageStatusAction(
  id: string,
  status: EntityStatus,
) {
  const actor = await getActor();
  await service.setLandingPageStatus(actor, id, status);
  revalidatePath("/master/landing-pages");
}

export async function createMetaCampaignAction(input: {
  name: string;
  adAccountId: string;
  landingPageId: string;
}) {
  const actor = await getActor();
  await service.createMetaCampaign(actor, input);
  revalidateMappingViews();
}

export async function updateMetaCampaignAction(
  id: string,
  input: { name: string; adAccountId: string; landingPageId: string },
) {
  const actor = await getActor();
  try {
    await service.updateMetaCampaign(actor, id, input);
    revalidateMappingViews();
    return { success: true as const };
  } catch (error) {
    if (
      error instanceof ApplicationError &&
      error.code === "META_CAMPAIGN_LANDING_PAGE_HAS_MAPPINGS"
    ) {
      return {
        success: false as const,
        code: error.code,
        message:
          "Halaman Landing Meta Campaign tidak dapat diubah selama campaign masih memiliki attribution mapping.",
      };
    }
    throw error;
  }
}

export async function setMetaCampaignStatusAction(
  id: string,
  status: EntityStatus,
) {
  const actor = await getActor();
  await service.setMetaCampaignStatus(actor, id, status);
  revalidateMappingViews();
}

export async function createAttributionMappingAction(input: {
  metaCampaignId: string;
  signature: ExactSignatureInput;
}): Promise<MappingMutationActionResult> {
  const actor = await getMappingActor();
  try {
    await service.createAttributionMapping(actor, {
      metaCampaignId: input.metaCampaignId,
      signature: input.signature,
    });
    revalidateMappingViews();
    return {
      success: true,
      code: "MAPPING_CREATED",
      message: "Mapping berhasil dibuat. Data lama belum dievaluasi ulang.",
    };
  } catch (error) {
    return mappingMutationFailure(error);
  }
}

export async function updateAttributionMappingAction(
  id: string,
  signature: ExactSignatureInput,
): Promise<MappingMutationActionResult> {
  const actor = await getMappingActor();
  try {
    await service.updateAttributionMapping(actor, id, signature);
    revalidateMappingViews();
    return {
      success: true,
      code: "MAPPING_UPDATED",
      message: "Mapping berhasil diperbarui. Data lama belum dievaluasi ulang.",
    };
  } catch (error) {
    return mappingMutationFailure(error);
  }
}

export async function deactivateAttributionMappingAction(
  id: string,
): Promise<MappingMutationActionResult> {
  const actor = await getMappingActor();
  try {
    const result = await service.deactivateAttributionMapping(actor, id);
    revalidateMappingViews();
    if (result.outcome === "ALREADY_INACTIVE") {
      return {
        success: true,
        code: "ALREADY_INACTIVE",
        message: "Mapping sudah nonaktif. Tidak ada perubahan.",
      };
    }
    return {
      success: true,
      code: "MAPPING_DEACTIVATED",
      message:
        "Mapping berhasil dinonaktifkan. Data lama belum dievaluasi ulang.",
    };
  } catch (error) {
    return mappingMutationFailure(error);
  }
}

export async function reactivateAttributionMappingAction(
  id: string,
): Promise<MappingMutationActionResult> {
  const actor = await getMappingActor();
  try {
    const result = await service.reactivateAttributionMapping(actor, id);
    revalidateMappingViews();
    if (result.outcome === "ALREADY_ACTIVE") {
      return {
        success: true,
        code: "ALREADY_ACTIVE",
        message: "Mapping sudah aktif. Tidak ada perubahan.",
      };
    }
    return {
      success: true,
      code: "MAPPING_REACTIVATED",
      message:
        "Mapping berhasil diaktifkan kembali. Data lama belum dievaluasi ulang.",
    };
  } catch (error) {
    return mappingMutationFailure(error);
  }
}

export async function runLandingPageReevaluationAction(input: {
  landingPageId: string;
  reason: LandingPageReevaluationReason;
}): Promise<
  | { success: true; data: LandingPageReevaluationResult }
  | { success: false; code: string; message: string }
> {
  const actor = await getMappingActor();
  const trigger = reevaluationTriggers[input?.reason];

  if (
    !input ||
    typeof input.landingPageId !== "string" ||
    input.landingPageId.length === 0 ||
    !trigger
  ) {
    return {
      success: false,
      code: "INVALID_REEVALUATION_REQUEST",
      message: "Permintaan evaluasi ulang tidak valid.",
    };
  }

  try {
    const reevaluationService = new LandingPageReevaluationService();
    const data = await reevaluationService.reevaluateLandingPageAttribution(
      input.landingPageId,
      trigger,
      actor,
    );
    return { success: true, data };
  } catch (error) {
    if (error instanceof ApplicationError) {
      return {
        success: false,
        code: error.code,
        message: error.message,
      };
    }
    throw error;
  }
}

export async function listAdAccounts() {
  return repository.listAdAccounts();
}

export async function listLandingPages() {
  return repository.listLandingPages();
}

export async function listMetaCampaigns() {
  return repository.listMetaCampaigns();
}

export async function getMetaCampaign(id: string) {
  return repository.getMetaCampaign(id);
}

export async function listAttributionMappings(metaCampaignId: string) {
  await requireSession();
  return repository.listAttributionMappings(metaCampaignId);
}

export async function listActiveMetaCampaignOptionsForLandingPageAction(
  landingPageId: string,
) {
  await requirePermission(PERMISSIONS.MANAGE_ATTRIBUTION_MAPPINGS);
  if (!landingPageId) return [];
  return mappingQueries.listActiveCampaignOptions(landingPageId);
}
