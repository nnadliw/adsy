"use client";

import Link from "next/link";
import { formatRupiah } from "@/lib/money";
import { formatBusinessDateDisplay } from "@/modules/snapshots/presentation/formatters";
import { formatBusinessDateTime } from "@/lib/datetime";
import type { DailyReportRow } from "@/modules/reports/application/daily-report-queries";
import type { SnapshotDetail } from "@/modules/snapshots/application/queries";

export interface DailyDetailClientProps {
  date: string;
  landingPageId: string;
  summaryRow: DailyReportRow;
  snapshotDetail: SnapshotDetail | null;
  searchParams: { [key: string]: string | string[] | undefined };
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

function renderRatio(val: string | null): string {
  if (val === null) return "—";
  return val.replace(".", ",");
}

function renderGap(val: number | null): string {
  if (val === null) return "—";
  return val.toString();
}

const UUID_REGEX =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

function isValidUuid(id: string): boolean {
  return UUID_REGEX.test(id);
}

function isValidDateString(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const parsedDate = new Date(dateStr);
  return (
    !isNaN(parsedDate.getTime()) &&
    parsedDate.toISOString().slice(0, 10) === dateStr
  );
}

function sanitizePage(pageStr: string): string | null {
  if (!/^\d+$/.test(pageStr)) return null;
  const num = parseInt(pageStr, 10);
  if (num < 1) return null;
  return num.toString();
}

function getSingleParam(
  param: string | string[] | undefined,
): string | undefined {
  if (Array.isArray(param)) return param[0];
  return param;
}

export function DailyDetailClient({
  landingPageId,
  summaryRow,
  snapshotDetail,
  searchParams,
}: DailyDetailClientProps) {
  // Build sanitized return URL
  const returnParams = new URLSearchParams();
  const rawFromLp = getSingleParam(searchParams.fromLp);
  const rawFromDateFrom = getSingleParam(searchParams.fromDateFrom);
  const rawFromDateTo = getSingleParam(searchParams.fromDateTo);
  const rawFromPage = getSingleParam(searchParams.fromPage);

  if (rawFromLp && isValidUuid(rawFromLp)) {
    returnParams.set("lp", rawFromLp);
  }
  if (rawFromDateFrom && isValidDateString(rawFromDateFrom)) {
    returnParams.set("dateFrom", rawFromDateFrom);
  }
  if (rawFromDateTo && isValidDateString(rawFromDateTo)) {
    returnParams.set("dateTo", rawFromDateTo);
  }
  if (rawFromPage) {
    const cleanPage = sanitizePage(rawFromPage);
    if (cleanPage) {
      returnParams.set("page", cleanPage);
    }
  }

  const returnQuery = returnParams.toString();
  const returnUrl = `/reports/himpunan-all${returnQuery ? `?${returnQuery}` : ""}`;

  const buildAuditUrl = (metric: string) => {
    const params = new URLSearchParams();
    params.set("landingPageId", landingPageId);
    params.set("businessDate", summaryRow.businessDate);
    params.set("metric", metric);
    params.set("from", "daily");

    if (rawFromLp && isValidUuid(rawFromLp)) {
      params.set("fromLp", rawFromLp);
    }
    if (rawFromDateFrom && isValidDateString(rawFromDateFrom)) {
      params.set("fromDateFrom", rawFromDateFrom);
    }
    if (rawFromDateTo && isValidDateString(rawFromDateTo)) {
      params.set("fromDateTo", rawFromDateTo);
    }
    if (rawFromPage) {
      const cleanPage = sanitizePage(rawFromPage);
      if (cleanPage) {
        params.set("fromPage", cleanPage);
      }
    }

    return `/reports/transactions?${params.toString()}`;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <Link
          href={returnUrl}
          className="mb-4 inline-block text-sm font-medium text-blue-600 hover:underline"
        >
          &larr; Kembali ke Himpunan All
        </Link>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Detail Harian
        </h1>
        <div className="mt-2 flex items-center gap-4 text-sm text-slate-500">
          <div>
            <span className="font-semibold text-slate-700">Tanggal:</span>{" "}
            {formatBusinessDateDisplay(summaryRow.businessDate)}
          </div>
          <div>
            <span className="font-semibold text-slate-700">Landing Page:</span>{" "}
            {summaryRow.landingPageName}
          </div>
        </div>
      </div>

      {/* Legend & Explanations */}
      <div className="text-xs text-slate-500 space-y-1">
        <p>
          * Tanda <span className="font-semibold">—</span> menunjukkan data
          belum tersedia dari sumber terkait.
        </p>
      </div>

      {/* Rekonsiliasi Harian */}
      <div className="rounded-lg border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 font-semibold text-slate-800">
          Rekonsiliasi Harian
        </div>
        <div className="p-4 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {/* Website Saat Ini */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-blue-800">
              Website Saat Ini
            </h3>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div className="text-slate-500">Success Revenue:</div>
              <div className="text-right font-medium text-slate-900">
                {summaryRow.successRevenue !== null ? (
                  <Link
                    href={buildAuditUrl("successRevenue")}
                    className="text-blue-600 hover:text-blue-800 hover:underline"
                  >
                    {renderMoney(summaryRow.successRevenue)}
                  </Link>
                ) : (
                  renderMoney(null)
                )}
              </div>
              <div className="text-slate-500">Waiting Revenue:</div>
              <div className="text-right font-medium text-slate-900">
                {summaryRow.waitingRevenue !== null ? (
                  <Link
                    href={buildAuditUrl("waitingRevenue")}
                    className="text-blue-600 hover:text-blue-800 hover:underline"
                  >
                    {renderMoney(summaryRow.waitingRevenue)}
                  </Link>
                ) : (
                  renderMoney(null)
                )}
              </div>
              <div className="text-slate-500 font-semibold border-t pt-1 border-slate-100">
                Website Revenue:
              </div>
              <div className="text-right font-bold text-slate-900 border-t pt-1 border-slate-100">
                {summaryRow.websiteRevenue !== null ? (
                  <Link
                    href={buildAuditUrl("websiteRevenue")}
                    className="text-blue-600 hover:text-blue-800 hover:underline"
                  >
                    {renderMoney(summaryRow.websiteRevenue)}
                  </Link>
                ) : (
                  renderMoney(null)
                )}
              </div>

              <div className="text-slate-500 mt-2">Success Leads:</div>
              <div className="text-right font-medium text-slate-900 mt-2">
                {summaryRow.successLeads !== null ? (
                  <Link
                    href={buildAuditUrl("successLeads")}
                    className="text-blue-600 hover:text-blue-800 hover:underline"
                  >
                    {renderCount(summaryRow.successLeads)}
                  </Link>
                ) : (
                  renderCount(null)
                )}
              </div>
              <div className="text-slate-500">Waiting Leads:</div>
              <div className="text-right font-medium text-slate-900">
                {summaryRow.waitingLeads !== null ? (
                  <Link
                    href={buildAuditUrl("waitingLeads")}
                    className="text-blue-600 hover:text-blue-800 hover:underline"
                  >
                    {renderCount(summaryRow.waitingLeads)}
                  </Link>
                ) : (
                  renderCount(null)
                )}
              </div>
              <div className="text-slate-500 font-semibold border-t pt-1 border-slate-100">
                Website Acquisition:
              </div>
              <div className="text-right font-bold text-slate-900 border-t pt-1 border-slate-100">
                {summaryRow.websiteAcquisition !== null ? (
                  <Link
                    href={buildAuditUrl("webLeads")}
                    className="text-blue-600 hover:text-blue-800 hover:underline"
                  >
                    {renderCount(summaryRow.websiteAcquisition)}
                  </Link>
                ) : (
                  renderCount(null)
                )}
              </div>
            </div>
          </div>

          {/* Meta / Reconciliation */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-emerald-800">
              Meta / Rekonsiliasi
            </h3>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div className="text-slate-500">Meta Leads:</div>
              <div className="text-right font-medium text-slate-900">
                {renderCount(summaryRow.metaLeads)}
              </div>
              <div className="text-slate-500">Acquisition Gap:</div>
              <div className="text-right font-medium text-slate-900">
                {renderGap(summaryRow.acquisitionGap)}
              </div>

              <div className="text-slate-500 mt-2">Spend:</div>
              <div className="text-right font-medium text-slate-900 mt-2">
                {renderMoney(summaryRow.spend)}
              </div>
              <div className="text-slate-500">Spend Rate:</div>
              <div className="text-right font-medium text-slate-900">
                {renderRatio(summaryRow.spendRate)}
              </div>

              <div className="text-slate-500 mt-2 border-t pt-1 border-slate-100">
                Meta Conversion Value:
              </div>
              <div className="text-right font-medium text-slate-900 mt-2 border-t pt-1 border-slate-100">
                {renderMoney(summaryRow.metaConversionValue)}
              </div>
              <div className="text-slate-500">Conversion Value Gap:</div>
              <div className="text-right font-medium text-slate-900">
                {renderMoney(summaryRow.conversionValueGap)}
              </div>
            </div>
          </div>

          {/* Rates */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-purple-800">
              Performa (Rates / ROAS)
            </h3>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div className="text-slate-500">Success Revenue Rate:</div>
              <div className="text-right font-medium text-slate-900">
                {renderRatio(summaryRow.successRevenueRate)}
              </div>
              <div className="text-slate-500">Success Acq Rate:</div>
              <div className="text-right font-medium text-slate-900">
                {renderRatio(summaryRow.successAcquisitionRate)}
              </div>

              <div className="text-slate-500 mt-2 border-t pt-1 border-slate-100">
                Meta ROAS:
              </div>
              <div className="text-right font-bold text-slate-900 mt-2 border-t pt-1 border-slate-100">
                {renderRatio(summaryRow.metaRoas)}
              </div>
              <div className="text-slate-500">Website ROAS:</div>
              <div className="text-right font-medium text-slate-900">
                {renderRatio(summaryRow.websiteRoas)}
              </div>
              <div className="text-slate-500">Success ROAS:</div>
              <div className="text-right font-medium text-slate-900">
                {renderRatio(summaryRow.successRoas)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Snapshot Context & Breakdown */}
      <div className="space-y-2">
        <p className="text-xs text-slate-500">
          * Website Saat Ini mengikuti data website terbaru, sedangkan WEB Saat
          Snapshot adalah nilai yang dibekukan saat snapshot Meta dibuat.
        </p>
        <div className="rounded-lg border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="font-semibold text-slate-800">
              Snapshot Meta (Authoritative)
            </div>
            {snapshotDetail && (
              <div className="text-xs text-slate-500 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3">
                <span>
                  Captured At:{" "}
                  <span className="font-medium text-slate-700">
                    {formatBusinessDateTime(
                      new Date(snapshotDetail.capturedAt),
                    )}
                  </span>
                </span>
                <span>
                  ID:{" "}
                  <span className="font-mono text-xs font-medium text-slate-700 break-all">
                    {snapshotDetail.snapshotId}
                  </span>
                </span>
              </div>
            )}
          </div>

          {snapshotDetail ? (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <caption className="sr-only">
                  Breakdown Meta Campaign dari snapshot authoritative
                </caption>
                <thead className="bg-slate-50">
                  <tr>
                    <th
                      scope="col"
                      className="px-4 py-3 text-left font-semibold text-slate-900"
                    >
                      Meta Campaign
                    </th>
                    <th
                      scope="col"
                      className="px-4 py-3 text-right font-semibold text-slate-900"
                    >
                      IKLAN
                    </th>
                    <th
                      scope="col"
                      className="px-4 py-3 text-right font-semibold text-slate-900"
                    >
                      WEB Saat Snapshot
                    </th>
                    <th
                      scope="col"
                      className="px-4 py-3 text-right font-semibold text-slate-900"
                    >
                      SLSH
                    </th>
                    <th
                      scope="col"
                      className="px-4 py-3 text-right font-semibold text-slate-900"
                    >
                      Spend
                    </th>
                    <th
                      scope="col"
                      className="px-4 py-3 text-right font-semibold text-slate-900"
                    >
                      Meta Conversion Value
                    </th>
                    <th
                      scope="col"
                      className="px-4 py-3 text-right font-semibold text-slate-900"
                    >
                      ROAS
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {snapshotDetail.items.map((item) => (
                    <tr
                      key={item.snapshotItemId}
                      className="hover:bg-slate-50 transition-colors"
                    >
                      <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">
                        {item.metaCampaignName || (
                          <span className="italic text-slate-400">
                            Campaign Tidak Ditemukan
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {renderCount(item.metaLeads)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap text-slate-600">
                        {renderCount(item.websiteLeads)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {renderGap(item.slsh)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {renderMoney(item.spend)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {renderMoney(item.metaConversionValue)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap font-medium">
                        {renderRatio(item.roas)}
                      </td>
                    </tr>
                  ))}
                  {snapshotDetail.items.length === 0 && (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-4 py-8 text-center text-slate-500"
                      >
                        Tidak ada campaign Meta di dalam snapshot ini.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-8 text-center border-t border-slate-100">
              <p className="text-slate-500 text-sm">
                Tidak ada Meta Snapshot VALID untuk tanggal ini.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
