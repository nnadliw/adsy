import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PhasePlaceholder } from "@/components/foundation/phase-placeholder";

type PageDefinition = {
  title: string;
  description: string;
  phase: string;
};

const pages: Record<string, PageDefinition> = {
  dashboard: {
    title: "Dashboard",
    description:
      "Ringkasan performa harian akan menggunakan latest valid frozen snapshot state.",
    phase: "Phase 6 — Reporting",
  },
  "tracking/pixel": {
    title: "Analisa Pixel",
    description:
      "Input Meta cumulative dan website counters frozen akan tersedia setelah import foundation selesai.",
    phase: "Phase 5 — Analisa Pixel",
  },
  imports: {
    title: "Import Website",
    description:
      "Upload, preview, validation, dan idempotent transaction upsert belum diaktifkan.",
    phase: "Phase 3 — Website Import",
  },
  unattributed: {
    title: "Unattributed Data",
    description:
      "Unknown exact UTM signatures akan direview di sini tanpa fuzzy attribution.",
    phase: "Phase 4 — Unattributed Workflow",
  },
  "reports/himpunan-all": {
    title: "Himpunan All",
    description:
      "Laporan harian agregat akan membedakan COMPLETE dan INCOMPLETE.",
    phase: "Phase 6 — Reporting",
  },
  "master/ad-accounts": {
    title: "Ad Accounts",
    description:
      "Master data Ad Account dan lifecycle deactivation belum diaktifkan.",
    phase: "Phase 2 — Master Data",
  },
  "master/meta-campaigns": {
    title: "Meta Campaigns",
    description: "Relasi campaign, account, dan landing page belum diaktifkan.",
    phase: "Phase 2 — Master Data",
  },
  "master/landing-pages": {
    title: "Landing Pages",
    description: "Expected Landing Page dan freshness state belum diaktifkan.",
    phase: "Phase 2 — Master Data",
  },
  settings: {
    title: "Settings",
    description:
      "Pengaturan user dan aplikasi akan tersedia sesuai permission ADMIN.",
    phase: "Phase 7 — Hardening",
  },
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ segments: string[] }>;
}): Promise<Metadata> {
  const { segments } = await params;
  const page = pages[segments.join("/")];
  return { title: page?.title ?? "Tidak ditemukan" };
}

export default async function ApplicationPage({
  params,
}: {
  params: Promise<{ segments: string[] }>;
}) {
  const { segments } = await params;
  const page = pages[segments.join("/")];

  if (!page) {
    notFound();
  }

  return <PhasePlaceholder {...page} />;
}
