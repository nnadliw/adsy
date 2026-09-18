import { describe, it, expect, vi, beforeEach } from "vitest";
import { runManualAttributionAction } from "./run-manual-attribution";

const mockRequireSession = vi.fn();
vi.mock("@/modules/auth/session", () => ({
  requireSession: () => mockRequireSession(),
}));

const mockEvaluateTransactionAttribution = vi.fn();
vi.mock("@/modules/attribution/application/execution-service", () => {
  return {
    AttributionExecutionService: class {
      evaluateTransactionAttribution = (...args: unknown[]) =>
        mockEvaluateTransactionAttribution(...args);
    },
  };
});

const mockRevalidatePath = vi.fn();
vi.mock("next/cache", () => ({
  revalidatePath: (...args: unknown[]) => mockRevalidatePath(...args),
}));

describe("runManualAttributionAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("denies unauthenticated requests", async () => {
    mockRequireSession.mockRejectedValueOnce(new Error("Unauthenticated"));

    const result = await runManualAttributionAction("tx-1");

    expect(result).toEqual({ status: "error", message: "Unauthenticated" });
    expect(mockEvaluateTransactionAttribution).not.toHaveBeenCalled();
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it("denies access to OPERATOR users", async () => {
    mockRequireSession.mockResolvedValueOnce({
      user: { role: "OPERATOR", id: "user-1" },
    });

    const result = await runManualAttributionAction("tx-1");
    expect(result.status).toBe("error");
    expect(result.message).toBe(
      "Only ADMIN users can manually trigger attribution.",
    );
    expect(mockEvaluateTransactionAttribution).not.toHaveBeenCalled();
  });

  it("allows ADMIN and accepts only the transaction ID while keeping the trigger server-owned", async () => {
    mockRequireSession.mockResolvedValueOnce({
      user: { role: "ADMIN", id: "user-1" },
    });
    mockEvaluateTransactionAttribution.mockResolvedValueOnce(
      "ATTRIBUTED_CHANGED",
    );

    const actionWithUntrustedExtraArgument =
      runManualAttributionAction as unknown as (
        transactionId: string,
        untrustedTrigger: string,
      ) => ReturnType<typeof runManualAttributionAction>;
    const result = await actionWithUntrustedExtraArgument(
      "tx-1",
      "MAPPING_DEACTIVATED",
    );
    expect(result.status).toBe("success");
    expect(result.message).toBe("Transaksi berhasil diatribusikan.");
    expect(mockEvaluateTransactionAttribution).toHaveBeenCalledWith(
      "tx-1",
      "MANUAL_REEVALUATION",
    );
    expect(mockRevalidatePath).toHaveBeenCalledWith("/unattributed");
  });

  it("handles NO_CHANGE outcome", async () => {
    mockRequireSession.mockResolvedValueOnce({
      user: { role: "ADMIN", id: "user-1" },
    });
    mockEvaluateTransactionAttribution.mockResolvedValueOnce("NO_CHANGE");

    const result = await runManualAttributionAction("tx-1");
    expect(result.status).toBe("success");
    expect(result.message).toBe(
      "Tidak ada perubahan atribusi yang diterapkan.",
    );
  });

  it("handles execution failures without faking success", async () => {
    mockRequireSession.mockResolvedValueOnce({
      user: { role: "ADMIN", id: "user-1" },
    });
    mockEvaluateTransactionAttribution.mockRejectedValueOnce(
      new Error("Execution failed"),
    );

    const result = await runManualAttributionAction("tx-1");
    expect(result.status).toBe("error");
    expect(result.message).toBe("Execution failed");
  });
});
