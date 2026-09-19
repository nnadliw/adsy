"use client";

import { useActionState, useEffect } from "react";
import { confirmWebsiteImportAction } from "../(actions)/confirm";
import { useRouter } from "next/navigation";

export function ConfirmForm({ batchId }: { batchId: string }) {
  const router = useRouter();
  const [state, action, pending] = useActionState(
    async (prevState: unknown, formData: FormData) => {
      try {
        const result = await confirmWebsiteImportAction(batchId);
        if (result === "ALREADY_CONFIRMED") {
          return { error: "This batch has already been confirmed." };
        }
        if (result === "INVALID_BATCH_STATUS") {
          return {
            error:
              "Cannot confirm this batch. The batch may have been aborted or is in an invalid state.",
          };
        }
        if (result === "NULL_COVERAGE_DATE") {
          return {
            error:
              "Cannot confirm this legacy batch because it is missing a coverage date.",
          };
        }
        return { success: true };
      } catch (err: unknown) {
        return {
          error:
            err instanceof Error
              ? err.message
              : "An error occurred during confirmation.",
        };
      }
    },
    null as { error?: string; success?: boolean } | null,
  );

  useEffect(() => {
    if (state?.success) {
      router.refresh();
    }
  }, [state?.success, router]);

  return (
    <div className="relative inline-block">
      <form action={action} className="inline-flex items-center">
        <button
          type="submit"
          disabled={pending}
          className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm"
        >
          {pending ? "Memproses..." : "Konfirmasi Import"}
        </button>
      </form>
      {state?.error && (
        <div className="absolute right-0 top-full mt-2 w-64 p-3 text-sm text-red-800 bg-red-100 border border-red-200 rounded-md shadow-sm z-10 break-words">
          <strong>Gagal:</strong> {state.error}
        </div>
      )}
    </div>
  );
}
