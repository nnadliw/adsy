import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  render,
  screen,
  fireEvent,
  waitFor,
  cleanup,
} from "@testing-library/react";
import { VoidSnapshotModal } from "./void-snapshot-modal";
import { voidPixelSnapshotAction } from "../../../../snapshots/(actions)/void";
import { useRouter } from "next/navigation";

vi.mock("../../../../snapshots/(actions)/void", () => ({
  voidPixelSnapshotAction: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: vi.fn(),
}));

describe("VoidSnapshotModal", () => {
  const mockRefresh = vi.fn();
  const mockClose = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useRouter).mockReturnValue({
      refresh: mockRefresh,
      push: vi.fn(),
      replace: vi.fn(),
      back: vi.fn(),
      forward: vi.fn(),
      prefetch: vi.fn(),
    } as unknown as ReturnType<typeof useRouter>);
  });

  afterEach(() => {
    cleanup();
  });

  it("V8: VOID modal context renders confirmation text and required reason field", () => {
    render(
      <VoidSnapshotModal
        snapshotId="snap-1"
        isOpen={true}
        onClose={mockClose}
      />,
    );
    expect(
      screen.getByRole("heading", { name: "VOID Snapshot" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /Apakah Anda yakin ingin membatalkan \(VOID\) snapshot ini\? Tindakan ini tidak dapat diurungkan\./i,
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Alasan Pembatalan/i)).toBeInTheDocument();
  });

  it("V9, V10: blank and whitespace-only reason invalid (submit disabled)", () => {
    render(
      <VoidSnapshotModal
        snapshotId="snap-1"
        isOpen={true}
        onClose={mockClose}
      />,
    );

    const textarea = screen.getByLabelText(/Alasan Pembatalan/i);
    const submitBtn = screen.getByRole("button", { name: "VOID Snapshot" });

    // Initial state: blank
    expect(submitBtn).toBeDisabled();

    // Whitespace only
    fireEvent.change(textarea, { target: { value: "   \n\t  " } });
    expect(submitBtn).toBeDisabled();

    // Valid non-empty text
    fireEvent.change(textarea, { target: { value: "   Duplicate entry   " } });
    expect(submitBtn).not.toBeDisabled();
  });

  it("V11, V12, V14, V15: exact VOID payload sent without server-owned fields, closes on success and refreshes", async () => {
    vi.mocked(voidPixelSnapshotAction).mockResolvedValue({
      snapshotId: "snap-1",
      status: "VOID",
      voidedAt: new Date(),
      voidedBy: "usr-admin",
      voidReason: "Duplicate entry",
    });

    render(
      <VoidSnapshotModal
        snapshotId="snap-1"
        isOpen={true}
        onClose={mockClose}
      />,
    );

    const textarea = screen.getByLabelText(/Alasan Pembatalan/i);
    const submitBtn = screen.getByRole("button", { name: "VOID Snapshot" });

    fireEvent.change(textarea, { target: { value: "  Duplicate entry  " } });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(voidPixelSnapshotAction).toHaveBeenCalledTimes(1);
      // Exact payload: only snapshotId and trimmed reason
      expect(voidPixelSnapshotAction).toHaveBeenCalledWith({
        snapshotId: "snap-1",
        reason: "Duplicate entry",
      });
      // V12: Explicit check that no server-owned fields are passed
      const callArg = vi.mocked(voidPixelSnapshotAction).mock.calls[0][0];
      expect(Object.keys(callArg).sort()).toEqual(["reason", "snapshotId"]);

      // V14: onClose called
      expect(mockClose).toHaveBeenCalledTimes(1);
      // V15: router.refresh called
      expect(mockRefresh).toHaveBeenCalledTimes(1);
    });
  });

  it("V13, A6: rapid double submit invokes action exactly once", async () => {
    let resolveAction!: (val: unknown) => void;
    const actionPromise = new Promise((resolve) => {
      resolveAction = resolve;
    });
    vi.mocked(voidPixelSnapshotAction).mockImplementation(
      () =>
        actionPromise as unknown as Promise<{
          snapshotId: string;
          status: "VOID";
          voidedAt: Date;
          voidedBy: string;
          voidReason: string;
        }>,
    );

    render(
      <VoidSnapshotModal
        snapshotId="snap-1"
        isOpen={true}
        onClose={mockClose}
      />,
    );

    const textarea = screen.getByLabelText(/Alasan Pembatalan/i);
    const submitBtn = screen.getByRole("button", { name: "VOID Snapshot" });

    fireEvent.change(textarea, { target: { value: "Duplicate entry" } });

    // Rapid double click
    fireEvent.click(submitBtn);
    fireEvent.click(submitBtn);
    fireEvent.click(submitBtn);

    expect(voidPixelSnapshotAction).toHaveBeenCalledTimes(1);

    resolveAction({
      snapshotId: "snap-1",
      status: "VOID",
      voidedAt: new Date(),
      voidedBy: "usr-admin",
      voidReason: "Duplicate entry",
    });

    await waitFor(() => {
      expect(mockClose).toHaveBeenCalledTimes(1);
    });
  });

  it("V16: VOID failure preserves reason input and displays safe error", async () => {
    vi.mocked(voidPixelSnapshotAction).mockRejectedValue(
      new Error("SNAPSHOT_VOID_REASON_INVALID"),
    );

    render(
      <VoidSnapshotModal
        snapshotId="snap-1"
        isOpen={true}
        onClose={mockClose}
      />,
    );

    const textarea = screen.getByLabelText(
      /Alasan Pembatalan/i,
    ) as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: "Bad reason" } });
    fireEvent.click(screen.getByRole("button", { name: "VOID Snapshot" }));

    await waitFor(() => {
      expect(
        screen.getByText("Alasan pembatalan (VOID) tidak valid."),
      ).toBeInTheDocument();
      // V16: reason preserved
      expect(textarea.value).toBe("Bad reason");
      expect(mockClose).not.toHaveBeenCalled();
    });
  });

  it("V17: already VOID refreshes router and shows safe stale message", async () => {
    vi.mocked(voidPixelSnapshotAction).mockRejectedValue(
      new Error("SNAPSHOT_ALREADY_VOID"),
    );

    render(
      <VoidSnapshotModal
        snapshotId="snap-1"
        isOpen={true}
        onClose={mockClose}
      />,
    );

    fireEvent.change(screen.getByLabelText(/Alasan Pembatalan/i), {
      target: { value: "Late void" },
    });
    fireEvent.click(screen.getByRole("button", { name: "VOID Snapshot" }));

    await waitFor(() => {
      expect(
        screen.getByText("Snapshot sudah di-VOID oleh proses lain."),
      ).toBeInTheDocument();
      expect(mockRefresh).toHaveBeenCalledTimes(1);
      expect(mockClose).not.toHaveBeenCalled();
    });
  });

  it("V18, A5: sensitive raw DB error text is hidden", async () => {
    vi.mocked(voidPixelSnapshotAction).mockRejectedValue(
      new Error(
        'FATAL: relation "pixel_snapshots" does not exist (SQL: SELECT * FROM pixel_snapshots)',
      ),
    );

    render(
      <VoidSnapshotModal
        snapshotId="snap-1"
        isOpen={true}
        onClose={mockClose}
      />,
    );

    fireEvent.change(screen.getByLabelText(/Alasan Pembatalan/i), {
      target: { value: "Testing error leakage" },
    });
    fireEvent.click(screen.getByRole("button", { name: "VOID Snapshot" }));

    await waitFor(() => {
      expect(
        screen.getByText(
          "Operasi tidak dapat diselesaikan. Silakan coba lagi.",
        ),
      ).toBeInTheDocument();
      expect(screen.queryByText(/pixel_snapshots/)).not.toBeInTheDocument();
      expect(screen.queryByText(/FATAL/)).not.toBeInTheDocument();
    });
  });
});
