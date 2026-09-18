import { ApplicationError } from "@/lib/errors";
import {
  buildExactSignature,
  type ExactSignatureInput,
} from "@/modules/attribution/domain/signature";
import type { Actor, EntityStatus } from "@/modules/master-data/domain";
import type {
  AuditWrite,
  MasterDataRepository,
} from "@/modules/master-data/ports";
import { assertPermission, PERMISSIONS } from "@/modules/auth/permissions";

function normalizedName(value: string): string {
  const name = value.trim();

  if (name.length < 2 || name.length > 160) {
    throw new ApplicationError({
      code: "INVALID_MASTER_DATA_NAME",
      message: "Nama wajib terdiri dari 2 sampai 160 karakter.",
    });
  }

  return name;
}

function entityNotFound(entity: string): ApplicationError {
  return new ApplicationError({
    code: "MASTER_DATA_NOT_FOUND",
    message: `${entity} tidak ditemukan.`,
    status: 404,
  });
}

function duplicateName(entity: string): ApplicationError {
  return new ApplicationError({
    code: "DUPLICATE_MASTER_DATA_NAME",
    message: `${entity} dengan nama tersebut sudah ada.`,
    status: 409,
  });
}

function inactiveAttributionTarget(): ApplicationError {
  return new ApplicationError({
    code: "INACTIVE_ATTRIBUTION_TARGET_CAMPAIGN",
    message:
      "Meta Campaign tujuan tidak aktif. Aktifkan campaign terlebih dahulu.",
    status: 409,
  });
}

function campaignLandingPageHasMappings(): ApplicationError {
  return new ApplicationError({
    code: "META_CAMPAIGN_LANDING_PAGE_HAS_MAPPINGS",
    message:
      "Halaman Landing Meta Campaign tidak dapat diubah selama campaign masih memiliki attribution mapping.",
    status: 409,
  });
}

function audit(
  actor: Actor,
  action: string,
  entityType: string,
  metadata?: Readonly<Record<string, unknown>>,
): AuditWrite {
  return { actorUserId: actor.userId, action, entityType, metadata };
}

export class MasterDataService {
  constructor(private readonly repository: MasterDataRepository) {}

  private requireMasterDataAdmin(actor: Actor): void {
    assertPermission(actor.role, PERMISSIONS.MANAGE_MASTER_DATA);
  }

  private requireMappingAdmin(actor: Actor): void {
    assertPermission(actor.role, PERMISSIONS.MANAGE_ATTRIBUTION_MAPPINGS);
  }

  async createAdAccount(actor: Actor, nameInput: string) {
    this.requireMasterDataAdmin(actor);
    const name = normalizedName(nameInput);

    if (await this.repository.findAdAccountByName(name)) {
      throw duplicateName("Ad Account");
    }

    return this.repository.createAdAccount(
      name,
      audit(actor, "ad_account.create", "ad_account", { name }),
    );
  }

  async updateAdAccount(actor: Actor, id: string, nameInput: string) {
    this.requireMasterDataAdmin(actor);
    const current = await this.repository.getAdAccount(id);
    if (!current) throw entityNotFound("Ad Account");

    const name = normalizedName(nameInput);
    if (await this.repository.findAdAccountByName(name, id)) {
      throw duplicateName("Ad Account");
    }

    return this.repository.updateAdAccount(
      id,
      name,
      audit(actor, "ad_account.update", "ad_account", {
        before: { name: current.name },
        after: { name },
      }),
    );
  }

  async setAdAccountStatus(actor: Actor, id: string, status: EntityStatus) {
    this.requireMasterDataAdmin(actor);
    const current = await this.repository.getAdAccount(id);
    if (!current) throw entityNotFound("Ad Account");

    const verb = status === "ACTIVE" ? "activate" : "deactivate";
    return this.repository.setAdAccountStatus(
      id,
      status,
      audit(actor, `ad_account.${verb}`, "ad_account", {
        before: { status: current.status },
        after: { status },
      }),
    );
  }

  async createLandingPage(actor: Actor, nameInput: string) {
    this.requireMasterDataAdmin(actor);
    const name = normalizedName(nameInput);
    if (await this.repository.findLandingPageByName(name)) {
      throw duplicateName("Landing Page");
    }

    return this.repository.createLandingPage(
      name,
      audit(actor, "landing_page.create", "landing_page", { name }),
    );
  }

  async updateLandingPage(actor: Actor, id: string, nameInput: string) {
    this.requireMasterDataAdmin(actor);
    const current = await this.repository.getLandingPage(id);
    if (!current) throw entityNotFound("Landing Page");

    const name = normalizedName(nameInput);
    if (await this.repository.findLandingPageByName(name, id)) {
      throw duplicateName("Landing Page");
    }

    return this.repository.updateLandingPage(
      id,
      name,
      audit(actor, "landing_page.update", "landing_page", {
        before: { name: current.name },
        after: { name },
      }),
    );
  }

  async setLandingPageStatus(actor: Actor, id: string, status: EntityStatus) {
    this.requireMasterDataAdmin(actor);
    const current = await this.repository.getLandingPage(id);
    if (!current) throw entityNotFound("Landing Page");

    const verb = status === "ACTIVE" ? "activate" : "deactivate";
    return this.repository.setLandingPageStatus(
      id,
      status,
      audit(actor, `landing_page.${verb}`, "landing_page", {
        before: { status: current.status },
        after: { status },
      }),
    );
  }

  async createMetaCampaign(
    actor: Actor,
    input: { name: string; adAccountId: string; landingPageId: string },
  ) {
    this.requireMasterDataAdmin(actor);
    const name = normalizedName(input.name);
    await this.validateCampaignRelations(
      input.adAccountId,
      input.landingPageId,
    );

    if (await this.repository.findMetaCampaignByName(input.adAccountId, name)) {
      throw duplicateName("Meta Campaign pada Ad Account ini");
    }

    return this.repository.createMetaCampaign(
      { ...input, name },
      audit(actor, "meta_campaign.create", "meta_campaign", { ...input, name }),
    );
  }

  async updateMetaCampaign(
    actor: Actor,
    id: string,
    input: { name: string; adAccountId: string; landingPageId: string },
  ) {
    this.requireMasterDataAdmin(actor);
    const current = await this.repository.getMetaCampaign(id);
    if (!current) throw entityNotFound("Meta Campaign");

    if (
      current.landingPageId !== input.landingPageId &&
      (await this.repository.hasAttributionMappingsForMetaCampaign(id))
    ) {
      throw campaignLandingPageHasMappings();
    }

    const name = normalizedName(input.name);
    await this.validateCampaignRelations(
      input.adAccountId,
      input.landingPageId,
    );

    if (
      await this.repository.findMetaCampaignByName(input.adAccountId, name, id)
    ) {
      throw duplicateName("Meta Campaign pada Ad Account ini");
    }

    const after = { ...input, name };
    return this.repository.updateMetaCampaign(
      id,
      after,
      audit(actor, "meta_campaign.update", "meta_campaign", {
        before: {
          name: current.name,
          adAccountId: current.adAccountId,
          landingPageId: current.landingPageId,
        },
        after,
      }),
    );
  }

  async setMetaCampaignStatus(actor: Actor, id: string, status: EntityStatus) {
    this.requireMasterDataAdmin(actor);
    const current = await this.repository.getMetaCampaign(id);
    if (!current) throw entityNotFound("Meta Campaign");

    const verb = status === "ACTIVE" ? "activate" : "deactivate";
    return this.repository.setMetaCampaignStatus(
      id,
      status,
      audit(actor, `meta_campaign.${verb}`, "meta_campaign", {
        before: { status: current.status },
        after: { status },
      }),
    );
  }

  async createAttributionMapping(
    actor: Actor,
    input: {
      metaCampaignId: string;
      signature: ExactSignatureInput;
    },
  ) {
    this.requireMappingAdmin(actor);
    const campaign = await this.repository.getMetaCampaign(
      input.metaCampaignId,
    );
    if (!campaign) {
      throw entityNotFound("Meta Campaign");
    }
    if (campaign.status !== "ACTIVE") throw inactiveAttributionTarget();

    const signature = buildExactSignature(input.signature);

    return this.repository.createAttributionMapping(
      input.metaCampaignId,
      signature,
      audit(actor, "attribution_mapping.create", "attribution_mapping", {
        metaCampaignId: input.metaCampaignId,
        signatureFields: signature.fields,
        signatureHash: signature.hash,
        status: "ACTIVE",
      }),
    );
  }

  async updateAttributionMapping(
    actor: Actor,
    id: string,
    signatureInput: ExactSignatureInput,
  ) {
    this.requireMappingAdmin(actor);
    const current = await this.repository.getAttributionMapping(id);
    if (!current) throw entityNotFound("Attribution Mapping");

    const signature = buildExactSignature(signatureInput);

    return this.repository.updateAttributionMapping(
      id,
      signature,
      audit(actor, "attribution_mapping.update", "attribution_mapping", {
        before: {
          signatureFields: current.signature.fields,
          signatureHash: current.signature.hash,
        },
        after: {
          signatureFields: signature.fields,
          signatureHash: signature.hash,
        },
      }),
    );
  }

  async deactivateAttributionMapping(actor: Actor, id: string) {
    this.requireMappingAdmin(actor);
    const current = await this.repository.getAttributionMapping(id);
    if (!current) throw entityNotFound("Attribution Mapping");

    return this.repository.deactivateAttributionMapping(
      id,
      audit(actor, "attribution_mapping.deactivate", "attribution_mapping", {
        before: { status: current.status },
        after: { status: "INACTIVE" },
      }),
    );
  }

  async reactivateAttributionMapping(actor: Actor, id: string) {
    this.requireMappingAdmin(actor);
    const current = await this.repository.getAttributionMapping(id);
    if (!current) throw entityNotFound("Attribution Mapping");

    if (current.status !== "ACTIVE") {
      const campaign = await this.repository.getMetaCampaign(
        current.metaCampaignId,
      );
      if (!campaign) throw entityNotFound("Meta Campaign");
      if (campaign.status !== "ACTIVE") throw inactiveAttributionTarget();
    }

    return this.repository.reactivateAttributionMapping(
      id,
      audit(actor, "attribution_mapping.activate", "attribution_mapping", {
        before: { status: current.status },
        after: { status: "ACTIVE" },
      }),
    );
  }

  private async validateCampaignRelations(
    adAccountId: string,
    landingPageId: string,
  ) {
    if (!(await this.repository.getAdAccount(adAccountId))) {
      throw entityNotFound("Ad Account");
    }
    if (!(await this.repository.getLandingPage(landingPageId))) {
      throw entityNotFound("Landing Page");
    }
  }
}
