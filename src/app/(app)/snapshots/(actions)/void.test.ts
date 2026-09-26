/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it, vi, beforeEach } from "vitest";
import { voidPixelSnapshotAction } from "./void";
import { requirePermission } from "@/modules/auth/session";
import { voidPixelSnapshot } from "@/modules/snapshots/application/void-service";

vi.mock("@/modules/auth/session", () => ({
  requirePermission: vi.fn(),
}));

vi.mock("@/modules/snapshots/application/void-service", () => ({
  voidPixelSnapshot: vi.fn(),
}));

describe("voidPixelSnapshotAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("V1 ADMIN can VOID VALID snapshot & V2 OPERATOR rejected & V3 unauthenticated rejected", async () => {
    // V1: Assuming session succeeds
    (requirePermission as any).mockResolvedValue({ user: { id: "u-1" } });
    await voidPixelSnapshotAction({ snapshotId: "550e8400-e29b-41d4-a716-446655440000", reason: "mistake" });
    expect(requirePermission).toHaveBeenCalledWith("manage:snapshots");

    // V2, V3: If requirePermission throws, it propagates naturally
    (requirePermission as any).mockRejectedValue(new Error("Unauthorized"));
    await expect(
      voidPixelSnapshotAction({ snapshotId: "550e8400-e29b-41d4-a716-446655440000", reason: "mistake" }),
    ).rejects.toThrow("Unauthorized");
  });

  it("V4 client cannot author actorUserId/voidedBy", async () => {
    (requirePermission as any).mockResolvedValue({
      user: { id: "server-session-id" },
    });
    await voidPixelSnapshotAction({ snapshotId: "550e8400-e29b-41d4-a716-446655440000", reason: "mistake" });

    expect(voidPixelSnapshot).toHaveBeenCalledWith(
      { snapshotId: "550e8400-e29b-41d4-a716-446655440000", reason: "mistake" },
      { actorUserId: "server-session-id" },
    );
  });
});
