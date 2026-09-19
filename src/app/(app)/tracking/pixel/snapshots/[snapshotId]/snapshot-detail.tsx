"use client";

import { useState } from "react";
import Link from "next/link";
import { formatBusinessDateTime } from "@/lib/datetime";
import { formatRupiah } from "@/lib/money";
import { formatBusinessDateDisplay } from "@/modules/snapshots/presentation/formatters";
import type { SnapshotDetail } from "@/modules/snapshots/application/queries";
import { VoidSnapshotModal } from "./void-snapshot-modal";

export interface SnapshotDetailViewProps {
  detail: SnapshotDetail;
  canManageSnapshots?: boolean;
}

export function SnapshotDetailView({
  detail,
  canManageSnapshots = false,
}: SnapshotDetailViewProps) {
  const [isVoidModalOpen, setIsVoidModalOpen] = useState(false);

  return (
    <div className="space-y-6">
      {/* Navigation */}
      <div>
        <Link
          href="/tracking/pixel"
          className="text-sm text-blue-600 hover:underline inline-flex items-center gap-1"
        >
          &larr; Kembali ke Analisa Pixel
        </Link>
      </div>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Detail Snapshot</h1>
          <p className="text-sm text-muted-foreground font-mono">
            {detail.snapshotId}
          </p>
        </div>
        <div>
          <span
            className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium ${
              detail.status === "VALID"
                ? "bg-green-100 text-green-800"
                : "bg-red-100 text-red-800"
            }`}
          >
            {detail.status}
          </span>
        </div>
      </div>

      {/* Actions */}
      {canManageSnapshots && detail.status === "VALID" && (
        <div className="flex flex-wrap gap-3 p-4 bg-white border rounded-md items-center justify-end">
          <Link
            href={`/tracking/pixel/snapshots/${detail.snapshotId}/replace`}
            className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded hover:bg-blue-700 transition-colors"
          >
            Replace Snapshot
          </Link>
          <button
            type="button"
            onClick={() => setIsVoidModalOpen(true)}
            className="px-4 py-2 text-sm font-medium text-red-700 bg-red-50 border border-red-200 rounded hover:bg-red-100 transition-colors"
          >
            VOID Snapshot
          </button>
        </div>
      )}

      {/* Lineage Info */}
      {(detail.replacesSnapshotId || detail.replacementSnapshotId) && (
        <div className="p-4 bg-blue-50 text-blue-900 border border-blue-200 rounded-md space-y-2 text-sm">
          {detail.replacesSnapshotId && (
            <div>
              <span className="font-medium">Menggantikan Snapshot: </span>
              <Link
                href={`/tracking/pixel/snapshots/${detail.replacesSnapshotId}`}
                className="font-mono text-blue-700 underline hover:text-blue-900"
              >
                {detail.replacesSnapshotId}
              </Link>
            </div>
          )}
          {detail.replacementSnapshotId && (
            <div>
              <span className="font-medium">Digantikan Oleh Snapshot: </span>
              <Link
                href={`/tracking/pixel/snapshots/${detail.replacementSnapshotId}`}
                className="font-mono text-blue-700 underline hover:text-blue-900"
              >
                {detail.replacementSnapshotId}
              </Link>
            </div>
          )}
        </div>
      )}

      {/* VOID Metadata */}
      {detail.status === "VOID" && (
        <div className="p-4 bg-red-50 text-red-900 border border-red-200 rounded-md space-y-2 text-sm">
          <div className="font-semibold text-red-800">
            Informasi Pembatalan (VOID)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <div className="text-xs text-red-700">Waktu VOID</div>
              <div className="font-medium">
                {detail.voidedAt
                  ? formatBusinessDateTime(new Date(detail.voidedAt))
                  : "—"}
              </div>
            </div>
            <div>
              <div className="text-xs text-red-700">Di-VOID Oleh</div>
              <div className="font-medium">
                {detail.voidedBy ? `User ID: ${detail.voidedBy}` : "—"}
              </div>
            </div>
            <div>
              <div className="text-xs text-red-700">Alasan VOID</div>
              <div className="font-medium">{detail.voidReason || "—"}</div>
            </div>
          </div>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
        <div className="p-4 border rounded-md bg-white">
          <div className="text-xs text-muted-foreground">Landing Page</div>
          <div className="text-lg font-semibold">{detail.landingPageName}</div>
          <div className="text-xs font-mono text-muted-foreground">
            {detail.landingPageId}
          </div>
        </div>
        <div className="p-4 border rounded-md bg-white">
          <div className="text-xs text-muted-foreground">Tanggal Bisnis</div>
          <div className="text-lg font-semibold">
            {formatBusinessDateDisplay(detail.businessDate)}
          </div>
        </div>
        <div className="p-4 border rounded-md bg-white">
          <div className="text-xs text-muted-foreground">Waktu Snapshot</div>
          <div className="text-lg font-semibold">
            {formatBusinessDateTime(new Date(detail.capturedAt))}
          </div>
        </div>
        <div className="p-4 border rounded-md bg-white">
          <div className="text-xs text-muted-foreground">Status</div>
          <div className="text-lg font-semibold">{detail.status}</div>
        </div>
        <div className="p-4 border rounded-md bg-white">
          <div className="text-xs text-muted-foreground">Dibuat Oleh</div>
          <div className="text-lg font-semibold">
            User ID: {detail.createdBy}
          </div>
        </div>
        <div className="p-4 border rounded-md bg-white">
          <div className="text-xs text-muted-foreground">Jumlah Membership</div>
          <div className="text-lg font-semibold tabular-nums">
            {detail.membershipCount}
          </div>
        </div>
      </div>

      {/* Informational Note about Dynamic Current Labels */}
      <div className="text-xs text-muted-foreground bg-muted/40 p-3 rounded border">
        Nilai pada snapshot dibekukan saat snapshot dibuat. Nama Campaign dan Ad
        Account mengikuti data master saat ini.
      </div>

      {/* Items Table */}
      <div className="rounded-md border bg-white overflow-x-auto">
        <table className="w-full min-w-[800px] text-sm text-left">
          <thead className="bg-muted/50 text-muted-foreground">
            <tr>
              <th scope="col" className="p-3 font-medium">
                Meta Campaign
              </th>
              <th scope="col" className="p-3 font-medium">
                Ad Account
              </th>
              <th scope="col" className="p-3 font-medium text-right">
                IKLAN
              </th>
              <th scope="col" className="p-3 font-medium text-right">
                WEB
              </th>
              <th scope="col" className="p-3 font-medium text-right">
                SLSH
              </th>
              <th scope="col" className="p-3 font-medium text-right">
                Spend
              </th>
              <th scope="col" className="p-3 font-medium text-right">
                Meta Conversion Value
              </th>
              <th scope="col" className="p-3 font-medium text-right">
                ROAS
              </th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {detail.items.map((item) => (
              <tr key={item.snapshotItemId} className="hover:bg-muted/30">
                <td className="p-3">
                  <div className="font-medium text-foreground">
                    {item.metaCampaignName || "Campaign tidak tersedia"}
                  </div>
                  <div className="text-xs text-muted-foreground font-mono">
                    {item.metaCampaignId}
                  </div>
                </td>
                <td className="p-3">
                  <div className="text-foreground">
                    {item.adAccountName || "Ad Account tidak tersedia"}
                  </div>
                  <div className="text-xs text-muted-foreground font-mono">
                    {item.adAccountId || "—"}
                  </div>
                </td>
                <td className="p-3 text-right tabular-nums font-medium">
                  {item.metaLeads}
                </td>
                <td className="p-3 text-right tabular-nums">
                  {item.websiteLeads}
                </td>
                <td className="p-3 text-right tabular-nums">{item.slsh}</td>
                <td className="p-3 text-right tabular-nums">
                  {formatRupiah(BigInt(item.spend))}
                </td>
                <td className="p-3 text-right tabular-nums">
                  {formatRupiah(BigInt(item.metaConversionValue))}
                </td>
                <td className="p-3 text-right tabular-nums font-medium">
                  {item.roas ?? "—"}
                </td>
              </tr>
            ))}
            {detail.items.length === 0 && (
              <tr>
                <td
                  colSpan={8}
                  className="p-6 text-center text-muted-foreground"
                >
                  Tidak ada item snapshot.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <VoidSnapshotModal
        snapshotId={detail.snapshotId}
        isOpen={isVoidModalOpen}
        onClose={() => setIsVoidModalOpen(false)}
      />
    </div>
  );
}
