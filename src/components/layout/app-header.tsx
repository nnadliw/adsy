import { CalendarDays, ShieldCheck } from "lucide-react";

import { formatBusinessDateTime } from "@/lib/datetime";
import type { UserRole } from "@/modules/auth/permissions";

export function AppHeader({
  user,
}: {
  user: { name: string; email: string; role: UserRole };
}) {
  return (
    <header className="sticky top-0 z-10 flex h-16 items-center justify-between border-b border-[var(--border)] bg-white/95 px-6 backdrop-blur lg:px-8">
      <div>
        <p className="text-xs text-[var(--muted)]">Workspace operasional</p>
        <p className="text-sm font-semibold">
          Ads Performance & Reconciliation
        </p>
      </div>
      <div className="flex items-center gap-5">
        <div className="hidden items-center gap-2 text-xs text-[var(--muted)] md:flex">
          <CalendarDays aria-hidden className="size-4" />
          {formatBusinessDateTime(new Date())} WIB
        </div>
        <div className="flex items-center gap-3 border-l border-[var(--border)] pl-5">
          <div className="grid size-9 place-items-center rounded-full bg-blue-50 text-sm font-semibold text-blue-700">
            {user.name.slice(0, 1).toUpperCase()}
          </div>
          <div className="hidden sm:block">
            <p className="max-w-40 truncate text-sm font-medium">{user.name}</p>
            <p className="flex items-center gap-1 text-[11px] text-[var(--muted)]">
              <ShieldCheck aria-hidden className="size-3" /> {user.role}
            </p>
          </div>
        </div>
      </div>
    </header>
  );
}
