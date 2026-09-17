"use client";

import { useActionState, useEffect } from "react";
import { confirmWebsiteImportAction } from "../../(actions)/confirm";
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
    <form action={action} className="inline-block">
      <button
        type="submit"
        disabled={pending}
        className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {pending ? "Confirming..." : "Confirm Import"}
      </button>
      {state?.error && (
        <div className="mt-2 text-sm text-red-600 font-medium">
          {state.error}
        </div>
      )}
    </form>
  );
}
