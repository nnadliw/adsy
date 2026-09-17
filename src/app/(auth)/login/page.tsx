import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { LoginForm } from "@/components/auth/login-form";
import { getCurrentSession } from "@/modules/auth/session";

export const metadata: Metadata = { title: "Masuk" };

export default async function LoginPage() {
  const session = await getCurrentSession();

  if (session?.user.status === "ACTIVE") {
    redirect("/dashboard");
  }

  return (
    <main className="grid min-h-screen grid-cols-1 bg-white lg:grid-cols-[1.1fr_0.9fr]">
      <section className="hidden bg-[var(--sidebar)] p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="flex items-center gap-3">
          <div className="grid size-10 place-items-center rounded-xl bg-blue-500 font-bold">
            AT
          </div>
          <div>
            <p className="font-semibold">Ads Tracker</p>
            <p className="text-xs text-slate-400">
              Internal Reconciliation System
            </p>
          </div>
        </div>
        <div className="max-w-xl">
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-blue-300">
            Operational clarity
          </p>
          <h1 className="mt-4 text-4xl font-semibold leading-tight">
            Rekonsiliasi Meta Ads dan transaksi website dalam satu alur yang
            auditable.
          </h1>
          <p className="mt-5 max-w-lg text-base leading-7 text-slate-300">
            Angka website tetap dapat ditelusuri ke invoice sumber, sementara
            snapshot menjaga kondisi historis.
          </p>
        </div>
        <p className="text-xs text-slate-500">
          Business timezone · Asia/Jakarta
        </p>
      </section>

      <section className="grid place-items-center bg-[var(--background)] p-6">
        <div className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-white p-8 shadow-sm">
          <div className="mb-7 lg:hidden">
            <span className="font-semibold text-[var(--primary)]">
              Ads Tracker
            </span>
          </div>
          <p className="text-sm font-medium text-[var(--primary)]">
            Internal access
          </p>
          <h2 className="mt-2 text-2xl font-semibold">Masuk ke workspace</h2>
          <p className="mt-2 text-sm text-[var(--muted)]">
            Gunakan akun yang dibuat oleh administrator.
          </p>
          <LoginForm />
        </div>
      </section>
    </main>
  );
}
