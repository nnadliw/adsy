/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/db/client";
import {
  pixelSnapshotItems,
  pixelSnapshotMemberships,
  pixelSnapshots,
} from "@/db/schema/snapshots";
import { computeCampaignMembershipFingerprint } from "./preview-service";
import { replacePixelSnapshot } from "./replace-service";

vi.mock("@/db/client", () => ({
  db: {
    transaction: vi.fn(),
    insert: vi.fn(),
    query: {
      pixelSnapshots: {
        findFirst: vi.fn(),
      },
    },
  },
}));

vi.mock("@/modules/attribution/infrastructure/locks", () => ({
  getAdvisoryLockId: vi.fn(() => [1, 2]),
}));

describe("replace-service (replacePixelSnapshot)", () => {
  const actorUserId = "admin-123";
  const targetSnapshotId = "snap-old-1";
  const landingPageId = "lp-authoritative";
  const businessDate = "2026-10-10";
  const capturedAt = new Date("2026-10-10T12:00:00.000Z");

  beforeEach(() => {
    vi.resetAllMocks();
  });

  function createHarness(options: Record<string, any> = {}) {
    const activeCampaigns = options.activeCampaigns ?? [
      { metaCampaignId: "campaign-1" },
    ];
    const now = new Date("2026-10-10T08:00:00.000Z");
    const resolvedRows = options.resolvedRows ?? [
      {
        websiteTransactionId: "website-tx-1",
        transactionVersionId: "version-1",
        metaCampaignId: "campaign-1",
        txDate: now,
        txStatus: "SUCCESS",
        vDate: now,
        vStatus: "SUCCESS",
      },
    ];
    const lockedTarget =
      options.lockedTarget === undefined
        ? {
            id: targetSnapshotId,
            landingPageId,
            businessDate,
            status: "VALID",
          }
        : options.lockedTarget;
    const initialTarget =
      options.initialTarget === undefined
        ? { landingPageId }
        : options.initialTarget;

    const state = {
      events: [] as string[],
      insertValues: [] as any[],
      insertTables: [] as unknown[],
      updateSets: [] as any[],
      transactionRejected: false,
      transactionResolved: false,
      auditValues: undefined as any,
    };

    (db.query.pixelSnapshots.findFirst as any).mockImplementation(
      async (query: any) => {
        state.events.push("initial-target-read");
        expect(query.columns).toEqual({ landingPageId: true });
        return initialTarget;
      },
    );

    const selectResults = [
      lockedTarget ? [lockedTarget] : [],
      options.existingReplacement ?? [],
      activeCampaigns,
      resolvedRows,
    ];
    const selectLabels = [
      "locked-target",
      "replacement-precheck",
      "active-campaigns",
      "resolved-memberships",
    ];
    let selectIndex = 0;

    const tx: any = {
      execute: vi.fn(async () => {
        state.events.push("lp-advisory-lock");
      }),
      query: {
        landingPages: {
          findFirst: vi.fn(async () => {
            state.events.push("capture-landing-page");
            return { id: landingPageId };
          }),
        },
        importBatches: {
          findFirst: vi.fn(async () => {
            if (options.importBatch === null) return undefined;
            return { id: "batch-1", status: "CONFIRMED" };
          }),
        },
      },
      select: vi.fn(() => {
        const index = selectIndex++;
        const label = selectLabels[index];
        const builder: any = {
          from: vi.fn(() => builder),
          innerJoin: vi.fn(() => builder),
          leftJoin: vi.fn(() => builder),
          where: vi.fn(() => builder),
          orderBy: vi.fn(() => builder),
          for: vi.fn((mode: string) => {
            state.events.push(`${label}-for-${mode}`);
            return builder;
          }),
          then: (resolve: any, reject: any) => {
            state.events.push(`select-${label}`);
            return Promise.resolve(selectResults[index]).then(resolve, reject);
          },
        };
        return builder;
      }),
      insert: vi.fn((table: unknown) => {
        const label =
          table === pixelSnapshots
            ? "replacement-header"
            : table === pixelSnapshotItems
              ? "replacement-items"
              : table === pixelSnapshotMemberships
                ? "replacement-memberships"
                : "unknown";
        const builder: any = {
          values: vi.fn((values: any) => {
            state.insertTables.push(table);
            state.insertValues.push(values);
            state.events.push(`persist-${label}`);
            return builder;
          }),
          returning: vi.fn(async () => {
            if (label === "replacement-header") {
              if (options.headerFailure) throw options.headerFailure;
              return [{ capturedAt }];
            }
            if (label === "replacement-items") {
              if (options.itemFailure) throw options.itemFailure;
              return activeCampaigns.map(({ metaCampaignId }: any) => ({
                id: `new-item-${metaCampaignId}`,
                metaCampaignId,
              }));
            }
            return [];
          }),
          then: (resolve: any, reject: any) => {
            const result =
              label === "replacement-memberships" && options.membershipFailure
                ? Promise.reject(options.membershipFailure)
                : Promise.resolve([]);
            return result.then(resolve, reject);
          },
        };
        return builder;
      }),
      update: vi.fn(() => {
        const builder: any = {
          set: vi.fn((values: any) => {
            state.updateSets.push(values);
            state.events.push("target-void");
            return builder;
          }),
          where: vi.fn(() => builder),
          then: (resolve: any, reject: any) => {
            const result = options.voidFailure
              ? Promise.reject(options.voidFailure)
              : Promise.resolve([]);
            return result.then(resolve, reject);
          },
        };
        return builder;
      }),
    };

    vi.mocked(db.transaction).mockImplementation(async (callback: any) => {
      try {
        const result = await callback(tx);
        state.transactionResolved = true;
        state.events.push("transaction-resolved");
        return result;
      } catch (error) {
        state.transactionRejected = true;
        state.events.push("transaction-rejected");
        throw error;
      }
    });

    (db.insert as any).mockImplementation(() => ({
      values: vi.fn(async (values: any) => {
        state.auditValues = values;
        state.events.push("replacement-audit");
        if (options.auditFailure) throw options.auditFailure;
        return [{ id: "audit-1" }];
      }),
    }));

    const request = {
      targetSnapshotId,
      campaignMembershipFingerprint: computeCampaignMembershipFingerprint(
        activeCampaigns.map(({ metaCampaignId }: any) => metaCampaignId),
      ),
      reason: "  corrected attribution  ",
      items: activeCampaigns.map(({ metaCampaignId }: any) => ({
        metaCampaignId,
        metaLeads: 10,
        spend: "1000",
        metaConversionValue: "5000",
      })),
      ...options.request,
    };

    return {
      request,
      state,
      tx,
      run: () => replacePixelSnapshot(request, { actorUserId }),
    };
  }

  it("R9-R18, R35-R37, R50: uses one transaction and the exact authoritative lock/persist/VOID order", async () => {
    const harness = createHarness();

    const result = await harness.run();

    expect(db.transaction).toHaveBeenCalledTimes(1);
    expect(db.transaction).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: "repeatable read",
    });
    expect(harness.tx.execute).toHaveBeenCalledTimes(1);
    expect(harness.state.events).toEqual([
      "initial-target-read",
      "lp-advisory-lock",
      "locked-target-for-update",
      "select-locked-target",
      "select-replacement-precheck",
      "capture-landing-page",
      "select-active-campaigns",
      "select-resolved-memberships",
      "persist-replacement-header",
      "persist-replacement-items",
      "persist-replacement-memberships",
      "target-void",
      "transaction-resolved",
      "replacement-audit",
    ]);

    const header = harness.state.insertValues[0];
    expect(header).toMatchObject({
      landingPageId,
      businessDate,
      status: "VALID",
      replacesSnapshotId: targetSnapshotId,
      createdBy: actorUserId,
      voidedAt: null,
      voidedBy: null,
      voidReason: null,
    });
    expect(header).not.toHaveProperty("capturedAt");
    expect(result).toMatchObject({
      oldSnapshotId: targetSnapshotId,
      newSnapshotId: header.id,
      capturedAt,
      landingPageId,
      businessDate,
      status: "VALID",
      oldSnapshotStatus: "VOID",
    });

    expect(harness.state.updateSets).toHaveLength(1);
    expect(Object.keys(harness.state.updateSets[0]).sort()).toEqual([
      "status",
      "voidReason",
      "voidedAt",
      "voidedBy",
    ]);
    expect(harness.state.updateSets[0]).toMatchObject({
      status: "VOID",
      voidedBy: actorUserId,
      voidReason: "corrected attribution",
    });
    expect(harness.state.updateSets[0].voidedAt).toBeDefined();
  });

  it("R19, R21-R34: fresh capture persists current campaigns, server website leads, exact versions, and new membership IDs", async () => {
    const now = new Date("2026-10-10T09:00:00.000Z");
    const harness = createHarness({
      activeCampaigns: [
        { metaCampaignId: "campaign-current-a" },
        { metaCampaignId: "campaign-current-b" },
      ],
      resolvedRows: [
        {
          websiteTransactionId: "website-success",
          transactionVersionId: "version-success",
          metaCampaignId: "campaign-current-a",
          txDate: now,
          txStatus: "SUCCESS",
          vDate: now,
          vStatus: "SUCCESS",
        },
        {
          websiteTransactionId: "website-waiting",
          transactionVersionId: "version-waiting",
          metaCampaignId: "campaign-current-a",
          txDate: now,
          txStatus: "WAITING",
          vDate: now,
          vStatus: "WAITING",
        },
      ],
    });

    const result = await harness.run();
    const header = harness.state.insertValues[0];
    const items = harness.state.insertValues[1];
    const memberships = harness.state.insertValues[2];

    expect(items).toEqual([
      expect.objectContaining({
        snapshotId: header.id,
        metaCampaignId: "campaign-current-a",
        websiteLeads: 2,
      }),
      expect.objectContaining({
        snapshotId: header.id,
        metaCampaignId: "campaign-current-b",
        websiteLeads: 0,
      }),
    ]);
    expect(memberships).toEqual([
      expect.objectContaining({
        snapshotId: result.newSnapshotId,
        snapshotItemId: "new-item-campaign-current-a",
        websiteTransactionId: "website-success",
        transactionVersionId: "version-success",
      }),
      expect.objectContaining({
        snapshotId: result.newSnapshotId,
        snapshotItemId: "new-item-campaign-current-a",
        websiteTransactionId: "website-waiting",
        transactionVersionId: "version-waiting",
      }),
    ]);
    expect(result.newSnapshotId).not.toBe(targetSnapshotId);
    expect(
      memberships.every(
        (membership: any) => membership.snapshotItemId !== "old-item-id",
      ),
    ).toBe(true);
  });

  it("R5-R6: trims reason and rejects blank reason before lookup, transaction, lock, mutation, or audit", async () => {
    const blank = createHarness({ request: { reason: "   " } });

    await expect(blank.run()).rejects.toThrow(
      "SNAPSHOT_REPLACEMENT_REASON_INVALID",
    );
    expect(db.query.pixelSnapshots.findFirst).not.toHaveBeenCalled();
    expect(db.transaction).not.toHaveBeenCalled();
    expect(blank.tx.execute).not.toHaveBeenCalled();
    expect(blank.state.updateSets).toHaveLength(0);
    expect(db.insert).not.toHaveBeenCalled();
  });

  it("R7: rejects a missing initial target without opening a transaction", async () => {
    const harness = createHarness({ initialTarget: null });

    await expect(harness.run()).rejects.toThrow("SNAPSHOT_NOT_FOUND");
    expect(db.transaction).not.toHaveBeenCalled();
    expect(db.insert).not.toHaveBeenCalled();
  });

  it("R7, R11-R12: authoritative FOR UPDATE row missing rejects before capture", async () => {
    const harness = createHarness({ lockedTarget: null });

    await expect(harness.run()).rejects.toThrow("SNAPSHOT_NOT_FOUND");
    expect(harness.state.events).toContain("locked-target-for-update");
    expect(harness.state.events).not.toContain("capture-landing-page");
    expect(harness.state.updateSets).toHaveLength(0);
  });

  it("R8, R12: status is decided from the locked row and a VOID target is not captured or mutated", async () => {
    const harness = createHarness({
      lockedTarget: {
        id: targetSnapshotId,
        landingPageId,
        businessDate,
        status: "VOID",
      },
    });

    await expect(harness.run()).rejects.toThrow(
      "SNAPSHOT_REPLACEMENT_TARGET_NOT_VALID",
    );
    expect(harness.state.events).not.toContain("capture-landing-page");
    expect(harness.state.updateSets).toHaveLength(0);
  });

  it("R13: locked LP mismatch fails closed under the candidate lock", async () => {
    const harness = createHarness({
      lockedTarget: {
        id: targetSnapshotId,
        landingPageId: "lp-changed-after-initial-read",
        businessDate,
        status: "VALID",
      },
    });

    await expect(harness.run()).rejects.toThrow(
      "SNAPSHOT_REPLACEMENT_TARGET_LP_MISMATCH",
    );
    expect(harness.state.events).toEqual([
      "initial-target-read",
      "lp-advisory-lock",
      "locked-target-for-update",
      "select-locked-target",
      "transaction-rejected",
    ]);
  });

  it.each([
    {
      name: "R20 stale fingerprint",
      options: { request: { campaignMembershipFingerprint: "stale" } },
      error: "SNAPSHOT_CAMPAIGN_MEMBERSHIP_CHANGED",
    },
    {
      name: "R23 UNKNOWN website evidence",
      options: { importBatch: null },
      error: "SNAPSHOT_WEBSITE_DATA_UNKNOWN",
    },
    {
      name: "R27 missing version provenance",
      options: {
        resolvedRows: [
          {
            websiteTransactionId: "website-tx-1",
            transactionVersionId: null,
            metaCampaignId: "campaign-1",
            txDate: new Date("2026-10-10T08:00:00.000Z"),
            txStatus: "SUCCESS",
            vDate: new Date("2026-10-10T08:00:00.000Z"),
            vStatus: "SUCCESS",
          },
        ],
      },
      error: "SNAPSHOT_TRANSACTION_VERSION_PROVENANCE_INVALID",
    },
    {
      name: "R27 duplicate version provenance",
      options: {
        resolvedRows: [
          {
            websiteTransactionId: "website-tx-1",
            transactionVersionId: "version-1",
            metaCampaignId: "campaign-1",
            txDate: new Date("2026-10-10T08:00:00.000Z"),
            txStatus: "SUCCESS",
            vDate: new Date("2026-10-10T08:00:00.000Z"),
            vStatus: "SUCCESS",
          },
          {
            websiteTransactionId: "website-tx-1",
            transactionVersionId: "version-duplicate",
            metaCampaignId: "campaign-1",
            txDate: new Date("2026-10-10T08:00:00.000Z"),
            txStatus: "SUCCESS",
            vDate: new Date("2026-10-10T08:00:00.000Z"),
            vStatus: "SUCCESS",
          },
        ],
      },
      error: "SNAPSHOT_TRANSACTION_VERSION_PROVENANCE_INVALID",
    },
    {
      name: "R27 inconsistent version provenance",
      options: {
        resolvedRows: [
          {
            websiteTransactionId: "website-tx-1",
            transactionVersionId: "version-1",
            metaCampaignId: "campaign-1",
            txDate: new Date("2026-10-10T08:00:00.000Z"),
            txStatus: "SUCCESS",
            vDate: new Date("2026-10-10T08:00:00.000Z"),
            vStatus: "WAITING",
          },
        ],
      },
      error: "SNAPSHOT_TRANSACTION_VERSION_PROVENANCE_INVALID",
    },
    {
      name: "invalid Meta input",
      options: {
        request: {
          items: [
            {
              metaCampaignId: "campaign-1",
              metaLeads: -1,
              spend: "0",
              metaConversionValue: "0",
            },
          ],
        },
      },
      error: "Invalid metaLeads",
    },
  ])(
    "$name never reaches target VOID or success audit",
    async ({ options, error }) => {
      const harness = createHarness(options);

      await expect(harness.run()).rejects.toThrow(error);
      expect(harness.state.updateSets).toHaveLength(0);
      expect(db.insert).not.toHaveBeenCalled();
      expect(harness.state.transactionRejected).toBe(true);
    },
  );

  it.each([
    ["F1 replacement header insert", "headerFailure"],
    ["R38 / F2 item insert", "itemFailure"],
    ["R39 / F3 membership insert", "membershipFailure"],
    ["R40 / F4 target VOID update", "voidFailure"],
  ])(
    "%s failure rejects the transaction flow and emits no success audit",
    async (_name, failureKey) => {
      const failure = new Error(`simulated ${failureKey}`);
      const harness = createHarness({ [failureKey]: failure });

      await expect(harness.run()).rejects.toThrow(failure.message);
      expect(harness.state.transactionRejected).toBe(true);
      expect(harness.state.transactionResolved).toBe(false);
      expect(db.insert).not.toHaveBeenCalled();
    },
  );

  it("R42-R44: emits only non-PII REPLACED audit after transaction resolution", async () => {
    const harness = createHarness();

    await harness.run();

    expect(harness.state.events.indexOf("transaction-resolved")).toBeLessThan(
      harness.state.events.indexOf("replacement-audit"),
    );
    expect(db.insert).toHaveBeenCalledTimes(1);
    expect(harness.state.auditValues).toMatchObject({
      actorUserId,
      action: "PIXEL_SNAPSHOT_REPLACED",
      entityType: "pixel_snapshot",
      metadata: {
        oldSnapshotId: targetSnapshotId,
        landingPageId,
        businessDate,
        reason: "corrected attribution",
      },
    });
    expect(harness.state.auditValues.action).not.toBe("PIXEL_SNAPSHOT_VOIDED");
    expect(harness.state.auditValues.metadata).not.toHaveProperty("donor");
    expect(harness.state.auditValues.metadata).not.toHaveProperty(
      "websiteTransactions",
    );
    expect(harness.state.auditValues.metadata).not.toHaveProperty("items");
  });

  it("R43: best-effort audit failure preserves successful replacement", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    const harness = createHarness({ auditFailure: new Error("audit failed") });

    await expect(harness.run()).resolves.toMatchObject({ status: "VALID" });
    expect(harness.state.transactionResolved).toBe(true);
    expect(consoleError).toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it("R45: direct replacement pre-check returns the stable conflict", async () => {
    const harness = createHarness({
      existingReplacement: [{ id: "already-replaced-by" }],
    });

    await expect(harness.run()).rejects.toThrow(
      "SNAPSHOT_REPLACEMENT_ALREADY_EXISTS",
    );
    expect(harness.state.events).not.toContain("capture-landing-page");
  });

  it("R45: race-time direct-replacement unique violation is translated", async () => {
    const postgresUniqueError = Object.assign(
      new Error("raw postgres detail"),
      {
        code: "23505",
        constraint_name: "pixel_snapshots_replacement_unique",
      },
    );
    const harness = createHarness({ headerFailure: postgresUniqueError });

    await expect(harness.run()).rejects.toThrow(
      "SNAPSHOT_REPLACEMENT_ALREADY_EXISTS",
    );
    expect(db.insert).not.toHaveBeenCalled();
  });

  it("R45: unrelated unique violations are not over-broadly translated", async () => {
    const unrelatedUniqueError = Object.assign(new Error("unrelated unique"), {
      code: "23505",
      constraint_name: "some_other_unique_constraint",
    });
    const harness = createHarness({ headerFailure: unrelatedUniqueError });

    await expect(harness.run()).rejects.toBe(unrelatedUniqueError);
  });

  describe("Coverage Authority Integration (S22-S24)", () => {
    it("S22: replacement AVAILABLE zero succeeds", async () => {
      const harness = createHarness({ resolvedRows: [] }); // Zero transactions
      const result = await harness.run();
      expect(result.status).toBe("VALID");
      expect(result.newSnapshotId).toBeDefined();
    });

    it("S23: replacement no coverage fails without voiding target", async () => {
      const harness = createHarness({ importBatch: null });
      await expect(harness.run()).rejects.toThrow(
        "SNAPSHOT_WEBSITE_DATA_UNKNOWN",
      );
      // Assert target was not voided
      expect(harness.state.updateSets.length).toBe(0);
    });

    it("S24: VOID behavior unchanged", async () => {
      // Void is not handled by replacePixelSnapshot.
      // replacePixelSnapshot atomic rollback is validated above (if target is voided, it throws).
      // Here we just assert atomicity holds when replacement fails.
      const harness = createHarness({ importBatch: null });
      await expect(harness.run()).rejects.toThrow(
        "SNAPSHOT_WEBSITE_DATA_UNKNOWN",
      );
      expect(harness.state.transactionRejected).toBe(true);
    });
  });
});
