"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { formatRupiah } from "@/lib/money";
import { formatBusinessDateDisplay } from "@/modules/snapshots/presentation/formatters";
import type {
  DailyReportRow,
  PaginatedReport,
} from "@/modules/reports/application/daily-report-queries";
import { Pagination } from "@/components/ui/pagination";
import Link from "next/link";

export interface HimpunanReportClientProps {
  landingPages: Array<{ id: string; name: string; status: string }>;
  reportData: PaginatedReport<DailyReportRow>;
  error?: string | null;
  filters: {
    lp?: string;
    dateFrom?: string;
    dateTo?: string;
    page?: number;
  };
}

function renderMoney(val: string | null): string {
  if (val === null) return "—";
  try {
    const bn = BigInt(val);
    if (bn < 0n) {
      return `-${formatRupiah(-bn)}`;
    }
    return formatRupiah(bn);
  } catch {
    return "—";
  }
}

function renderCount(val: number | null): string {
  if (val === null) return "—";
  return val.toLocaleString("id-ID");
}

function renderRatio(val: string | null): string {
  if (val === null) return "—";
  return val.replace(".", ",");
}

function renderAcquisitionGap(val: number | null): string {
  if (val === null) return "—";
  return val.toString();
}

export function HimpunanReportClient({
  landingPages,
  reportData,
  error,
  filters,
}: HimpunanReportClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isExporting, setIsExporting] = useState(false);

  const hasActiveFilters = Boolean(
    filters.lp || filters.dateFrom || filters.dateTo,
  );

  const updateFilter = (key: "lp" | "dateFrom" | "dateTo", value: string) => {
    const params = new URLSearchParams(searchParams?.toString() ?? "");
    if (value) {
      params.set(key, value);
    } else {
      params.delete(key);
    }
    params.delete("page");
    router.replace(`/reports/himpunan-all?${params.toString()}`);
  };

  const handleResetFilters = () => {
    router.replace("/reports/himpunan-all");
  };

  const handleExport = async () => {
    try {
      setIsExporting(true);
      const params = new URLSearchParams(searchParams?.toString() ?? "");
      params.delete("page");

      const response = await fetch(`/api/reports/himpunan-all/export?${params.toString()}`);
      if (!response.ok) {
        throw new Error(await response.text());
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;

      let filename = "himpunan-all.xlsx";
      const contentDisposition = response.headers.get("Content-Disposition");
      if (contentDisposition && contentDisposition.includes("filename=")) {
        filename = contentDisposition.split("filename=")[1].replace(/"/g, "");
      } else if (filters.dateFrom && filters.dateTo) {
        filename = `himpunan-all_${filters.dateFrom}_${filters.dateTo}.xlsx`;
      } else if (filters.dateFrom) {
        filename = `himpunan-all_${filters.dateFrom}.xlsx`;
      }

      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err: unknown) {
      alert("Gagal mengekspor data: " + (err instanceof Error ? err.message : String(err)));
    } finally {
      setIsExporting(false);
    }
  };

  const buildDetailUrl = (
    rowBusinessDate: string,
    rowLandingPageId: string,
  ) => {
    const params = new URLSearchParams();
    if (filters.lp) params.set("fromLp", filters.lp);
    if (filters.dateFrom) params.set("fromDateFrom", filters.dateFrom);
    if (filters.dateTo) params.set("fromDateTo", filters.dateTo);
    const currentPage = searchParams?.get("page");
    if (currentPage) params.set("fromPage", currentPage);

    const query = params.toString();
    const base = `/reports/daily/${rowBusinessDate}/${rowLandingPageId}`;
    return query ? `${base}?${query}` : base;
  };

  const buildAuditUrl = (
    rowBusinessDate: string,
    rowLandingPageId: string,
    metric: string,
  ) => {
    const params = new URLSearchParams();
    params.set("landingPageId", rowLandingPageId);
    params.set("businessDate", rowBusinessDate);
    params.set("metric", metric);
    params.set("from", "himpunan");

    if (filters.lp) params.set("fromLp", filters.lp);
    if (filters.dateFrom) params.set("fromDateFrom", filters.dateFrom);
    if (filters.dateTo) params.set("fromDateTo", filters.dateTo);
    const currentPage = searchParams?.get("page");
    if (currentPage) params.set("fromPage", currentPage);

    return `/reports/transactions?${params.toString()}`;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Himpunan All
          </h1>
          <p className="text-sm text-slate-500">
            Laporan rekonsiliasi harian data website dan iklan Meta.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleExport}
            disabled={isExporting}
            className="inline-flex items-center gap-2 rounded-md bg-emerald-600 px-3 py-2 text-sm font-semibold text-white shadow-sm hover:bg-emerald-500 disabled:opacity-50"
          >
            {isExporting ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
            ) : (
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
            )}
            Export Excel
          </button>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="text-sm font-medium text-blue-600 hover:text-blue-500 hover:underline"
            >
              Reset Filter
            </button>
          )}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="grid grid-cols-1 gap-4 rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-3">
        <div>
          <label
            htmlFor="lp-select"
            className="block text-xs font-semibold text-slate-700"
          >
            Landing Page
          </label>
          <select
            id="lp-select"
            value={filters.lp || ""}
            onChange={(e) => updateFilter("lp", e.target.value)}
            className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          >
            <option value="">Semua Landing Page</option>
            {landingPages.map((lp) => (
              <option key={lp.id} value={lp.id}>
                {lp.name}
                {lp.status === "INACTIVE" ? " (Nonaktif)" : ""}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="date-from-input"
            className="block text-xs font-semibold text-slate-700"
          >
            Tanggal Dari
          </label>
          <input
            id="date-from-input"
            type="date"
            value={filters.dateFrom || ""}
            onChange={(e) => updateFilter("dateFrom", e.target.value)}
            className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>

        <div>
          <label
            htmlFor="date-to-input"
            className="block text-xs font-semibold text-slate-700"
          >
            Tanggal Sampai
          </label>
          <input
            id="date-to-input"
            type="date"
            value={filters.dateTo || ""}
            onChange={(e) => updateFilter("dateTo", e.target.value)}
            className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>
      </div>

      {/* Error Alert */}
      {error && (
        <div
          role="alert"
          className="rounded-md border border-amber-200 bg-amber-50 p-4 text-sm font-medium text-amber-800"
        >
          {error}
        </div>
      )}

      {/* Legend */}
      <p className="text-xs text-slate-500">
        * Tanda <span className="font-semibold">—</span> menunjukkan data belum
        tersedia dari sumber terkait (belum ada data import website atau belum
        ada snapshot pixel).
      </p>

      {/* Main Table / Empty State */}
      {reportData.rows.length === 0 && !error ? (
        hasActiveFilters ? (
          <div className="rounded-lg border border-slate-200 bg-white p-12 text-center shadow-sm">
            <h3 className="text-base font-semibold text-slate-900">
              Tidak ada data yang sesuai dengan filter yang dipilih.
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Silakan sesuaikan tanggal atau pilihan Landing Page Anda.
            </p>
            <button
              type="button"
              onClick={handleResetFilters}
              className="mt-4 inline-flex items-center rounded-md bg-blue-600 px-3 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-500"
            >
              Reset Filter
            </button>
          </div>
        ) : (
          <div className="rounded-lg border border-slate-200 bg-white p-12 text-center shadow-sm">
            <h3 className="text-base font-semibold text-slate-900">
              Belum ada data laporan Himpunan All.
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Data akan muncul otomatis setelah Import Website atau Snapshot
              Pixel tersedia.
            </p>
          </div>
        )
      ) : reportData.rows.length > 0 ? (
        <div className="space-y-4">
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
            <table className="min-w-full divide-y divide-slate-200 text-xs text-slate-700">
              <thead>
                {/* Grouped Header Tier 1 */}
                <tr className="border-b border-slate-200 text-slate-900">
                  <th
                    colSpan={2}
                    scope="colgroup"
                    className="sm:sticky sm:left-0 z-20 border-r border-slate-200 bg-slate-100 px-3 py-2.5 text-left font-semibold"
                  >
                    Identitas
                  </th>
                  <th
                    colSpan={6}
                    scope="colgroup"
                    className="border-r border-slate-200 bg-blue-50/70 px-3 py-2.5 text-center font-semibold text-blue-950"
                  >
                    Pendapatan & Nilai Konversi
                  </th>
                  <th
                    colSpan={6}
                    scope="colgroup"
                    className="border-r border-slate-200 bg-emerald-50/70 px-3 py-2.5 text-center font-semibold text-emerald-950"
                  >
                    Akuisisi & Leads
                  </th>
                  <th
                    colSpan={5}
                    scope="colgroup"
                    className="bg-purple-50/70 px-3 py-2.5 text-center font-semibold text-purple-950"
                  >
                    Biaya & Efisiensi
                  </th>
                </tr>

                {/* Specific Columns Tier 2 */}
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-700">
                  {/* Identitas (2 columns) */}
                  <th
                    scope="col"
                    className="sm:sticky sm:left-0 z-10 w-[95px] min-w-[95px] border-r border-slate-200 bg-slate-50 px-3 py-2 text-left"
                  >
                    Tanggal
                  </th>
                  <th
                    scope="col"
                    className="sm:sticky sm:left-[95px] z-10 w-[150px] min-w-[150px] border-r border-slate-200 bg-slate-50 px-3 py-2 text-left shadow-[2px_0_4px_-2px_rgba(0,0,0,0.06)]"
                  >
                    Landing Page
                  </th>

                  {/* Pendapatan & Nilai Konversi (6 columns) */}
                  <th
                    scope="col"
                    className="whitespace-nowrap px-3 py-2 text-right"
                  >
                    Success Revenue
                  </th>
                  <th
                    scope="col"
                    className="whitespace-nowrap px-3 py-2 text-right"
                  >
                    Waiting Revenue
                  </th>
                  <th
                    scope="col"
                    className="whitespace-nowrap px-3 py-2 text-right"
                  >
                    Website Revenue
                  </th>
                  <th
                    scope="col"
                    className="whitespace-nowrap px-3 py-2 text-right"
                  >
                    Meta Conversion Value
                  </th>
                  <th
                    scope="col"
                    className="whitespace-nowrap px-3 py-2 text-right"
                  >
                    Conversion Value Gap
                  </th>
                  <th
                    scope="col"
                    className="whitespace-nowrap border-r border-slate-200 px-3 py-2 text-right"
                  >
                    Success Revenue Rate
                  </th>

                  {/* Akuisisi & Leads (6 columns) */}
                  <th
                    scope="col"
                    className="whitespace-nowrap px-3 py-2 text-right"
                  >
                    Success Leads
                  </th>
                  <th
                    scope="col"
                    className="whitespace-nowrap px-3 py-2 text-right"
                  >
                    Waiting Leads
                  </th>
                  <th
                    scope="col"
                    className="whitespace-nowrap px-3 py-2 text-right"
                  >
                    Website Acquisition
                  </th>
                  <th
                    scope="col"
                    className="whitespace-nowrap px-3 py-2 text-right"
                  >
                    Meta Leads
                  </th>
                  <th
                    scope="col"
                    className="whitespace-nowrap px-3 py-2 text-right"
                  >
                    Acquisition Gap
                  </th>
                  <th
                    scope="col"
                    className="whitespace-nowrap border-r border-slate-200 px-3 py-2 text-right"
                  >
                    Success Acquisition Rate
                  </th>

                  {/* Biaya & Efisiensi (5 columns) */}
                  <th
                    scope="col"
                    className="whitespace-nowrap px-3 py-2 text-right"
                  >
                    Spend
                  </th>
                  <th
                    scope="col"
                    className="whitespace-nowrap px-3 py-2 text-right"
                  >
                    Spend Rate
                  </th>
                  <th
                    scope="col"
                    className="whitespace-nowrap px-3 py-2 text-right"
                  >
                    Meta ROAS
                  </th>
                  <th
                    scope="col"
                    className="whitespace-nowrap px-3 py-2 text-right"
                  >
                    Website ROAS
                  </th>
                  <th
                    scope="col"
                    className="whitespace-nowrap px-3 py-2 text-right"
                  >
                    Success ROAS
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100 bg-white">
                {reportData.rows.map((row) => (
                  <tr
                    key={`${row.landingPageId}_${row.businessDate}`}
                    className="hover:bg-slate-50/80 transition-colors"
                  >
                    {/* Sticky Identifiers */}
                    <td className="sm:sticky sm:left-0 z-10 w-[95px] min-w-[95px] whitespace-nowrap border-r border-slate-200 bg-white px-3 py-2 font-medium text-slate-900 group-hover:bg-slate-50">
                      {formatBusinessDateDisplay(row.businessDate)}
                    </td>
                    <td className="sm:sticky sm:left-[95px] z-10 w-[150px] min-w-[150px] whitespace-nowrap border-r border-slate-200 bg-white px-3 py-2 font-medium text-slate-800 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.06)] group-hover:bg-slate-50">
                      <Link
                        href={buildDetailUrl(
                          row.businessDate,
                          row.landingPageId,
                        )}
                        className="text-blue-600 hover:text-blue-800 hover:underline"
                      >
                        {row.landingPageName}
                      </Link>
                    </td>

                    {/* Pendapatan & Nilai Konversi */}
                    <td className="whitespace-nowrap px-3 py-2 text-right">
                      {row.successRevenue !== null ? (
                        <Link
                          href={buildAuditUrl(
                            row.businessDate,
                            row.landingPageId,
                            "successRevenue",
                          )}
                          className="text-blue-600 hover:text-blue-800 hover:underline"
                        >
                          {renderMoney(row.successRevenue)}
                        </Link>
                      ) : (
                        renderMoney(null)
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right">
                      {row.waitingRevenue !== null ? (
                        <Link
                          href={buildAuditUrl(
                            row.businessDate,
                            row.landingPageId,
                            "waitingRevenue",
                          )}
                          className="text-blue-600 hover:text-blue-800 hover:underline"
                        >
                          {renderMoney(row.waitingRevenue)}
                        </Link>
                      ) : (
                        renderMoney(null)
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right font-medium">
                      {row.websiteRevenue !== null ? (
                        <Link
                          href={buildAuditUrl(
                            row.businessDate,
                            row.landingPageId,
                            "websiteRevenue",
                          )}
                          className="text-blue-600 hover:text-blue-800 hover:underline"
                        >
                          {renderMoney(row.websiteRevenue)}
                        </Link>
                      ) : (
                        renderMoney(null)
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right">
                      {renderMoney(row.metaConversionValue)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right">
                      {renderMoney(row.conversionValueGap)}
                    </td>
                    <td className="whitespace-nowrap border-r border-slate-200 px-3 py-2 text-right">
                      {renderRatio(row.successRevenueRate)}
                    </td>

                    {/* Akuisisi & Leads */}
                    <td className="whitespace-nowrap px-3 py-2 text-right">
                      {row.successLeads !== null ? (
                        <Link
                          href={buildAuditUrl(
                            row.businessDate,
                            row.landingPageId,
                            "successLeads",
                          )}
                          className="text-blue-600 hover:text-blue-800 hover:underline"
                        >
                          {renderCount(row.successLeads)}
                        </Link>
                      ) : (
                        renderCount(null)
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right">
                      {row.waitingLeads !== null ? (
                        <Link
                          href={buildAuditUrl(
                            row.businessDate,
                            row.landingPageId,
                            "waitingLeads",
                          )}
                          className="text-blue-600 hover:text-blue-800 hover:underline"
                        >
                          {renderCount(row.waitingLeads)}
                        </Link>
                      ) : (
                        renderCount(null)
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right font-medium">
                      {row.websiteAcquisition !== null ? (
                        <Link
                          href={buildAuditUrl(
                            row.businessDate,
                            row.landingPageId,
                            "webLeads",
                          )}
                          className="text-blue-600 hover:text-blue-800 hover:underline"
                        >
                          {renderCount(row.websiteAcquisition)}
                        </Link>
                      ) : (
                        renderCount(null)
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right">
                      {renderCount(row.metaLeads)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right">
                      {renderAcquisitionGap(row.acquisitionGap)}
                    </td>
                    <td className="whitespace-nowrap border-r border-slate-200 px-3 py-2 text-right">
                      {renderRatio(row.successAcquisitionRate)}
                    </td>

                    {/* Biaya & Efisiensi */}
                    <td className="whitespace-nowrap px-3 py-2 text-right">
                      {renderMoney(row.spend)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right">
                      {renderRatio(row.spendRate)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right">
                      {renderRatio(row.metaRoas)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right">
                      {renderRatio(row.websiteRoas)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right">
                      {renderRatio(row.successRoas)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination Component */}
          <Pagination totalPages={reportData.totalPages} />
        </div>
      ) : null}
    </div>
  );
}
