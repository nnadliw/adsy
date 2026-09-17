import { CheckCircle2, Clock3 } from "lucide-react";

export function PhasePlaceholder({
  title,
  description,
  phase,
}: {
  title: string;
  description: string;
  phase: string;
}) {
  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-medium text-[var(--primary)]">Ads Tracker</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-[var(--muted)]">
          {description}
        </p>
      </div>

      <section className="rounded-xl border border-[var(--border)] bg-white p-6 shadow-sm">
        <div className="flex items-start gap-4">
          <div className="rounded-lg bg-amber-50 p-2 text-amber-700">
            <Clock3 aria-hidden className="size-5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold">
              Belum diimplementasikan pada Phase 1
            </h2>
            <p className="mt-1 text-sm leading-6 text-[var(--muted)]">
              Halaman ini sudah ditempatkan dalam application shell, tetapi
              workflow bisnisnya menunggu approval untuk {phase}.
            </p>
          </div>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        {["Authentication", "Role authorization", "Application shell"].map(
          (item) => (
            <div
              className="rounded-xl border border-[var(--border)] bg-white p-4"
              key={item}
            >
              <CheckCircle2
                aria-hidden
                className="size-4 text-[var(--success)]"
              />
              <p className="mt-3 text-sm font-medium">{item}</p>
              <p className="mt-1 text-xs text-[var(--muted)]">
                Foundation tersedia
              </p>
            </div>
          ),
        )}
      </section>
    </div>
  );
}
