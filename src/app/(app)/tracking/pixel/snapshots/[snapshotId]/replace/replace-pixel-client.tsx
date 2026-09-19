"use client";

import { useState, useRef, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { PixelSnapshotPreview } from "@/modules/snapshots/application/preview-service";
import { SnapshotDetail } from "@/modules/snapshots/application/queries";
import {
  CampaignInputTable,
  CampaignInputState,
} from "../../../campaign-input-table";
import { replacePixelSnapshotAction } from "../../../../../snapshots/(actions)/replace";
import { parseIklan } from "@/modules/snapshots/presentation/input-model";
import { parseWholeRupiah, serializeMoney } from "@/lib/money";
import { mapSnapshotErrorToBahasa } from "@/modules/snapshots/presentation/error-messages";
import { formatBusinessDateDisplay } from "@/modules/snapshots/presentation/formatters";

export interface ReplacePixelClientProps {
  targetDetail: SnapshotDetail;
  initialPreview: PixelSnapshotPreview;
}

export function ReplacePixelClient({
  targetDetail,
  initialPreview,
}: ReplacePixelClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const isSubmittingRef = useRef(false);

  const [inputState, setInputState] = useState<
    Record<string, CampaignInputState>
  >({});
  const [reason, setReason] = useState("");
  const [requiresReview, setRequiresReview] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [prevPreview, setPrevPreview] = useState<PixelSnapshotPreview | null>(
    initialPreview,
  );

  if (initialPreview !== prevPreview) {
    setPrevPreview(initialPreview);

    const isSameContext =
      prevPreview !== null &&
      initialPreview !== null &&
      prevPreview.landingPage.id === initialPreview.landingPage.id &&
      prevPreview.businessDate === initialPreview.businessDate;

    const next: Record<string, CampaignInputState> = {};
    if (initialPreview) {
      for (const row of initialPreview.rows) {
        if (isSameContext && inputState[row.metaCampaignId]) {
          next[row.metaCampaignId] = inputState[row.metaCampaignId];
        } else {
          next[row.metaCampaignId] = {
            iklanStr: "",
            spendStr: "",
            metaConversionValueStr: "",
          };
        }
      }
    }
    setInputState(next);
  }

  const handleInputChange = (
    metaCampaignId: string,
    field: keyof CampaignInputState,
    value: string,
  ) => {
    setInputState((prev) => {
      const current = prev[metaCampaignId] || {
        iklanStr: "",
        spendStr: "",
        metaConversionValueStr: "",
      };
      return {
        ...prev,
        [metaCampaignId]: {
          ...current,
          [field]: value,
        },
      };
    });
  };

  // Validation and disabled reason
  let canSave = false;
  let saveDisabledReason: string | null = null;

  if (initialPreview.websiteDataStatus === "UNKNOWN") {
    saveDisabledReason =
      "Data website untuk Landing Page dan tanggal ini belum tersedia.";
  } else if (requiresReview) {
    saveDisabledReason = "Periksa data terbaru sebelum melanjutkan.";
  } else if (initialPreview.rows.length === 0) {
    saveDisabledReason = "Tidak ada Meta Campaign aktif.";
  } else if (reason.trim() === "") {
    saveDisabledReason = "Masukkan alasan penggantian snapshot.";
  } else {
    let hasIncomplete = false;
    let hasInvalid = false;

    for (const row of initialPreview.rows) {
      const state = inputState[row.metaCampaignId];
      if (
        !state ||
        state.iklanStr.trim() === "" ||
        state.spendStr.trim() === "" ||
        state.metaConversionValueStr.trim() === ""
      ) {
        hasIncomplete = true;
        break;
      }

      const iklan = parseIklan(state.iklanStr);
      if (iklan === null) {
        hasInvalid = true;
        break;
      }

      try {
        const sp = parseWholeRupiah(state.spendStr);
        const cv = parseWholeRupiah(state.metaConversionValueStr);
        if (sp > 9223372036854775807n || cv > 9223372036854775807n) {
          hasInvalid = true;
          break;
        }
      } catch {
        hasInvalid = true;
        break;
      }
    }

    if (hasIncomplete) {
      saveDisabledReason =
        "Lengkapi IKLAN, Spend, dan Meta Conversion Value untuk semua campaign.";
    } else if (hasInvalid) {
      saveDisabledReason = "Periksa kembali input Meta yang tidak valid.";
    } else {
      canSave = !isPending;
    }
  }

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave || isSubmittingRef.current || isPending) return;

    isSubmittingRef.current = true;
    setSaveError(null);

    const items = initialPreview.rows.map((row) => {
      const state = inputState[row.metaCampaignId];
      return {
        metaCampaignId: row.metaCampaignId,
        metaLeads: parseIklan(state.iklanStr) as number,
        spend: serializeMoney(parseWholeRupiah(state.spendStr)),
        metaConversionValue: serializeMoney(
          parseWholeRupiah(state.metaConversionValueStr),
        ),
      };
    });

    startTransition(async () => {
      try {
        const result = await replacePixelSnapshotAction({
          targetSnapshotId: targetDetail.snapshotId,
          campaignMembershipFingerprint:
            initialPreview.campaignMembershipFingerprint,
          reason: reason.trim(),
          items,
        });

        router.push(`/tracking/pixel/snapshots/${result.newSnapshotId}`);
      } catch (error) {
        const e = error as Error;
        if (e.message.includes("SNAPSHOT_CAMPAIGN_MEMBERSHIP_CHANGED")) {
          setRequiresReview(true);
          router.refresh();
        } else if (e.message === "SNAPSHOT_REPLACEMENT_TARGET_NOT_VALID") {
          setSaveError(
            "Target snapshot tidak lagi VALID (mungkin sudah di-VOID).",
          );
        } else if (e.message === "SNAPSHOT_REPLACEMENT_ALREADY_EXISTS") {
          setSaveError(
            "Snapshot ini sudah pernah digantikan oleh snapshot lain.",
          );
        } else {
          setSaveError(mapSnapshotErrorToBahasa(e.message));
        }
      } finally {
        isSubmittingRef.current = false;
      }
    });
  };

  return (
    <div className="space-y-6">
      {/* Context Info */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 border rounded-md bg-white">
        <div>
          <div className="text-xs text-muted-foreground">Landing Page</div>
          <div className="text-lg font-semibold">
            {targetDetail.landingPageName}
          </div>
          <div className="text-xs font-mono text-muted-foreground">
            {targetDetail.landingPageId}
          </div>
        </div>
        <div>
          <div className="text-xs text-muted-foreground">Tanggal Bisnis</div>
          <div className="text-lg font-semibold">
            {formatBusinessDateDisplay(targetDetail.businessDate)}
          </div>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        <div className="p-4 border rounded-md bg-white space-y-4">
          <div>
            <label
              htmlFor="reason"
              className="block text-sm font-medium text-gray-700 mb-1"
            >
              Alasan Penggantian <span className="text-red-500">*</span>
            </label>
            <textarea
              id="reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              disabled={isPending}
              required
              className="w-full border border-gray-300 rounded-md p-2 text-sm focus:ring-blue-500 focus:border-blue-500 disabled:bg-gray-100"
              rows={3}
              placeholder="Masukkan alasan mengapa snapshot ini perlu diganti..."
            />
          </div>
        </div>

        {/* Diagnostics */}
        {initialPreview.websiteDataStatus === "UNKNOWN" ? (
          <div className="p-4 bg-amber-50 text-amber-800 rounded-md border border-amber-200">
            Data website belum tersedia untuk Landing Page dan tanggal ini.
            Penggantian tidak dapat dilakukan.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 border rounded-md bg-white">
              <div className="text-sm text-muted-foreground">Total Website</div>
              <div className="text-2xl font-semibold">
                {initialPreview.diagnostics.totalWebsiteLeads ?? "—"}
              </div>
            </div>
            <div className="p-4 border rounded-md bg-white">
              <div className="text-sm text-muted-foreground">Unattributed</div>
              <div className="text-2xl font-semibold">
                {initialPreview.diagnostics.unattributedWebsiteLeads ?? "—"}
              </div>
              {(initialPreview.diagnostics.unattributedWebsiteLeads || 0) >
                0 && (
                <Link
                  href={`/unattributed?lp=${initialPreview.landingPage.id}`}
                  className="text-sm text-blue-600 hover:underline mt-1 block"
                >
                  Lihat Unattributed
                </Link>
              )}
            </div>
            <div className="p-4 border rounded-md bg-white">
              <div className="text-sm text-muted-foreground">
                Campaign Inaktif
              </div>
              <div className="text-2xl font-semibold">
                {initialPreview.diagnostics.inactiveCampaignWebsiteLeads ?? "—"}
              </div>
              {(initialPreview.diagnostics.inactiveCampaignWebsiteLeads || 0) >
                0 && (
                <div className="text-sm text-amber-600 mt-1">
                  Peringatan operasional: Ada konversi ke campaign inaktif.
                </div>
              )}
            </div>
          </div>
        )}

        {requiresReview && (
          <div
            role="status"
            aria-live="polite"
            className="p-4 bg-amber-50 rounded-md border border-amber-200 space-y-3"
          >
            <div className="text-amber-800 font-medium">
              Daftar Campaign telah berubah di server.
            </div>
            <div className="text-sm text-amber-700">
              Data di bawah ini telah diperbarui secara otomatis menggunakan
              kondisi terbaru. Mohon periksa kembali apakah nilai IKLAN, Spend,
              dan Meta Conversion Value masih sesuai.
            </div>
            <button
              type="button"
              className="px-4 py-2 bg-amber-100 hover:bg-amber-200 text-amber-800 text-sm font-medium rounded transition-colors"
              onClick={() => setRequiresReview(false)}
            >
              Saya sudah memeriksa data terbaru
            </button>
          </div>
        )}

        {saveError && (
          <div
            role="alert"
            className="p-4 bg-red-50 text-red-800 rounded-md border border-red-200"
          >
            {saveError}
          </div>
        )}

        {initialPreview.websiteDataStatus !== "UNKNOWN" && (
          <CampaignInputTable
            preview={initialPreview}
            inputState={inputState}
            onInputChange={handleInputChange}
            disabled={isPending}
          />
        )}

        <div className="flex flex-col sm:flex-row items-end sm:items-center justify-end gap-3">
          {saveDisabledReason && !isPending && (
            <span className="text-xs text-muted-foreground">
              {saveDisabledReason}
            </span>
          )}
          <button
            type="submit"
            disabled={!canSave || isPending}
            className="px-6 py-2 bg-blue-600 text-white rounded-md font-medium disabled:opacity-50 disabled:cursor-not-allowed hover:bg-blue-700 transition-colors"
          >
            {isPending ? "Memproses..." : "Replace Snapshot"}
          </button>
        </div>
      </form>
    </div>
  );
}
