"use server";

import { revalidatePath } from "next/cache";

import { getCurrentSession } from "@/modules/auth/session";
import type { ExactSignatureInput } from "@/modules/attribution/domain/signature";
import type { EntityStatus } from "@/modules/master-data/domain";
import { DrizzleMasterDataRepository } from "@/modules/master-data/repository";
import { MasterDataService } from "@/modules/master-data/service";

// In a real app we'd inject this via DI, but for now we instantiate directly
const repository = new DrizzleMasterDataRepository();
const service = new MasterDataService(repository);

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
  revalidatePath("/master/meta-campaigns");
}

export async function updateMetaCampaignAction(
  id: string,
  input: { name: string; adAccountId: string; landingPageId: string },
) {
  const actor = await getActor();
  await service.updateMetaCampaign(actor, id, input);
  revalidatePath("/master/meta-campaigns");
}

export async function setMetaCampaignStatusAction(
  id: string,
  status: EntityStatus,
) {
  const actor = await getActor();
  await service.setMetaCampaignStatus(actor, id, status);
  revalidatePath("/master/meta-campaigns");
}

export async function createAttributionMappingAction(input: {
  metaCampaignId: string;
  signature: ExactSignatureInput;
  status: EntityStatus;
}) {
  const actor = await getActor();
  await service.createAttributionMapping(actor, input);
  revalidatePath(`/master/meta-campaigns`);
}

export async function updateAttributionMappingAction(
  id: string,
  signature: ExactSignatureInput,
) {
  const actor = await getActor();
  await service.updateAttributionMapping(actor, id, signature);
  revalidatePath(`/master/meta-campaigns`);
}

export async function setAttributionMappingStatusAction(
  id: string,
  status: EntityStatus,
) {
  const actor = await getActor();
  await service.setAttributionMappingStatus(actor, id, status);
  revalidatePath(`/master/meta-campaigns`);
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
  return repository.listAttributionMappings(metaCampaignId);
}
