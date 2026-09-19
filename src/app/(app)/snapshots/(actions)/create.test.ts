/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { createPixelSnapshotAction } from "./create";
import * as saveService from "@/modules/snapshots/application/save-service";
import * as sessionModule from "@/modules/auth/session";

vi.mock("@/db/client", () => ({ db: {} }));
vi.mock("@/modules/auth/session", () => ({
  requirePermission: vi.fn(),
}));
vi.mock("@/modules/snapshots/application/save-service");

describe("createPixelSnapshotAction", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("calls requirePermission and passes actorUserId", async () => {
    const mockSession = { user: { id: "user-123" } };
    vi.mocked(sessionModule.requirePermission).mockResolvedValue(mockSession as any);
    vi.mocked(saveService.createPixelSnapshot).mockResolvedValue({} as any);

    const input = {
      landingPageId: "lp-1",
      businessDate: "2026-10-10",
      campaignMembershipFingerprint: "fp",
      items: [],
    };

    await createPixelSnapshotAction(input);

    expect(sessionModule.requirePermission).toHaveBeenCalledWith("operate:snapshots");
    expect(saveService.createPixelSnapshot).toHaveBeenCalledWith(input, {
      actorUserId: "user-123",
    });
  });

  it("throws if requirePermission throws", async () => {
    vi.mocked(sessionModule.requirePermission).mockRejectedValue(new Error("Forbidden"));
    
    await expect(createPixelSnapshotAction({} as any)).rejects.toThrow("Forbidden");
    expect(saveService.createPixelSnapshot).not.toHaveBeenCalled();
  });
});
