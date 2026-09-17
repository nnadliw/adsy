"use client";

import { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="grid min-h-screen place-items-center p-6">
      <section className="w-full max-w-lg rounded-2xl border border-[var(--border)] bg-white p-8 shadow-sm">
        <p className="text-sm font-semibold text-red-700">Terjadi kesalahan</p>
        <h1 className="mt-2 text-2xl font-semibold">
          Halaman tidak dapat dimuat.
        </h1>
        <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
          Detail teknis tidak ditampilkan demi keamanan. Coba lagi atau hubungi
          administrator.
        </p>
        <button
          className="mt-6 rounded-lg bg-[var(--primary)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--primary-hover)]"
          onClick={reset}
          type="button"
        >
          Coba lagi
        </button>
      </section>
    </main>
  );
}
