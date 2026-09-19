"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { PixelSnapshotPreview } from "@/modules/snapshots/application/preview-service";
import { CampaignInputTable, CampaignInputState } from "./campaign-input-table";
import { createPixelSnapshotAction } from "../../snapshots/(actions)/create";
import { parseIklan } from "@/modules/snapshots/presentation/input-model";
import { parseWholeRupiah, serializeMoney } from "@/lib/money";
import { mapSnapshotErrorToBahasa } from "@/modules/snapshots/presentation/error-messages";

export interface PixelClientProps {
  activeLPs: Array<{ id: string; name: string }>;
  selectedLp?: string;
  selectedDate?: string;
  initialPreview: PixelSnapshotPreview | null;
  initialPreviewError: string | null;
}

export function PixelClient({
  activeLPs,
  selectedLp = "",
  selectedDate = "",
  initialPreview,
  initialPreviewError,
}: PixelClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [lp, setLp] = useState(
    selectedLp || initialPreview?.landingPage.id || "",
  );
  const [date, setDate] = useState(
    selectedDate || initialPreview?.businessDate || "",
  );

  const [inputState, setInputState] = useState<
    Record<string, CampaignInputState>
  >({});
  const [requiresReview, setRequiresReview] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [createdSnapshotId, setCreatedSnapshotId] = useState<string | null>(
    null,
  );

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

  const handleLpChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newLp = e.target.value;
    setLp(newLp);
    setInputState({});
    updateUrl(newLp, date);
  };

  const handleDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newDate = e.target.value;
    setDate(newDate);
    setInputState({});
    updateUrl(lp, newDate);
  };

  const updateUrl = (newLp: string, newDate: string) => {
    setSaveError(null);
    setSaveSuccess(null);
    setCreatedSnapshotId(null);
    setRequiresReview(false);

    const params = new URLSearchParams(window.location.search);
    if (newLp) params.set("lp", newLp);
    else params.delete("lp");

    if (newDate) params.set("date", newDate);
    else params.delete("date");

    router.replace(`/tracking/pixel?${params.toString()}`);
  };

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

  if (initialPreview) {
    if (initialPreview.websiteDataStatus === "UNKNOWN") {
      saveDisabledReason =
        "Data website untuk Landing Page dan tanggal ini belum tersedia.";
    } else if (requiresReview) {
      saveDisabledReason = "Periksa data terbaru sebelum melanjutkan.";
    } else if (initialPreview.rows.length === 0) {
      saveDisabledReason = "Tidak ada Meta Campaign aktif.";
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
  }

  const handleSave = () => {
    if (!initialPreview || !canSave) return;

    setSaveError(null);
    setSaveSuccess(null);
    setCreatedSnapshotId(null);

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
        const res = await createPixelSnapshotAction({
          landingPageId: initialPreview.landingPage.id,
          businessDate: initialPreview.businessDate,
          campaignMembershipFingerprint:
            initialPreview.campaignMembershipFingerprint,
          items,
        });

        setSaveSuccess(`Snapshot berhasil disimpan.`);
        setCreatedSnapshotId(res.snapshotId);
        setInputState((prev) => {
          const next = { ...prev };
          for (const key in next) {
            next[key] = {
              iklanStr: "",
              spendStr: "",
              metaConversionValueStr: "",
            };
          }
          return next;
        });
        router.refresh();
      } catch (error) {
        const e = error as Error;
        if (e.message.includes("SNAPSHOT_CAMPAIGN_MEMBERSHIP_CHANGED")) {
          setRequiresReview(true);
          router.refresh();
        }
        setSaveError(mapSnapshotErrorToBahasa(e.message));
      }
    });
  };

  return (
    <div className="space-y-6">
      {/* Selectors */}
      <div className="flex flex-col md:flex-row gap-4 p-4 border rounded-md bg-white">
        <div className="flex-1 space-y-1">
          <label className="text-sm font-medium">Landing Page</label>
          <select
            value={lp}
            onChange={handleLpChange}
            className="w-full border rounded-md px-3 py-2 disabled:bg-muted"
            disabled={isPending}
          >
            <option value="">Pilih Landing Page...</option>
            {activeLPs.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex-1 space-y-1">
          <label className="text-sm font-medium">Tanggal Bisnis</label>
          <input
            type="date"
            value={date}
            onChange={handleDateChange}
            className="w-full border rounded-md px-3 py-2 disabled:bg-muted"
            disabled={isPending}
          />
        </div>
      </div>

      {!initialPreview && (!lp || !date) && !initialPreviewError && (
        <div className="p-4 bg-muted/40 text-muted-foreground rounded-md border text-sm">
          Pilih Landing Page dan Tanggal Bisnis untuk memuat data website dan
          mengisi data Meta.
        </div>
      )}

      {initialPreviewError && (
        <div
          role="alert"
          className="p-4 bg-red-50 text-red-800 rounded-md border border-red-200"
        >
          {initialPreviewError}
        </div>
      )}

      {/* Preview Section */}
      {initialPreview && !initialPreviewError && (
        <div className="space-y-6">
          {/* Diagnostics */}
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Status Data Website</h2>
            {initialPreview.websiteDataStatus === "AVAILABLE" ? (
              <span className="px-2.5 py-0.5 rounded-full bg-green-100 text-green-800 text-sm font-medium">
                Sudah diimpor
              </span>
            ) : (
              <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-800 text-sm font-medium">
                Belum diimpor
              </span>
            )}
          </div>

          {initialPreview.websiteDataStatus === "UNKNOWN" ? (
            <div className="p-4 bg-amber-50 text-amber-800 rounded-md border border-amber-200">
              Data website untuk Landing Page dan tanggal ini belum diimpor.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 border rounded-md bg-white">
                <div className="text-sm text-muted-foreground">
                  Total Website
                </div>
                <div className="text-2xl font-semibold">
                  {initialPreview.diagnostics.totalWebsiteLeads ?? "—"}
                </div>
              </div>
              <div className="p-4 border rounded-md bg-white">
                <div className="text-sm text-muted-foreground">
                  Unattributed
                </div>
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
                  {initialPreview.diagnostics.inactiveCampaignWebsiteLeads ??
                    "—"}
                </div>
                {(initialPreview.diagnostics.inactiveCampaignWebsiteLeads ||
                  0) > 0 && (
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
                Data di bawah ini telah diperbarui secara otomatis. Mohon
                periksa kembali apakah nilai IKLAN, Spend, dan Meta Conversion
                Value masih sesuai.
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

          {saveSuccess && (
            <div
              role="status"
              aria-live="polite"
              className="p-4 bg-green-50 text-green-800 rounded-md border border-green-200 flex items-center justify-between gap-4 text-sm"
            >
              <span>{saveSuccess}</span>
              {createdSnapshotId && (
                <Link
                  href={`/tracking/pixel/snapshots/${createdSnapshotId}`}
                  className="font-medium text-green-900 underline hover:text-green-700 inline-flex items-center gap-1"
                >
                  Lihat Detail &rarr;
                </Link>
              )}
            </div>
          )}

          <CampaignInputTable
            preview={initialPreview}
            inputState={inputState}
            onInputChange={handleInputChange}
            disabled={isPending}
          />

          <div className="flex flex-col sm:flex-row items-end sm:items-center justify-end gap-3">
            {saveDisabledReason && !isPending && (
              <span className="text-xs text-muted-foreground">
                {saveDisabledReason}
              </span>
            )}
            <button
              onClick={handleSave}
              disabled={!canSave || isPending}
              className="px-6 py-2 bg-blue-600 text-white rounded-md font-medium disabled:opacity-50 disabled:cursor-not-allowed hover:bg-blue-700 transition-colors"
            >
              {isPending ? "Menyimpan Snapshot..." : "Simpan Snapshot"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
