import { beforeEach, describe, expect, it, vi } from "vitest";

import { buildExactSignature } from "@/modules/attribution/domain/signature";

const dbMock = vi.hoisted(() => ({
  transaction: vi.fn(),
}));

vi.mock("@/db/client", () => ({ db: dbMock }));

import { DrizzleMasterDataRepository } from "./repository";

const now = new Date("2026-09-18T00:00:00.000Z");
const signature = buildExactSignature({
  fields: ["utm_source"],
  values: { utm_source: "facebook" },
  utmCampaignCaseInsensitive: false,
});

function mappingRow(status: "ACTIVE" | "INACTIVE") {
  return {
    id: "mapping-1",
    metaCampaignId: "campaign-1",
    landingPageId: "landing-page-1",
    signatureFields: signature.fields,
    rawSignature: signature.raw,
    normalizedSignature: signature.normalized,
    signatureHash: signature.hash,
    normalizationVersion: signature.normalizationVersion,
    utmCampaignCaseInsensitive: signature.utmCampaignCaseInsensitive,
    status,
    createdBy: "admin-1",
    updatedBy: "admin-1",
    createdAt: now,
    updatedAt: now,
  };
}

function transactionHarness(
  plans: Array<{
    label: string;
    rows: unknown[];
  }>,
  returnedMapping = mappingRow("ACTIVE"),
) {
  const events: string[] = [];

  const tx = {
    select: vi.fn(() => {
      const plan = plans.shift();
      if (!plan) throw new Error("Unexpected select");
      const builder: Record<string, unknown> = {};
      builder.from = vi.fn(() => builder);
      builder.where = vi.fn(() => builder);
      builder.limit = vi.fn(() => builder);
      builder.for = vi.fn((mode: string) => {
        events.push(`${plan.label}:for:${mode}`);
        return Promise.resolve(plan.rows);
      });
      builder.then = (
        resolve: (value: unknown[]) => unknown,
        reject: (reason: unknown) => unknown,
      ) => {
        events.push(`${plan.label}:read`);
        return Promise.resolve(plan.rows).then(resolve, reject);
      };
      return builder;
    }),
    execute: vi.fn(async () => {
      events.push("landing-page-lock");
    }),
    update: vi.fn(() => {
      const builder = {
        set: vi.fn(() => builder),
        where: vi.fn(() => builder),
        returning: vi.fn(async () => {
          events.push("mapping-update");
          return [returnedMapping];
        }),
      };
      return builder;
    }),
    insert: vi.fn(() => ({
      values: vi.fn(async () => {
        events.push("audit-insert");
      }),
    })),
  };

  dbMock.transaction.mockImplementationOnce(
    async (callback: (transaction: typeof tx) => unknown) => callback(tx),
  );

  return { events, tx };
}

const audit = {
  actorUserId: "admin-1",
  action: "attribution_mapping.update",
  entityType: "attribution_mapping",
};

describe("DrizzleMasterDataRepository mapping lock order", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates ACTIVE with the campaign-derived LP after campaign and LP serialization", async () => {
    const events: string[] = [];
    let insertedValues: Record<string, unknown> | undefined;
    const plans = [
      {
        label: "target-campaign",
        rows: [{ landingPageId: "landing-page-1", status: "ACTIVE" }],
      },
      { label: "active-mappings", rows: [] },
    ];
    const tx = {
      select: vi.fn(() => {
        const plan = plans.shift();
        if (!plan) throw new Error("Unexpected select");
        const builder: Record<string, unknown> = {};
        builder.from = vi.fn(() => builder);
        builder.where = vi.fn(() => builder);
        builder.for = vi.fn((mode: string) => {
          events.push(`${plan.label}:for:${mode}`);
          return Promise.resolve(plan.rows);
        });
        builder.then = (
          resolve: (value: unknown[]) => unknown,
          reject: (reason: unknown) => unknown,
        ) => {
          events.push(`${plan.label}:read`);
          return Promise.resolve(plan.rows).then(resolve, reject);
        };
        return builder;
      }),
      execute: vi.fn(async () => {
        events.push("landing-page-lock");
      }),
      insert: vi
        .fn()
        .mockImplementationOnce(() => {
          const builder = {
            values: vi.fn((values: Record<string, unknown>) => {
              insertedValues = values;
              return builder;
            }),
            returning: vi.fn(async () => {
              events.push("mapping-insert");
              return [mappingRow("ACTIVE")];
            }),
          };
          return builder;
        })
        .mockImplementationOnce(() => ({
          values: vi.fn(async () => {
            events.push("audit-insert");
          }),
        })),
    };
    dbMock.transaction.mockImplementationOnce(
      async (callback: (transaction: typeof tx) => unknown) => callback(tx),
    );

    await new DrizzleMasterDataRepository().createAttributionMapping(
      "campaign-1",
      signature,
      { ...audit, action: "attribution_mapping.create" },
    );

    expect(events).toEqual([
      "target-campaign:for:share",
      "landing-page-lock",
      "active-mappings:read",
      "mapping-insert",
      "audit-insert",
    ]);
    expect(insertedValues).toMatchObject({
      status: "ACTIVE",
      landingPageId: "landing-page-1",
      metaCampaignId: "campaign-1",
    });
  });

  it("locks the mapping row before LP serialization and fresh overlap validation for ACTIVE update", async () => {
    const { events } = transactionHarness([
      {
        label: "mapping-row",
        rows: [{ landingPageId: "landing-page-1", status: "ACTIVE" }],
      },
      { label: "active-mappings", rows: [] },
    ]);

    await new DrizzleMasterDataRepository().updateAttributionMapping(
      "mapping-1",
      signature,
      audit,
    );

    expect(events).toEqual([
      "mapping-row:for:update",
      "landing-page-lock",
      "active-mappings:read",
      "mapping-update",
      "audit-insert",
    ]);
  });

  it("locks an INACTIVE mapping row while allowing its signature edit without overlap validation", async () => {
    const { events, tx } = transactionHarness([
      {
        label: "mapping-row",
        rows: [{ landingPageId: "landing-page-1", status: "INACTIVE" }],
      },
    ]);

    await new DrizzleMasterDataRepository().updateAttributionMapping(
      "mapping-1",
      signature,
      audit,
    );

    expect(events).toEqual([
      "mapping-row:for:update",
      "mapping-update",
      "audit-insert",
    ]);
    expect(tx.execute).not.toHaveBeenCalled();
  });

  it("uses the same mapping row lock before campaign and LP locks for reactivation", async () => {
    const { events } = transactionHarness([
      { label: "mapping-row", rows: [mappingRow("INACTIVE")] },
      {
        label: "target-campaign",
        rows: [{ landingPageId: "landing-page-1", status: "ACTIVE" }],
      },
      { label: "active-mappings", rows: [] },
    ]);

    await new DrizzleMasterDataRepository().reactivateAttributionMapping(
      "mapping-1",
      { ...audit, action: "attribution_mapping.activate" },
    );

    expect(events).toEqual([
      "mapping-row:for:update",
      "target-campaign:for:share",
      "landing-page-lock",
      "active-mappings:read",
      "mapping-update",
      "audit-insert",
    ]);
  });

  it("serializes both sides of the inactive-edit/reactivation race on the mapping row", async () => {
    const edit = transactionHarness([
      {
        label: "edit-mapping-row",
        rows: [{ landingPageId: "landing-page-1", status: "INACTIVE" }],
      },
    ]);
    await new DrizzleMasterDataRepository().updateAttributionMapping(
      "mapping-1",
      signature,
      audit,
    );

    const activation = transactionHarness([
      { label: "activate-mapping-row", rows: [mappingRow("INACTIVE")] },
      {
        label: "target-campaign",
        rows: [{ landingPageId: "landing-page-1", status: "ACTIVE" }],
      },
      { label: "active-mappings", rows: [] },
    ]);
    await new DrizzleMasterDataRepository().reactivateAttributionMapping(
      "mapping-1",
      { ...audit, action: "attribution_mapping.activate" },
    );

    expect(edit.events[0]).toBe("edit-mapping-row:for:update");
    expect(activation.events[0]).toBe("activate-mapping-row:for:update");
  });

  it("does not rewrite or audit lifecycle no-ops", async () => {
    const deactivation = transactionHarness([
      { label: "mapping-row", rows: [mappingRow("INACTIVE")] },
    ]);
    await expect(
      new DrizzleMasterDataRepository().deactivateAttributionMapping(
        "mapping-1",
        { ...audit, action: "attribution_mapping.deactivate" },
      ),
    ).resolves.toMatchObject({ outcome: "ALREADY_INACTIVE" });
    expect(deactivation.tx.update).not.toHaveBeenCalled();
    expect(deactivation.tx.insert).not.toHaveBeenCalled();

    const activation = transactionHarness([
      { label: "mapping-row", rows: [mappingRow("ACTIVE")] },
    ]);
    await expect(
      new DrizzleMasterDataRepository().reactivateAttributionMapping(
        "mapping-1",
        { ...audit, action: "attribution_mapping.activate" },
      ),
    ).resolves.toMatchObject({ outcome: "ALREADY_ACTIVE" });
    expect(activation.tx.update).not.toHaveBeenCalled();
    expect(activation.tx.insert).not.toHaveBeenCalled();
  });

  it("exposes no hard-delete mapping method", () => {
    const methods = Object.getOwnPropertyNames(
      DrizzleMasterDataRepository.prototype,
    );
    expect(methods).not.toContain("deleteAttributionMapping");
    expect(methods).not.toContain("removeAttributionMapping");
  });
});
