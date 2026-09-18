"use client";

export default function AttributionMappingsError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="rounded-lg border border-red-200 bg-red-50 p-6">
      <h2 className="font-semibold text-red-900">
        Attribution mapping tidak dapat dimuat
      </h2>
      <p className="mt-1 text-sm text-red-700">
        Silakan coba lagi. Jika masalah berlanjut, hubungi administrator.
      </p>
      <button
        className="mt-4 rounded-md bg-red-700 px-4 py-2 text-sm font-medium text-white"
        onClick={reset}
      >
        Coba Lagi
      </button>
    </div>
  );
}
