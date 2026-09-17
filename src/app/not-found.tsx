import Link from "next/link";

export default function NotFoundPage() {
  return (
    <main className="grid min-h-screen place-items-center p-6">
      <section className="text-center">
        <p className="text-sm font-semibold text-[var(--primary)]">404</p>
        <h1 className="mt-2 text-3xl font-semibold">Halaman tidak ditemukan</h1>
        <Link
          className="mt-5 inline-block text-sm font-semibold text-[var(--primary)]"
          href="/dashboard"
        >
          Kembali ke Dashboard
        </Link>
      </section>
    </main>
  );
}
