/* eslint-disable @typescript-eslint/no-explicit-any */
import crypto from "crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { requirePermission } from "@/modules/auth/session";
import { hasPermission } from "@/modules/auth/permissions";
import { replacePixelSnapshot } from "@/modules/snapshots/application/replace-service";
import { replacePixelSnapshotAction } from "./replace";

vi.mock("@/modules/auth/session", () => ({
  requirePermission: vi.fn(),
}));

vi.mock("@/modules/snapshots/application/replace-service", () => ({
  replacePixelSnapshot: vi.fn(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

describe("replacePixelSnapshotAction", () => {
  const validTarget = crypto.randomUUID();
  const validCampaign = crypto.randomUUID();
  const validInput = {
    targetSnapshotId: validTarget,
    campaignMembershipFingerprint: "current-fingerprint",
    reason: "  fix attribution  ",
    items: [
      {
        metaCampaignId: validCampaign,
        metaLeads: 1,
        spend: "100",
        metaConversionValue: "1000",
      },
    ],
  };

  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(replacePixelSnapshot).mockResolvedValue({
      oldSnapshotId: "old-1",
      newSnapshotId: "new-1",
      status: "VALID",
      capturedAt: new Date("2026-10-10T12:00:00.000Z"),
      landingPageId: "lp-1",
      businessDate: "2026-10-10",
      oldSnapshotStatus: "VOID",
    });
  });

  it("R1: ADMIN is allowed through manage:snapshots and session actor is used", async () => {
    vi.mocked(requirePermission).mockResolvedValue({
      user: { id: "admin-session-id", role: "ADMIN" },
    } as any);

    await expect(replacePixelSnapshotAction(validInput)).resolves.toMatchObject(
      {
        newSnapshotId: "new-1",
      },
    );

    expect(hasPermission("ADMIN", "manage:snapshots")).toBe(true);
    expect(requirePermission).toHaveBeenCalledWith("manage:snapshots");
    expect(replacePixelSnapshot).toHaveBeenCalledWith(expect.any(Object), {
      actorUserId: "admin-session-id",
    });
  });

  it("R2: OPERATOR is rejected and replacement service is not called", async () => {
    expect(hasPermission("OPERATOR", "manage:snapshots")).toBe(false);
    vi.mocked(requirePermission).mockRejectedValue(
      new Error("FORBIDDEN: OPERATOR"),
    );

    await expect(replacePixelSnapshotAction(validInput)).rejects.toThrow(
      "FORBIDDEN: OPERATOR",
    );
    expect(replacePixelSnapshot).not.toHaveBeenCalled();
  });

  it("R3: anonymous caller is rejected and replacement service is not called", async () => {
    vi.mocked(requirePermission).mockRejectedValue(
      new Error("UNAUTHENTICATED"),
    );

    await expect(replacePixelSnapshotAction(validInput)).rejects.toThrow(
      "UNAUTHENTICATED",
    );
    expect(replacePixelSnapshot).not.toHaveBeenCalled();
  });

  it("R4-R5, R29: strips every client-authored server field and forwards only the public contract", async () => {
    vi.mocked(requirePermission).mockResolvedValue({
      user: { id: "server-session-id", role: "ADMIN" },
    } as any);
    const hostileInput = {
      ...validInput,
      reason: "  corrected  ",
      landingPageId: "client-lp",
      businessDate: "1999-01-01",
      createdBy: "client-user",
      actorUserId: "client-user",
      capturedAt: new Date(0),
      status: "VOID",
      replacesSnapshotId: "client-replacement",
      websiteLeads: 999,
      voidedAt: new Date(0),
      voidedBy: "client-user",
      transactionVersionId: "client-version",
      membership: [{ id: "client-membership" }],
      items: [
        {
          ...validInput.items[0],
          websiteLeads: 999,
          snapshotItemId: "old-item",
          transactionVersionId: "client-version",
          membership: [{ id: "client-membership" }],
        },
      ],
    };

    await replacePixelSnapshotAction(hostileInput as any);

    expect(replacePixelSnapshot).toHaveBeenCalledWith(
      {
        targetSnapshotId: validTarget,
        campaignMembershipFingerprint: "current-fingerprint",
        reason: "corrected",
        items: [
          {
            metaCampaignId: validCampaign,
            metaLeads: 1,
            spend: "100",
            metaConversionValue: "1000",
          },
        ],
      },
      { actorUserId: "server-session-id" },
    );
  });
});
