"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { formatRupiah } from "@/lib/money";
import { formatBusinessDateDisplay } from "@/modules/snapshots/presentation/formatters";
import { formatBusinessDateTime } from "@/lib/datetime";
import { Pagination } from "@/components/ui/pagination";
import type {
  TransactionAuditRow,
  PaginatedReport,
  TransactionAuditMetric,
  TransactionAuditStatus,
  AttributionState,
} from "@/modules/reports/application/transaction-audit-queries";

export const METRIC_LABELS: Record<TransactionAuditMetric, string> = {
  webLeads: "Akuisisi Website",
  successLeads: "Akuisisi Success",
  waitingLeads: "Akuisisi Waiting",
  websiteRevenue: "Revenue Website",
  successRevenue: "Revenue Success",
  waitingRevenue: "Revenue Waiting",
  unattributed: "Transaksi Belum Teratribusi",
};

export interface TransactionAuditClientProps {
  reportData: PaginatedReport<TransactionAuditRow>;
  landingPageName: string | null;
  landingPageId?: string;
  businessDate?: string;
  dateFrom?: string;
  dateTo?: string;
  metric?: TransactionAuditMetric;
  status?: TransactionAuditStatus;
  attributionState?: AttributionState;
  invoiceIdSearch?: string;
  error?: string | null;
  errorType?: "missing_landing_page" | "invalid_request" | "backend_failure" | null;
  searchParams: { [key: string]: string | string[] | undefined };
}

function renderMoney(val: string | null | undefined): string {
  if (val === null || val === undefined) return "—";
  try {
    const bn = BigInt(val);
    if (bn < 0n) return `-${formatRupiah(-bn)}`;
    return formatRupiah(bn);
  } catch {
    return "—";
  }
}

function getSingleParam(param: string | string[] | undefined): string | undefined {
  if (Array.isArray(param)) return param[0];
  return param;
}

function buildReturnUrl(
  searchParams: { [key: string]: string | string[] | undefined },
  landingPageId?: string,
  businessDate?: string,
): { url: string; label: string } {
  const from = getSingleParam(searchParams.from);
  const fromLp = getSingleParam(searchParams.fromLp);
  const fromDateFrom = getSingleParam(searchParams.fromDateFrom);
  const fromDateTo = getSingleParam(searchParams.fromDateTo);
  const fromPage = getSingleParam(searchParams.fromPage);

  if (from === "daily" && landingPageId && businessDate) {
    const params = new URLSearchParams();
    if (fromLp) params.set("fromLp", fromLp);
    if (fromDateFrom) params.set("fromDateFrom", fromDateFrom);
    if (fromDateTo) params.set("fromDateTo", fromDateTo);
    if (fromPage) params.set("fromPage", fromPage);
    const query = params.toString();
    return {
      url: `/reports/daily/${businessDate}/${landingPageId}${query ? `?${query}` : ""}`,
      label: "Kembali ke Detail Harian",
    };
  }

  if (from === "himpunan") {
    const params = new URLSearchParams();
    if (fromLp) params.set("lp", fromLp);
    if (fromDateFrom) params.set("dateFrom", fromDateFrom);
    if (fromDateTo) params.set("dateTo", fromDateTo);
    if (fromPage) params.set("page", fromPage);
    const query = params.toString();
    return {
      url: `/reports/himpunan-all${query ? `?${query}` : ""}`,
      label: "Kembali ke Himpunan All",
    };
  }

  if (landingPageId && businessDate) {
    return {
      url: `/reports/daily/${businessDate}/${landingPageId}`,
      label: "Kembali ke Detail Harian",
    };
  }

  return {
    url: "/reports/himpunan-all",
    label: "Kembali ke Himpunan All",
  };
}

export function TransactionAuditClient({
  reportData,
  landingPageName,
  landingPageId,
  businessDate,
  dateFrom,
  dateTo,
  metric,
  status = "ALL",
  attributionState = "ALL",
  invoiceIdSearch = "",
  error,
  errorType,
  searchParams,
}: TransactionAuditClientProps) {
  const router = useRouter();
  const searchParamsInstance = useSearchParams();
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
  const [invoiceInput, setInvoiceInput] = useState(invoiceIdSearch);

  const toggleRow = (id: string) => {
    setExpandedRows((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const updateFilters = (newFilters: {
    status?: string;
    attributionState?: string;
    invoiceIdSearch?: string;
  }) => {
    const params = new URLSearchParams(searchParamsInstance?.toString() ?? "");

    if ("status" in newFilters) {
      if (newFilters.status && newFilters.status !== "ALL") {
        params.set("status", newFilters.status);
      } else {
        params.delete("status");
      }
    }

    if ("attributionState" in newFilters) {
      if (newFilters.attributionState && newFilters.attributionState !== "ALL") {
        params.set("attributionState", newFilters.attributionState);
      } else {
        params.delete("attributionState");
      }
    }

    if ("invoiceIdSearch" in newFilters) {
      const trimmed = newFilters.invoiceIdSearch?.trim();
      if (trimmed) {
        params.set("invoiceIdSearch", trimmed);
      } else {
        params.delete("invoiceIdSearch");
      }
    }

    params.delete("page");
    router.replace(`/reports/transactions?${params.toString()}`);
  };

  const handleResetFilters = () => {
    const params = new URLSearchParams(searchParamsInstance?.toString() ?? "");
    params.delete("status");
    params.delete("attributionState");
    params.delete("invoiceIdSearch");
    params.delete("metaCampaignId");
    params.delete("page");
    setInvoiceInput("");
    router.replace(`/reports/transactions?${params.toString()}`);
  };

  const handleInvoiceSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateFilters({ invoiceIdSearch: invoiceInput });
  };

  const backNav = buildReturnUrl(searchParams, landingPageId, businessDate);

  const hasActiveFilters = Boolean(
    (status && status !== "ALL") ||
      (attributionState && attributionState !== "ALL") ||
      invoiceIdSearch.trim(),
  );

  const dateDisplay = businessDate
    ? formatBusinessDateDisplay(businessDate)
    : dateFrom && dateTo
      ? `${formatBusinessDateDisplay(dateFrom)} s/d ${formatBusinessDateDisplay(dateTo)}`
      : "—";

  const metricLabel = metric ? METRIC_LABELS[metric] || metric : "—";

  return (
    <div className="space-y-6">
      {/* Header and Back Link */}
      <div>
        <Link
          href={backNav.url}
          className="mb-4 inline-block text-sm font-medium text-blue-600 hover:underline"
        >
          &larr; {backNav.label}
        </Link>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Audit Transaksi
            </h1>
            <p className="text-sm text-slate-500">
              Audit rincian dan provenansi transaksi website saat ini (current website truth).
            </p>
          </div>
          {hasActiveFilters && (
            <div>
              <button
                type="button"
                onClick={handleResetFilters}
                className="text-sm font-medium text-blue-600 hover:text-blue-500 hover:underline"
              >
                Reset Filter
              </button>
            </div>
          )}
        </div>

        {/* Audit Context Details */}
        <div className="mt-4 grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-white p-4 text-sm sm:grid-cols-4">
          <div>
            <span className="block text-xs font-semibold text-slate-500">Landing Page</span>
            <span className="font-medium text-slate-900">
              {landingPageName || (landingPageId ? landingPageId : "—")}
            </span>
          </div>
          <div>
            <span className="block text-xs font-semibold text-slate-500">Tanggal</span>
            <span className="font-medium text-slate-900">{dateDisplay}</span>
          </div>
          <div>
            <span className="block text-xs font-semibold text-slate-500">Metrik Diaudit</span>
            <span className="font-semibold text-blue-700">{metricLabel}</span>
          </div>
          <div>
            <span className="block text-xs font-semibold text-slate-500">Total Transaksi</span>
            <span className="font-medium text-slate-900">
              {reportData.total.toLocaleString("id-ID")}
            </span>
          </div>
        </div>

        {/* Current Truth Explanatory Banner */}
        <div className="mt-3 rounded-md bg-blue-50 p-3 text-xs text-blue-800 border border-blue-100">
          <span className="font-semibold">Catatan Provenansi:</span> Baris transaksi di bawah merepresentasikan data transaksi Website saat ini (current truth), bukan data snapshot historis.
        </div>
      </div>

      {/* Controlled State: Missing Landing Page */}
      {errorType === "missing_landing_page" && (
        <div className="rounded-lg border border-slate-200 bg-white p-12 text-center shadow-sm">
          <h2 className="text-base font-semibold text-slate-900">
            Landing Page Belum Dipilih
          </h2>
          <p className="mt-2 text-sm text-slate-500 max-w-md mx-auto">
            Audit transaksi memerlukan konteks Landing Page yang spesifik. Silakan buka laporan Himpunan All atau Detail Harian untuk meninjau audit transaksi.
          </p>
          <div className="mt-4">
            <Link
              href="/reports/himpunan-all"
              className="inline-flex items-center rounded-md bg-blue-600 px-3 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-500"
            >
              Buka Himpunan All
            </Link>
          </div>
        </div>
      )}

      {/* Controlled State: Invalid Request */}
      {errorType === "invalid_request" && error && (
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-800"
        >
          {error}
        </div>
      )}

      {/* Controlled State: Backend Failure */}
      {errorType === "backend_failure" && error && (
        <div
          role="alert"
          className="rounded-md border border-amber-200 bg-amber-50 p-4 text-sm font-medium text-amber-800"
        >
          {error}
        </div>
      )}

      {/* Main Filter & Table Section (when valid) */}
      {!errorType && (
        <>
          {/* Filters Bar */}
          <div className="grid grid-cols-1 gap-4 rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-3">
            <div>
              <label
                htmlFor="status-select"
                className="block text-xs font-semibold text-slate-700"
              >
                Status Transaksi
              </label>
              <select
                id="status-select"
                value={status}
                onChange={(e) => updateFilters({ status: e.target.value })}
                className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              >
                <option value="ALL">Semua Status</option>
                <option value="SUCCESS">SUCCESS</option>
                <option value="WAITING">WAITING</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="attribution-select"
                className="block text-xs font-semibold text-slate-700"
              >
                Status Atribusi
              </label>
              <select
                id="attribution-select"
                value={attributionState}
                onChange={(e) => updateFilters({ attributionState: e.target.value })}
                className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              >
                <option value="ALL">Semua Atribusi</option>
                <option value="ATTRIBUTED">Teratribusi</option>
                <option value="UNATTRIBUTED">Belum Teratribusi</option>
              </select>
            </div>

            <div>
              <form onSubmit={handleInvoiceSearchSubmit}>
                <label
                  htmlFor="invoice-search-input"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Cari Invoice ID
                </label>
                <div className="mt-1 flex gap-2">
                  <input
                    id="invoice-search-input"
                    type="text"
                    value={invoiceInput}
                    onChange={(e) => setInvoiceInput(e.target.value)}
                    placeholder="Contoh: INV-..."
                    className="block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                  <button
                    type="submit"
                    className="rounded-md bg-slate-100 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-200 border border-slate-300"
                  >
                    Cari
                  </button>
                </div>
              </form>
            </div>
          </div>

          {/* Table / Empty State */}
          {reportData.rows.length === 0 ? (
            hasActiveFilters ? (
              <div className="rounded-lg border border-slate-200 bg-white p-12 text-center shadow-sm">
                <h3 className="text-base font-semibold text-slate-900">
                  Tidak ada transaksi yang sesuai dengan filter yang dipilih.
                </h3>
                <p className="mt-1 text-sm text-slate-500">
                  Silakan sesuaikan filter status, atribusi, atau pencarian Invoice ID Anda.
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
                  Tidak ada transaksi untuk cakupan ini.
                </h3>
                <p className="mt-1 text-sm text-slate-500">
                  Tidak ditemukan data transaksi Website untuk Landing Page dan periode tanggal yang dipilih.
                </p>
              </div>
            )
          ) : (
            <div className="space-y-4">
              <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
                <table className="min-w-full divide-y divide-slate-200 text-xs text-slate-700">
                  <caption className="sr-only">
                    Daftar baris audit transaksi website untuk Landing Page dan metrik yang dipilih
                  </caption>
                  <thead className="bg-slate-50">
                    <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-700">
                      <th scope="col" className="px-4 py-3 text-left">
                        Tanggal / Waktu
                      </th>
                      <th scope="col" className="px-4 py-3 text-left">
                        Invoice ID
                      </th>
                      <th scope="col" className="px-4 py-3 text-center">
                        Status
                      </th>
                      <th scope="col" className="px-4 py-3 text-right">
                        Revenue
                      </th>
                      <th scope="col" className="px-4 py-3 text-left">
                        Atribusi
                      </th>
                      <th scope="col" className="px-4 py-3 text-center">
                        Rincian
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {reportData.rows.map((row) => {
                      const isExpanded = expandedRows.has(row.id);
                      return (
                        <tr key={row.id} className="group hover:bg-slate-50/70 transition-colors">
                          <td className="px-4 py-3 whitespace-nowrap text-slate-900">
                            {formatBusinessDateTime(new Date(row.transactionDate))}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap font-mono text-slate-900">
                            {row.invoiceId}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-center">
                            {row.status === "SUCCESS" ? (
                              <span className="inline-flex items-center rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                                SUCCESS
                              </span>
                            ) : (
                              <span className="inline-flex items-center rounded-md bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700 ring-1 ring-inset ring-amber-600/20">
                                WAITING
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-right font-medium text-slate-900">
                            {renderMoney(row.revenue)}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            {row.attributionState === "ATTRIBUTED" ? (
                              <div className="flex flex-col gap-0.5">
                                <span className="inline-flex w-fit items-center rounded-md bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700 ring-1 ring-inset ring-blue-700/10">
                                  Teratribusi
                                </span>
                                <span
                                  className="text-[11px] text-slate-700 truncate max-w-[220px]"
                                  title={row.campaignName || undefined}
                                >
                                  {row.campaignName || "—"}
                                </span>
                              </div>
                            ) : (
                              <div className="flex flex-col gap-0.5">
                                <span className="inline-flex w-fit items-center rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600 ring-1 ring-inset ring-slate-500/10">
                                  Belum Teratribusi
                                </span>
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-center">
                            <button
                              type="button"
                              onClick={() => toggleRow(row.id)}
                              aria-expanded={isExpanded}
                              aria-controls={`details-${row.id}`}
                              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
                            >
                              <span>{isExpanded ? "Tutup" : "Rincian"}</span>
                              <span aria-hidden="true" className="text-xs">
                                {isExpanded ? "▲" : "▼"}
                              </span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Accordion / Provenance Disclosure Rows Details */}
              {reportData.rows
                .filter((r) => expandedRows.has(r.id))
                .map((row) => (
                  <div
                    key={`disclosure-${row.id}`}
                    id={`details-${row.id}`}
                    className="rounded-lg border border-slate-200 bg-slate-50 p-4 shadow-sm text-xs space-y-4"
                  >
                    <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                      <h4 className="font-semibold text-slate-800">
                        Provenansi & Rincian Transaksi: <span className="font-mono">{row.invoiceId}</span>
                      </h4>
                      <button
                        type="button"
                        onClick={() => toggleRow(row.id)}
                        className="text-slate-500 hover:text-slate-700 font-medium"
                      >
                        Tutup Rincian
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
                      {/* UTM Parameters */}
                      <div className="space-y-1 rounded bg-white p-3 border border-slate-200">
                        <span className="font-bold text-slate-900 block mb-1">Parameter UTM Mentah</span>
                        <div className="text-slate-600 space-y-0.5">
                          <div>
                            <span className="font-semibold text-slate-700">utm_source:</span>{" "}
                            {row.rawUtmSource ?? "—"}
                          </div>
                          <div>
                            <span className="font-semibold text-slate-700">utm_medium:</span>{" "}
                            {row.rawUtmMedium ?? "—"}
                          </div>
                          <div>
                            <span className="font-semibold text-slate-700">utm_campaign:</span>{" "}
                            {row.rawUtmCampaign ?? "—"}
                          </div>
                          <div>
                            <span className="font-semibold text-slate-700">utm_content:</span>{" "}
                            {row.rawUtmContent ?? "—"}
                          </div>
                          <div>
                            <span className="font-semibold text-slate-700">utm_term:</span>{" "}
                            {row.rawUtmTerm ?? "—"}
                          </div>
                        </div>
                      </div>

                      {/* Import Provenance */}
                      <div className="space-y-1 rounded bg-white p-3 border border-slate-200">
                        <span className="font-bold text-slate-900 block mb-1">Provenansi Impor</span>
                        <div className="text-slate-600 space-y-0.5">
                          <div>
                            <span className="font-semibold text-slate-700">Import Batch ID:</span>{" "}
                            <span className="font-mono text-[11px] break-all">{row.importBatchId}</span>
                          </div>
                          <div>
                            <span className="font-semibold text-slate-700">Nomor Baris Sumber:</span>{" "}
                            {row.sourceRowNumber}
                          </div>
                          <div>
                            <span className="font-semibold text-slate-700">Waktu Ekspor Sumber:</span>{" "}
                            {formatBusinessDateTime(new Date(row.sourceExportTimestamp))}
                          </div>
                        </div>
                      </div>

                      {/* Attribution Details */}
                      <div className="space-y-1 rounded bg-white p-3 border border-slate-200">
                        <span className="font-bold text-slate-900 block mb-1">Rincian Atribusi Meta</span>
                        <div className="text-slate-600 space-y-0.5">
                          <div>
                            <span className="font-semibold text-slate-700">Status Atribusi:</span>{" "}
                            {row.attributionState === "ATTRIBUTED" ? "Teratribusi" : "Belum Teratribusi"}
                          </div>
                          <div>
                            <span className="font-semibold text-slate-700">Campaign Name:</span>{" "}
                            {row.campaignName ?? "—"}
                          </div>
                          <div>
                            <span className="font-semibold text-slate-700">Meta Campaign ID:</span>{" "}
                            <span className="font-mono text-[11px] break-all">{row.metaCampaignId ?? "—"}</span>
                          </div>
                          <div>
                            <span className="font-semibold text-slate-700">Mapping ID:</span>{" "}
                            <span className="font-mono text-[11px] break-all">{row.attributionMappingId ?? "—"}</span>
                          </div>
                        </div>
                      </div>

                      {/* Ad Account & Payment Details */}
                      <div className="space-y-1 rounded bg-white p-3 border border-slate-200">
                        <span className="font-bold text-slate-900 block mb-1">Akun Iklan & Pembayaran</span>
                        <div className="text-slate-600 space-y-0.5">
                          <div>
                            <span className="font-semibold text-slate-700">Nama Akun Iklan:</span>{" "}
                            {row.adAccountName ?? "—"}
                          </div>
                          <div>
                            <span className="font-semibold text-slate-700">Ad Account ID:</span>{" "}
                            <span className="font-mono text-[11px]">{row.adAccountId ?? "—"}</span>
                          </div>
                          <div className="pt-1 border-t border-slate-100">
                            <span className="font-semibold text-slate-700">Payment Status:</span>{" "}
                            <span className="font-mono">{row.paymentStatus || "—"}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}

              {/* Pagination */}
              <Pagination totalPages={reportData.totalPages} />
            </div>
          )}
        </>
      )}
    </div>
  );
}
