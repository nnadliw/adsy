"use client";

import {
  BarChart3,
  CircleHelp,
  FileChartColumn,
  FileSpreadsheet,
  LayoutDashboard,
  Link2,
  Megaphone,
  Settings,
  Upload,
  UsersRound,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { SignOutButton } from "@/components/auth/sign-out-button";

const navigation = [
  {
    label: null,
    items: [{ href: "/dashboard", label: "Dashboard", icon: LayoutDashboard }],
  },
  {
    label: "Tracking",
    items: [
      { href: "/tracking/pixel", label: "Analisa Pixel", icon: BarChart3 },
      { href: "/imports", label: "Import Website", icon: Upload },
      { href: "/unattributed", label: "Unattributed Data", icon: CircleHelp },
    ],
  },
  {
    label: "Report",
    items: [
      {
        href: "/reports/himpunan-all",
        label: "Himpunan All",
        icon: FileChartColumn,
      },
    ],
  },
  {
    label: "Master Data",
    items: [
      { href: "/master/ad-accounts", label: "Ad Accounts", icon: UsersRound },
      {
        href: "/master/meta-campaigns",
        label: "Meta Campaigns",
        icon: Megaphone,
      },
      {
        href: "/master/landing-pages",
        label: "Landing Pages",
        icon: FileSpreadsheet,
      },
      {
        href: "/master/attribution-mappings",
        label: "Attribution Mappings",
        icon: Link2,
      },
    ],
  },
] as const;

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 flex-col bg-[var(--sidebar)] px-4 py-5 text-white lg:flex">
      <div className="flex items-center gap-3 px-2">
        <div className="grid size-9 place-items-center rounded-lg bg-blue-500 text-xs font-bold">
          AT
        </div>
        <div>
          <p className="text-sm font-semibold">Ads Tracker</p>
          <p className="text-[11px] text-slate-400">Reconciliation System</p>
        </div>
      </div>

      <nav
        aria-label="Navigasi utama"
        className="mt-8 flex-1 space-y-6 overflow-y-auto"
      >
        {navigation.map((section, index) => (
          <div key={section.label ?? `primary-${index}`}>
            {section.label ? (
              <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
                {section.label}
              </p>
            ) : null}
            <div className="space-y-1">
              {section.items.map((item) => {
                const isActive =
                  pathname === item.href ||
                  pathname.startsWith(`${item.href}/`);
                const Icon = item.icon;

                return (
                  <Link
                    className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${
                      isActive
                        ? "bg-blue-600 font-medium text-white"
                        : "text-slate-300 hover:bg-white/8 hover:text-white"
                    }`}
                    href={item.href}
                    key={item.href}
                  >
                    <Icon aria-hidden className="size-4" />
                    {item.label}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="space-y-1 border-t border-white/10 pt-4">
        <Link
          className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-slate-300 transition hover:bg-white/8 hover:text-white"
          href="/settings"
        >
          <Settings aria-hidden className="size-4" />
          Settings
        </Link>
        <SignOutButton />
      </div>
    </aside>
  );
}
