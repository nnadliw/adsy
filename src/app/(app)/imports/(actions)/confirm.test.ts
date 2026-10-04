import { describe, it, expect, vi, beforeEach } from "vitest";
import { confirmWebsiteImportAction } from "./confirm";
import * as confirmServiceMod from "@/modules/imports/application/confirm-service";
import * as attributionExecutionMod from "@/modules/attribution/application/execution-service";
import * as sessionMod from "@/modules/auth/session";
import * as nextCacheMod from "next/cache";

vi.mock("@/modules/imports/application/confirm-service");
vi.mock("@/modules/attribution/application/execution-service");
vi.mock("@/modules/auth/session");
vi.mock("next/cache");

describe("confirmWebsiteImportAction orchestration", () => {
  let mockConfirmBatch: ReturnType<typeof vi.fn>;
  let mockRunAttribution: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.resetAllMocks();

    mockConfirmBatch = vi.fn();
    vi.spyOn(confirmServiceMod, "ConfirmWebsiteImportService").mockImplementation(class {
      confirmBatch = mockConfirmBatch;
    } as unknown as never);

    mockRunAttribution = vi.fn();
    vi.spyOn(attributionExecutionMod, "AttributionExecutionService").mockImplementation(class {
      runAttributionForConfirmedImport = mockRunAttribution;
    } as unknown as never);

    vi.spyOn(nextCacheMod, "revalidatePath").mockImplementation(() => {});

    vi.spyOn(sessionMod, "getCurrentSession").mockResolvedValue({
      user: { id: "user-123", email: "operator@example.com", role: "OPERATOR", name: "Operator" } as unknown as never,
      session: { id: "sess-1", userId: "user-123", expiresAt: new Date(), role: "OPERATOR" } as unknown as never,
    });
  });

  const validBatchId = "11111111-2222-3333-4444-555555555555";

  it("O9: Enforces authorization correctly", async () => {
    vi.spyOn(sessionMod, "getCurrentSession").mockResolvedValue(null);
    await expect(confirmWebsiteImportAction(validBatchId)).rejects.toThrow("Unauthorized access");

    vi.spyOn(sessionMod, "getCurrentSession").mockResolvedValue({
      user: { id: "user-999", email: "viewer@example.com", role: "VIEWER", name: "Viewer" } as unknown as never,
      session: { id: "sess-1", userId: "user-999", expiresAt: new Date(), role: "VIEWER" } as unknown as never,
    });
    await expect(confirmWebsiteImportAction(validBatchId)).rejects.toThrow("Unauthorized access");
  });

  it("O1, O2, O3, O8: Successful confirmation invokes attribution exactly once, in order, with same batch and actor", async () => {
    mockConfirmBatch.mockResolvedValue("SUCCESS");
    mockRunAttribution.mockResolvedValue({ processed: 2, changed: 2, noChange: 0, skipped: 0, failed: 0, errors: [] });

    const result = await confirmWebsiteImportAction(validBatchId);

    // Call order and bounds
    expect(mockConfirmBatch).toHaveBeenCalledTimes(1);
    expect(mockConfirmBatch).toHaveBeenCalledWith(validBatchId, "user-123");
    
    expect(mockRunAttribution).toHaveBeenCalledTimes(1);
    expect(mockRunAttribution).toHaveBeenCalledWith(validBatchId, { userId: "user-123", role: "OPERATOR" });
    
    // Order assertion via vitest mock invocation order
    const confirmOrder = mockConfirmBatch.mock.invocationCallOrder[0];
    const attrOrder = mockRunAttribution.mock.invocationCallOrder[0];
    expect(confirmOrder).toBeLessThan(attrOrder);

    // O5: Returns full success
    expect(result).toEqual({
      status: "SUCCESS",
      attributionState: "COMPLETE",
      stats: { processed: 2, changed: 2, noChange: 0, skipped: 0, failed: 0 }
    });
  });

  it("O4: Attribution is NOT invoked when confirmation fails", async () => {
    mockConfirmBatch.mockResolvedValue("INVALID_BATCH_STATUS");

    const result = await confirmWebsiteImportAction(validBatchId);

    expect(mockConfirmBatch).toHaveBeenCalledTimes(1);
    expect(mockRunAttribution).not.toHaveBeenCalled();
    expect(result).toBe("INVALID_BATCH_STATUS");
  });

  it("O6, O7: Successful confirmation + partial/failed attribution produces explicit incomplete state without rejecting confirmation", async () => {
    mockConfirmBatch.mockResolvedValue("SUCCESS");
    
    // Scenario 1: Rejection/Exception during attribution
    mockRunAttribution.mockRejectedValueOnce(new Error("Database timeout"));
    
    let result = await confirmWebsiteImportAction(validBatchId);
    
    expect(result).toEqual({
      status: "SUCCESS",
      attributionState: "INCOMPLETE",
      stats: undefined
    });

    // Scenario 2: Attribution succeeds but has internal failures (failed > 0)
    mockRunAttribution.mockResolvedValueOnce({ processed: 5, changed: 3, noChange: 1, skipped: 0, failed: 1, errors: [{ invoiceId: "INV-1", error: "Missing mapping" }] });
    
    result = await confirmWebsiteImportAction(validBatchId);
    expect(result).toEqual({
      status: "SUCCESS",
      attributionState: "INCOMPLETE",
      stats: { processed: 5, changed: 3, noChange: 1, skipped: 0, failed: 1 }
    });
  });
});
