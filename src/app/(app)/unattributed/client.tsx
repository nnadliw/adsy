"use client";

import { useTransition } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import Link from "next/link";
import type {
  UnattributedTransaction,
  UnattributedReason,
} from "@/modules/attribution/application/unattributed-queries";
import type { LandingPageRecord } from "@/modules/master-data/domain";
import { runManualAttributionAction } from "./(actions)/run-manual-attribution";
import { Pagination } from "@/components/ui/pagination";

function getReasonLabel(reason: UnattributedReason): string {
  switch (reason) {
    case "NO_USABLE_UTM":
      return "Tanpa Parameter UTM";
    case "NO_ACTIVE_MAPPING_MATCH":
      return "Tidak Ada Mapping Aktif";
    case "MATCH_AVAILABLE":
      return "Mapping Tersedia — Belum Diproses";
    case "ATTRIBUTION_CONFIGURATION_ERROR":
      return "Konfigurasi Mapping Ambigu";
    default:
      return reason;
  }
}

export function UnattributedClient({
  data,
  totalPages,

  landingPages,
  userRole,
}: {
  data: UnattributedTransaction[];
  totalPages: number;

  landingPages: LandingPageRecord[];
  userRole: "ADMIN" | "OPERATOR";
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();

  const handleFilterChange = (key: string, value: string) => {
    const params = new URLSearchParams(searchParams);
    if (value) {
      params.set(key, value);
    } else {
      params.delete(key);
    }
    params.delete("page"); // Reset page on filter
    router.push(`${pathname}?${params.toString()}`);
  };

  const handleManualReevaluate = (txId: string) => {
    if (userRole !== "ADMIN") return;

    startTransition(async () => {
      try {
        const result = await runManualAttributionAction(txId);
        if (result.status === "error") {
          alert(result.message);
        } else {
          // Success handled by revalidatePath
        }
      } catch (err) {
        alert(err instanceof Error ? err.message : "Terjadi kesalahan.");
      }
    });
  };

  return (
    <div className="space-y-8 max-w-7xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Data Unattributed</h1>
        <p className="text-slate-500">
          Diagnosis operasional untuk transaksi website yang saat ini belum
          memiliki atribusi campaign.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row gap-4">
        <select
          className="border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          value={searchParams.get("lp") || ""}
          onChange={(e) => handleFilterChange("lp", e.target.value)}
        >
          <option value="">Semua Halaman Landing</option>
          {landingPages.map((lp) => (
            <option key={lp.id} value={lp.id}>
              {lp.name}
            </option>
          ))}
        </select>

        <select
          className="border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          value={searchParams.get("utm") || ""}
          onChange={(e) => handleFilterChange("utm", e.target.value)}
        >
          <option value="">Semua Status UTM</option>
          <option value="HAS_UTM">Memiliki UTM</option>
          <option value="NO_UTM">Tanpa UTM</option>
        </select>

        <input
          type="text"
          placeholder="Cari Invoice ID..."
          className="border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          value={searchParams.get("inv") || ""}
          onChange={(e) => handleFilterChange("inv", e.target.value)}
        />
      </div>

      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-slate-500 uppercase bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-medium">Invoice ID</th>
                <th className="px-4 py-3 font-medium">Waktu Transaksi</th>
                <th className="px-4 py-3 font-medium">Halaman Landing</th>
                <th className="px-4 py-3 font-medium">Pendapatan</th>
                <th className="px-4 py-3 font-medium">Status Pembayaran</th>
                <th className="px-4 py-3 font-medium">Diagnosis</th>
                <th className="px-4 py-3 font-medium text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {data.map((tx) => (
                <tr key={tx.id} className="hover:bg-slate-50">
                  <td
                    className="px-4 py-3 font-medium text-slate-900 truncate max-w-[150px]"
                    title={tx.invoiceId}
                  >
                    {tx.invoiceId}
                  </td>
                  <td className="px-4 py-3 text-slate-500">
                    {new Intl.DateTimeFormat("id-ID", {
                      timeZone: "Asia/Jakarta",
                      day: "2-digit",
                      month: "2-digit",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    }).format(new Date(tx.transactionDate))}
                  </td>
                  <td className="px-4 py-3">{tx.landingPageName}</td>
                  <td className="px-4 py-3 text-slate-900 font-medium">
                    {new Intl.NumberFormat("id-ID", {
                      style: "currency",
                      currency: "IDR",
                      minimumFractionDigits: 0,
                    }).format(Number(tx.revenue))}
                  </td>
                  <td className="px-4 py-3 text-slate-500">
                    {tx.rawPaymentStatus}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-col gap-1">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium w-fit ${
                          tx.reason === "ATTRIBUTION_CONFIGURATION_ERROR"
                            ? "bg-red-100 text-red-800"
                            : tx.reason === "MATCH_AVAILABLE"
                              ? "bg-green-100 text-green-800"
                              : "bg-slate-100 text-slate-800"
                        }`}
                      >
                        {getReasonLabel(tx.reason)}
                      </span>
                      {tx.reason !== "NO_USABLE_UTM" && (
                        <div className="text-[10px] text-slate-400 mt-1 max-w-[200px] break-all leading-tight">
                          {tx.rawUtmSource && `src: ${tx.rawUtmSource} `}
                          {tx.rawUtmMedium && `med: ${tx.rawUtmMedium} `}
                          {tx.rawUtmCampaign && `cmp: ${tx.rawUtmCampaign} `}
                          {tx.rawUtmContent && `cnt: ${tx.rawUtmContent} `}
                          {tx.rawUtmTerm && `trm: ${tx.rawUtmTerm} `}
                          {tx.rawUtmId && `id: ${tx.rawUtmId} `}
                        </div>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex justify-end gap-3 items-center">
                      {tx.reason === "MATCH_AVAILABLE" &&
                        userRole === "ADMIN" && (
                          <button
                            onClick={() => handleManualReevaluate(tx.id)}
                            disabled={isPending}
                            className="text-indigo-600 hover:text-indigo-900 font-medium text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            Evaluasi Ulang Transaksi
                          </button>
                        )}
                      {tx.reason === "MATCH_AVAILABLE" &&
                        userRole === "OPERATOR" && (
                          <Link
                            href={`/master/attribution-mappings?lp=${encodeURIComponent(tx.landingPageId)}`}
                            className="text-indigo-600 hover:text-indigo-900 font-medium text-sm"
                          >
                            Lihat Mapping
                          </Link>
                        )}
                      {(tx.reason === "NO_ACTIVE_MAPPING_MATCH" ||
                        tx.reason === "ATTRIBUTION_CONFIGURATION_ERROR") && (
                        <Link
                          href={`/master/attribution-mappings?lp=${encodeURIComponent(tx.landingPageId)}`}
                          className="text-indigo-600 hover:text-indigo-900 font-medium text-sm"
                        >
                          {userRole === "ADMIN"
                            ? "Kelola Mapping"
                            : "Lihat Mapping"}
                        </Link>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {data.length === 0 && (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-8 text-center text-slate-500 bg-slate-50"
                  >
                    Tidak ada transaksi unattributed yang ditemukan.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {totalPages > 1 && <Pagination totalPages={totalPages} />}
      </div>
    </div>
  );
}
