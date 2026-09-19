"use client";

import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { formatBusinessDateTime } from "@/lib/datetime";
import { formatBusinessDateDisplay } from "@/modules/snapshots/presentation/formatters";
import type {
  Paginated,
  SnapshotHistoryRow,
} from "@/modules/snapshots/application/queries";
import { Pagination } from "@/components/ui/pagination";

export interface SnapshotHistoryProps {
  landingPages: Array<{ id: string; name: string; status: string }>;
  historyData: Paginated<SnapshotHistoryRow>;
  historyError?: string | null;
  filters: {
    historyLp?: string;
    dateFrom?: string;
    dateTo?: string;
    status?: string;
    page?: number;
  };
  operationalParams?: {
    lp?: string;
    date?: string;
  };
}

export function SnapshotHistory({
  landingPages,
  historyData,
  historyError,
  filters,
}: SnapshotHistoryProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const updateFilter = (
    key: "historyLp" | "dateFrom" | "dateTo" | "status",
    value: string,
  ) => {
    const params = new URLSearchParams(searchParams.toString());

    if (value && value !== "ALL") {
      params.set(key, value);
    } else {
      params.delete(key);
    }

    // Changing any history filter resets page to 1
    params.delete("page");

    router.replace(`/tracking/pixel?${params.toString()}`);
  };

  const hasActiveHistoryFilters = Boolean(
    filters.historyLp || filters.dateFrom || filters.dateTo || filters.status,
  );

  const handleResetFilters = () => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("historyLp");
    params.delete("dateFrom");
    params.delete("dateTo");
    params.delete("status");
    params.delete("page");
    router.replace(`/tracking/pixel?${params.toString()}`);
  };

  return (
    <div className="space-y-4 pt-4 border-t">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold tracking-tight">Riwayat Snapshot</h2>
          <p className="text-sm text-muted-foreground">
            Daftar snapshot yang telah dibekukan di server.
          </p>
        </div>
        {hasActiveHistoryFilters && (
          <div>
            <button
              type="button"
              onClick={handleResetFilters}
              className="text-sm text-blue-600 hover:underline font-medium"
            >
              Reset Filter
            </button>
          </div>
        )}
      </div>

      {historyError && (
        <div
          role="alert"
          className="p-4 bg-amber-50 text-amber-800 rounded-md border border-amber-200 text-sm"
        >
          {historyError}
        </div>
      )}

      {/* History Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 p-4 border rounded-md bg-white">
        <div className="space-y-1">
          <label className="text-xs font-medium text-muted-foreground">
            Landing Page
          </label>
          <select
            aria-label="Filter Landing Page"
            value={filters.historyLp || ""}
            onChange={(e) => updateFilter("historyLp", e.target.value)}
            className="w-full border rounded-md px-3 py-2 text-sm bg-white"
          >
            <option value="">Semua Landing Page</option>
            {landingPages.map((lp) => (
              <option key={lp.id} value={lp.id}>
                {lp.name}
                {lp.status !== "ACTIVE" ? " (Inaktif)" : ""}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-medium text-muted-foreground">
            Tanggal Dari
          </label>
          <input
            aria-label="Filter Tanggal Dari"
            type="date"
            value={filters.dateFrom || ""}
            onChange={(e) => updateFilter("dateFrom", e.target.value)}
            className="w-full border rounded-md px-3 py-2 text-sm bg-white"
          />
        </div>

        <div className="space-y-1">
          <label className="text-xs font-medium text-muted-foreground">
            Tanggal Sampai
          </label>
          <input
            aria-label="Filter Tanggal Sampai"
            type="date"
            value={filters.dateTo || ""}
            onChange={(e) => updateFilter("dateTo", e.target.value)}
            className="w-full border rounded-md px-3 py-2 text-sm bg-white"
          />
        </div>

        <div className="space-y-1">
          <label className="text-xs font-medium text-muted-foreground">
            Status
          </label>
          <select
            aria-label="Filter Status"
            value={filters.status || ""}
            onChange={(e) => updateFilter("status", e.target.value)}
            className="w-full border rounded-md px-3 py-2 text-sm bg-white"
          >
            <option value="">Semua Status</option>
            <option value="VALID">VALID</option>
            <option value="VOID">VOID</option>
          </select>
        </div>
      </div>

      {/* History Table */}
      <div className="rounded-md border bg-white overflow-x-auto">
        <table className="w-full min-w-[800px] text-sm text-left">
          <thead className="bg-muted/50 text-muted-foreground">
            <tr>
              <th scope="col" className="p-3 font-medium">
                Tanggal Bisnis
              </th>
              <th scope="col" className="p-3 font-medium">
                Waktu Snapshot
              </th>
              <th scope="col" className="p-3 font-medium">
                Landing Page
              </th>
              <th scope="col" className="p-3 font-medium">
                Status
              </th>
              <th scope="col" className="p-3 font-medium text-right">
                Jumlah Campaign
              </th>
              <th scope="col" className="p-3 font-medium text-right">
                Jumlah Membership
              </th>
              <th scope="col" className="p-3 font-medium">
                Dibuat Oleh
              </th>
              <th scope="col" className="p-3 font-medium text-center">
                Aksi
              </th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {historyData.rows.map((row) => (
              <tr key={row.snapshotId} className="hover:bg-muted/30">
                <td className="p-3 font-medium">
                  {formatBusinessDateDisplay(row.businessDate)}
                </td>
                <td className="p-3 text-muted-foreground">
                  {formatBusinessDateTime(new Date(row.capturedAt))}
                </td>
                <td className="p-3">{row.landingPageName}</td>
                <td className="p-3">
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${
                      row.status === "VALID"
                        ? "bg-green-100 text-green-800"
                        : "bg-red-100 text-red-800"
                    }`}
                  >
                    {row.status}
                  </span>
                </td>
                <td className="p-3 text-right tabular-nums">{row.itemCount}</td>
                <td className="p-3 text-right tabular-nums">
                  {row.membershipCount}
                </td>
                <td className="p-3 text-muted-foreground">
                  {row.createdBy.displayIdentifier ||
                    `User ID: ${row.createdBy.userId}`}
                </td>
                <td className="p-3 text-center">
                  <Link
                    href={`/tracking/pixel/snapshots/${row.snapshotId}`}
                    className="text-blue-600 hover:underline font-medium"
                  >
                    Lihat Detail
                  </Link>
                </td>
              </tr>
            ))}
            {historyData.rows.length === 0 && (
              <tr>
                <td
                  colSpan={8}
                  className="p-6 text-center text-muted-foreground"
                >
                  Belum ada snapshot yang sesuai dengan filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <Pagination totalPages={historyData.totalPages} />
    </div>
  );
}
