"use client";

import { useState, useRef, useTransition } from "react";
import { useRouter } from "next/navigation";
import { voidPixelSnapshotAction } from "../../../../snapshots/(actions)/void";
import { mapSnapshotErrorToBahasa } from "@/modules/snapshots/presentation/error-messages";

export interface VoidSnapshotModalProps {
  snapshotId: string;
  isOpen: boolean;
  onClose: () => void;
}

export function VoidSnapshotModal({
  snapshotId,
  isOpen,
  onClose,
}: VoidSnapshotModalProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const isSubmittingRef = useRef(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedReason = reason.trim();
    if (!trimmedReason || isSubmittingRef.current || isPending) return;

    isSubmittingRef.current = true;
    setError(null);
    startTransition(async () => {
      try {
        await voidPixelSnapshotAction({
          snapshotId,
          reason: trimmedReason,
        });
        setReason("");
        onClose();
        router.refresh();
      } catch (err) {
        const e = err as Error;
        // Known errors: SNAPSHOT_VOID_REASON_INVALID, SNAPSHOT_NOT_FOUND, SNAPSHOT_ALREADY_VOID
        if (e.message === "SNAPSHOT_ALREADY_VOID") {
          setError("Snapshot sudah di-VOID oleh proses lain.");
          // Refresh to get the void state
          router.refresh();
        } else {
          setError(mapSnapshotErrorToBahasa(e.message));
        }
      } finally {
        isSubmittingRef.current = false;
      }
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="void-modal-title"
      aria-describedby="void-modal-description"
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
    >
      <div className="bg-white rounded-lg shadow-lg w-full max-w-md p-6">
        <h2
          id="void-modal-title"
          className="text-lg font-semibold text-red-600 mb-4"
        >
          VOID Snapshot
        </h2>
        <p id="void-modal-description" className="text-sm text-gray-600 mb-4">
          Apakah Anda yakin ingin membatalkan (VOID) snapshot ini? Tindakan ini
          tidak dapat diurungkan.
        </p>

        {error && (
          <div
            role="alert"
            className="mb-4 p-3 bg-red-50 text-red-800 text-sm rounded border border-red-200"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="reason"
              className="block text-sm font-medium text-gray-700 mb-1"
            >
              Alasan Pembatalan <span className="text-red-500">*</span>
            </label>
            <textarea
              id="reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              disabled={isPending}
              required
              className="w-full border border-gray-300 rounded-md p-2 text-sm focus:ring-red-500 focus:border-red-500 disabled:bg-gray-100"
              rows={3}
              placeholder="Masukkan alasan pembatalan..."
            />
          </div>
          <div className="flex justify-end gap-3 mt-6">
            <button
              type="button"
              onClick={onClose}
              disabled={isPending}
              className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isPending || !reason.trim()}
              className="px-4 py-2 text-sm font-medium text-white bg-red-600 border border-transparent rounded-md hover:bg-red-700 disabled:opacity-50"
            >
              {isPending ? "Memproses..." : "VOID Snapshot"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
