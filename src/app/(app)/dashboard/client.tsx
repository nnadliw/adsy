"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { formatRupiah } from "@/lib/money";
import type { DashboardReport } from "@/modules/reports/application/dashboard-queries";

export interface DashboardClientProps {
  report: DashboardReport;
}

function renderMoney(val: string | null): string {
  if (val === null) return "—";
  try {
    const bn = BigInt(val);
    if (bn < 0n) return `-${formatRupiah(-bn)}`;
    return formatRupiah(bn);
  } catch {
    return "—";
  }
}

function renderCount(val: number | null): string {
  if (val === null) return "—";
  return val.toLocaleString("id-ID");
}

function renderGap(val: number | null): string {
  if (val === null) return "—";
  return val.toLocaleString("id-ID");
}

function renderRatio(val: string | null): string {
  if (val === null) return "—";
  return val.replace(".", ",");
}

function formatBusinessDateDDMMYYYY(dateStr: string): string {
  const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return dateStr;
  const [, y, m, d] = match;
  return `${d}-${m}-${y}`;
}

function formatSnapshotTimestamp(ts: string | null): string {
  if (!ts) return "—";
  const match = ts.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (match) {
    const [, y, m, d, hh, mm] = match;
    return `${d}-${m}-${y} ${hh}:${mm}`;
  }
  return ts;
}

export function DashboardClient({ report }: DashboardClientProps) {
  const router = useRouter();

  // Attention banner determination
  let attentionMessage: string | null = null;
  if (
    report.completeness.websiteState === "MISSING" &&
    report.completeness.metaState === "MISSING"
  ) {
    attentionMessage =
      "Data Website dan Snapshot Meta belum tersedia untuk tanggal ini.";
  } else if (report.completeness.websiteState === "MISSING") {
    attentionMessage =
      "Data Meta sudah tersedia, tetapi data Website belum diimpor.";
  } else if (report.completeness.metaState === "MISSING") {
    attentionMessage =
      "Data Website sudah tersedia, tetapi Snapshot Meta belum tersedia.";
  } else if (
    report.completeness.websiteState === "PARTIAL" ||
    report.completeness.metaState === "PARTIAL"
  ) {
    attentionMessage =
      "Data untuk sebagian Landing Page belum lengkap. Periksa status Landing Page di bawah.";
  }

  // Completeness badge helpers
  const getWebsiteBadge = (state: "COMPLETE" | "PARTIAL" | "MISSING") => {
    switch (state) {
      case "COMPLETE":
        return {
          text: "Sudah diimpor",
          className: "bg-emerald-100 text-emerald-800 border-emerald-200",
        };
      case "PARTIAL":
        return {
          text: "Diimpor sebagian",
          className: "bg-amber-100 text-amber-800 border-amber-200",
        };
      case "MISSING":
        return {
          text: "Belum diimpor",
          className: "bg-rose-100 text-rose-800 border-rose-200",
        };
    }
  };

  const getMetaBadge = (state: "COMPLETE" | "PARTIAL" | "MISSING") => {
    switch (state) {
      case "COMPLETE":
        return {
          text: "Snapshot tersedia",
          className: "bg-emerald-100 text-emerald-800 border-emerald-200",
        };
      case "PARTIAL":
        return {
          text: "Snapshot sebagian",
          className: "bg-amber-100 text-amber-800 border-amber-200",
        };
      case "MISSING":
        return {
          text: "Snapshot belum tersedia",
          className: "bg-rose-100 text-rose-800 border-rose-200",
        };
    }
  };

  const websiteBadge = getWebsiteBadge(report.completeness.websiteState);
  const metaBadge = getMetaBadge(report.completeness.metaState);

  const isUniverseEmpty = report.completeness.relevantLandingPageCount === 0;

  return (
    <div className="space-y-6 p-4 sm:p-6 max-w-7xl mx-auto">
      {/* Header with Title and Date Picker */}
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Tanggal Bisnis:{" "}
            <span className="font-semibold text-foreground">
              {formatBusinessDateDDMMYYYY(report.selectedDate)}
            </span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label
            htmlFor="dashboard-date"
            className="text-sm font-medium text-muted-foreground"
          >
            Pilih Tanggal:
          </label>
          <input
            id="dashboard-date"
            type="date"
            value={report.selectedDate}
            onChange={(e) => {
              if (e.target.value) {
                router.push(`/dashboard?date=${e.target.value}`);
              }
            }}
            className="border rounded-md px-3 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </header>

      {/* Operational Attention Banner */}
      {attentionMessage && (
        <section
          aria-live="polite"
          className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
        >
          {attentionMessage}
        </section>
      )}

      {/* Primary Empty State if Universe is Empty */}
      {isUniverseEmpty && (
        <section
          role="region"
          aria-label="Informasi Universe"
          className="rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900"
        >
          <p className="font-semibold">
            Tidak ada Landing Page yang relevan untuk tanggal ini.
          </p>
          <p className="mt-1 text-xs text-blue-700">
            Tidak ada bukti import, transaksi, atau snapshot valid untuk tanggal
            yang dipilih.
          </p>
        </section>
      )}

      {/* Completeness / Freshness Section */}
      <section aria-labelledby="completeness-heading" className="space-y-3">
        <h2 id="completeness-heading" className="text-lg font-semibold">
          Status Kelengkapan Data
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Website Status Card */}
          <div className="rounded-lg border bg-white p-4 shadow-sm space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-muted-foreground">
                Data Website
              </span>
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${websiteBadge.className}`}
              >
                {websiteBadge.text}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              {report.completeness.websiteKnownLandingPageCount} dari{" "}
              {report.completeness.relevantLandingPageCount} Landing Page sudah
              diimpor
            </p>
          </div>

          {/* Meta Status Card */}
          <div className="rounded-lg border bg-white p-4 shadow-sm space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-muted-foreground">
                Snapshot Meta
              </span>
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${metaBadge.className}`}
              >
                {metaBadge.text}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              {report.completeness.metaKnownLandingPageCount} dari{" "}
              {report.completeness.relevantLandingPageCount} Landing Page
              memiliki snapshot
            </p>
          </div>
        </div>
      </section>

      {/* Snapshot Context Area */}
      <section
        aria-labelledby="snapshot-context-heading"
        className="rounded-lg border bg-muted/30 p-3 text-xs text-muted-foreground flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
      >
        <div className="flex items-center gap-2">
          <span className="font-medium text-foreground">
            {report.latestSnapshotContext.authoritativeSnapshotCount} snapshot
            authoritative digunakan.
          </span>
        </div>
        <div>
          <span>
            {report.latestSnapshotContext.latestCapturedAt
              ? `Snapshot terbaru: ${formatSnapshotTimestamp(report.latestSnapshotContext.latestCapturedAt)}`
              : "Snapshot terbaru: —"}
          </span>
        </div>
      </section>

      {/* KPI Groups */}
      <section aria-labelledby="kpi-heading" className="space-y-6">
        <h2 id="kpi-heading" className="sr-only">
          Ringkasan Metrik
        </h2>

        {/* Group A: Ringkasan Utama */}
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
            Ringkasan Utama
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-lg border bg-white p-4 shadow-sm space-y-1">
              <span className="text-xs text-muted-foreground font-medium">
                Website Revenue
              </span>
              <p className="text-xl font-bold tabular-nums">
                {renderMoney(report.overview.websiteRevenue)}
              </p>
            </div>
            <div className="rounded-lg border bg-white p-4 shadow-sm space-y-1">
              <span className="text-xs text-muted-foreground font-medium">
                Spend
              </span>
              <p className="text-xl font-bold tabular-nums">
                {renderMoney(report.overview.adSpend)}
              </p>
            </div>
            <div className="rounded-lg border bg-white p-4 shadow-sm space-y-1">
              <span className="text-xs text-muted-foreground font-medium">
                Website Acquisition
              </span>
              <p className="text-xl font-bold tabular-nums">
                {renderCount(report.overview.webLeads)}
              </p>
            </div>
            <div className="rounded-lg border bg-white p-4 shadow-sm space-y-1">
              <span className="text-xs text-muted-foreground font-medium">
                Meta Leads
              </span>
              <p className="text-xl font-bold tabular-nums">
                {renderCount(report.overview.metaLeads)}
              </p>
            </div>
          </div>
        </div>

        {/* Group B: Rekonsiliasi */}
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
            Rekonsiliasi
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-lg border bg-white p-4 shadow-sm space-y-1">
              <span className="text-xs text-muted-foreground font-medium">
                Tracking Gap
              </span>
              <p className="text-xl font-bold tabular-nums">
                {renderGap(report.overview.trackingGap)}
              </p>
            </div>
            <div className="rounded-lg border bg-white p-4 shadow-sm space-y-1">
              <span className="text-xs text-muted-foreground font-medium">
                Meta Conversion Value
              </span>
              <p className="text-xl font-bold tabular-nums">
                {renderMoney(report.overview.metaConversionValue)}
              </p>
            </div>
          </div>
        </div>

        {/* Group C: Efisiensi */}
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
            Efisiensi
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-lg border bg-white p-4 shadow-sm space-y-1">
              <span className="text-xs text-muted-foreground font-medium">
                Meta ROAS
              </span>
              <p className="text-xl font-bold tabular-nums">
                {renderRatio(report.roas.metaRoas)}
              </p>
            </div>
            <div className="rounded-lg border bg-white p-4 shadow-sm space-y-1">
              <span className="text-xs text-muted-foreground font-medium">
                Website ROAS
              </span>
              <p className="text-xl font-bold tabular-nums">
                {renderRatio(report.roas.websiteRoas)}
              </p>
            </div>
            <div className="rounded-lg border bg-white p-4 shadow-sm space-y-1">
              <span className="text-xs text-muted-foreground font-medium">
                Success ROAS
              </span>
              <p className="text-xl font-bold tabular-nums">
                {renderRatio(report.roas.successRoas)}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Landing Page Operational Status Table */}
      <section aria-labelledby="lp-status-heading" className="space-y-3">
        <h2 id="lp-status-heading" className="text-lg font-semibold">
          Status Operasional Landing Page
        </h2>
        <div className="rounded-lg border bg-white overflow-x-auto">
          <table className="w-full text-sm text-left">
            <caption className="sr-only">
              Status Operasional Landing Page
            </caption>
            <thead className="bg-muted/50 text-muted-foreground border-b">
              <tr>
                <th scope="col" className="p-3 font-medium">
                  Landing Page
                </th>
                <th scope="col" className="p-3 font-medium">
                  Website
                </th>
                <th scope="col" className="p-3 font-medium">
                  Meta Snapshot
                </th>
                <th scope="col" className="p-3 font-medium text-center">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {report.landingPageRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="p-4 text-center text-muted-foreground text-sm"
                  >
                    Tidak ada Landing Page yang relevan untuk tanggal ini.
                  </td>
                </tr>
              ) : (
                report.landingPageRows.map((row) => {
                  return (
                    <tr
                      key={row.landingPageId}
                      className="hover:bg-muted/30 transition-colors"
                    >
                      <th
                        scope="row"
                        className="p-3 font-medium text-foreground text-left"
                      >
                        {row.landingPageName}
                      </th>
                      <td className="p-3">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${
                            row.hasWebsiteData
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-rose-100 text-rose-800"
                          }`}
                        >
                          {row.hasWebsiteData ? "Sudah diimpor" : "Belum diimpor"}
                        </span>
                      </td>
                      <td className="p-3">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${
                            row.hasMetaSnapshot
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-rose-100 text-rose-800"
                          }`}
                        >
                          {row.hasMetaSnapshot ? "Tersedia" : "Belum tersedia"}
                        </span>
                      </td>
                      <td className="p-3 text-center">
                        {row.hasWebsiteData && row.hasMetaSnapshot ? (
                          <Link
                            href={`/reports/himpunan-all?lp=${row.landingPageId}&dateFrom=${report.selectedDate}&dateTo=${report.selectedDate}`}
                            className="text-blue-600 hover:underline font-medium text-xs sm:text-sm"
                            aria-label={`Lihat Laporan untuk ${row.landingPageName}`}
                          >
                            Lihat Laporan
                          </Link>
                        ) : !row.hasWebsiteData && !row.hasMetaSnapshot ? (
                          <div className="flex items-center justify-center gap-2">
                            <Link
                              href="/imports"
                              className="text-blue-600 hover:underline font-medium text-xs sm:text-sm"
                              aria-label={`Import Website untuk ${row.landingPageName}`}
                            >
                              Import Website
                            </Link>
                            <span className="text-muted-foreground">|</span>
                            <Link
                              href="/tracking/pixel"
                              className="text-blue-600 hover:underline font-medium text-xs sm:text-sm"
                              aria-label={`Buat Snapshot untuk ${row.landingPageName}`}
                            >
                              Buat Snapshot
                            </Link>
                          </div>
                        ) : !row.hasWebsiteData ? (
                          <Link
                            href="/imports"
                            className="text-blue-600 hover:underline font-medium text-xs sm:text-sm"
                            aria-label={`Import Website untuk ${row.landingPageName}`}
                          >
                            Import Website
                          </Link>
                        ) : (
                          <Link
                            href="/tracking/pixel"
                            className="text-blue-600 hover:underline font-medium text-xs sm:text-sm"
                            aria-label={`Buat Snapshot untuk ${row.landingPageName}`}
                          >
                            Buat Snapshot
                          </Link>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Campaign Performance Table */}
      <section aria-labelledby="campaign-table-heading" className="space-y-3">
        <h2 id="campaign-table-heading" className="text-lg font-semibold">
          Kinerja Campaign
        </h2>
        <div className="rounded-lg border bg-white overflow-x-auto">
          <table className="w-full min-w-[800px] text-sm text-left">
            <caption className="sr-only">
              Kinerja Campaign dari Snapshot Meta
            </caption>
            <thead className="bg-muted/50 text-muted-foreground border-b">
              <tr>
                <th scope="col" className="p-3 font-medium">
                  Ad Account
                </th>
                <th scope="col" className="p-3 font-medium">
                  Campaign
                </th>
                <th scope="col" className="p-3 font-medium text-right">
                  Meta Leads
                </th>
                <th scope="col" className="p-3 font-medium text-right">
                  WEB Saat Snapshot
                </th>
                <th scope="col" className="p-3 font-medium text-right">
                  Tracking Gap
                </th>
                <th scope="col" className="p-3 font-medium text-right">
                  Spend
                </th>
                <th scope="col" className="p-3 font-medium text-right">
                  Meta Conversion Value
                </th>
                <th scope="col" className="p-3 font-medium text-right">
                  Meta ROAS
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {report.campaignRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="p-4 text-center text-muted-foreground text-sm"
                  >
                    Belum ada data campaign dari Snapshot Meta untuk tanggal
                    ini.
                  </td>
                </tr>
              ) : (
                report.campaignRows.map((cRow, idx) => (
                  <tr
                    key={`${cRow.adAccountId}-${cRow.metaCampaignId}-${idx}`}
                    className="hover:bg-muted/30 transition-colors"
                  >
                    <td className="p-3 font-medium text-foreground">
                      {cRow.adAccountName}
                    </td>
                    <td className="p-3 text-muted-foreground">
                      {cRow.campaignName}
                    </td>
                    <td className="p-3 text-right tabular-nums">
                      {renderCount(cRow.metaLeads)}
                    </td>
                    <td className="p-3 text-right tabular-nums">
                      {renderCount(cRow.webLeads)}
                    </td>
                    <td className="p-3 text-right tabular-nums">
                      {renderGap(cRow.gap)}
                    </td>
                    <td className="p-3 text-right tabular-nums">
                      {renderMoney(cRow.spend)}
                    </td>
                    <td className="p-3 text-right tabular-nums">
                      {renderMoney(cRow.metaConversionValue)}
                    </td>
                    <td className="p-3 text-right tabular-nums">
                      {renderRatio(cRow.metaRoas)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
