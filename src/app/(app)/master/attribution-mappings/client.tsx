"use client";

import { useMemo, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { Modal } from "@/components/ui/modal";
import { Pagination } from "@/components/ui/pagination";
import type { LandingPageReevaluationReason } from "../(actions)";
import {
  createAttributionMappingAction,
  deactivateAttributionMappingAction,
  listActiveMetaCampaignOptionsForLandingPageAction,
  reactivateAttributionMappingAction,
  runLandingPageReevaluationAction,
  updateAttributionMappingAction,
} from "../(actions)";
import type { LandingPageReevaluationResult } from "@/modules/attribution/application/landing-page-reevaluation-service";
import type { UtmField } from "@/modules/attribution/domain/signature";
import type {
  ActiveMetaCampaignOption,
  AttributionMappingAdminRow,
} from "@/modules/master-data/attribution-mapping-queries";
import type { LandingPageRecord } from "@/modules/master-data/domain";
import {
  buildMappingSignaturePayload,
  MAPPING_UTM_FIELDS,
  toggleMappingField,
  validateMappingForm,
} from "./form-model";

type ReevaluationTarget = {
  landingPageId: string;
  landingPageName: string;
  reason: LandingPageReevaluationReason;
};

function formatUpdatedAt(value: Date): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function groupByLandingPage(data: readonly AttributionMappingAdminRow[]) {
  const groups = new Map<
    string,
    { name: string; status: string; mappings: AttributionMappingAdminRow[] }
  >();
  for (const mapping of data) {
    const group = groups.get(mapping.landingPageId) ?? {
      name: mapping.landingPageName,
      status: mapping.landingPageStatus,
      mappings: [],
    };
    group.mappings.push(mapping);
    groups.set(mapping.landingPageId, group);
  }
  return Array.from(groups, ([id, value]) => ({ id, ...value }));
}

export function AttributionMappingsClient({
  data,
  landingPages,
  total,
  totalPages,
  userRole,
}: {
  data: readonly AttributionMappingAdminRow[];
  landingPages: readonly LandingPageRecord[];
  page: number;
  total: number;
  totalPages: number;
  userRole: "ADMIN" | "OPERATOR";
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const [formMode, setFormMode] = useState<"create" | "edit" | null>(null);
  const [editingMapping, setEditingMapping] =
    useState<AttributionMappingAdminRow | null>(null);
  const [landingPageId, setLandingPageId] = useState("");
  const [metaCampaignId, setMetaCampaignId] = useState("");
  const [campaignOptions, setCampaignOptions] = useState<
    readonly ActiveMetaCampaignOption[]
  >([]);
  const [campaignsLoading, setCampaignsLoading] = useState(false);
  const [selectedFields, setSelectedFields] = useState<UtmField[]>([]);
  const [utmValues, setUtmValues] = useState<Record<string, string>>({});
  const [caseInsensitive, setCaseInsensitive] = useState(false);
  const [formError, setFormError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [nextReevaluation, setNextReevaluation] =
    useState<ReevaluationTarget | null>(null);
  const [confirmation, setConfirmation] = useState<ReevaluationTarget | null>(
    null,
  );
  const [reevaluationResult, setReevaluationResult] =
    useState<LandingPageReevaluationResult | null>(null);
  const [reevaluationError, setReevaluationError] = useState("");
  const [searchValue, setSearchValue] = useState(
    searchParams.get("search") ?? "",
  );

  const isAdmin = userRole === "ADMIN";
  const groups = useMemo(() => groupByLandingPage(data), [data]);
  const filtersActive = Boolean(
    searchParams.get("lp") ||
    searchParams.get("status") ||
    searchParams.get("search"),
  );

  const updateFilters = (updates: Record<string, string>) => {
    const params = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(updates)) {
      if (value && value !== "ALL") params.set(key, value);
      else params.delete(key);
    }
    params.delete("page");
    startTransition(() => router.push(`${pathname}?${params.toString()}`));
  };

  const resetForm = () => {
    setFormMode(null);
    setEditingMapping(null);
    setLandingPageId("");
    setMetaCampaignId("");
    setCampaignOptions([]);
    setSelectedFields([]);
    setUtmValues({});
    setCaseInsensitive(false);
    setFormError("");
  };

  const openCreate = () => {
    resetForm();
    setFormMode("create");
  };

  const openEdit = (mapping: AttributionMappingAdminRow) => {
    resetForm();
    setEditingMapping(mapping);
    setLandingPageId(mapping.landingPageId);
    setMetaCampaignId(mapping.metaCampaignId);
    setSelectedFields([...mapping.signature.fields]);
    setUtmValues({ ...mapping.signature.values });
    setCaseInsensitive(mapping.signature.utmCampaignCaseInsensitive);
    setFormMode("edit");
  };

  const selectLandingPage = async (value: string) => {
    setLandingPageId(value);
    setMetaCampaignId("");
    setCampaignOptions([]);
    setFormError("");
    if (!value) return;

    setCampaignsLoading(true);
    try {
      setCampaignOptions(
        await listActiveMetaCampaignOptionsForLandingPageAction(value),
      );
    } catch {
      setFormError("Pilihan Meta Campaign tidak dapat dimuat.");
    } finally {
      setCampaignsLoading(false);
    }
  };

  const toggleField = (field: UtmField) => {
    const next = toggleMappingField(selectedFields, field, caseInsensitive);
    setSelectedFields(next.fields);
    setCaseInsensitive(next.utmCampaignCaseInsensitive);
  };

  const rememberMutation = (
    message: string,
    landingPageIdValue: string,
    landingPageName: string,
    reason: LandingPageReevaluationReason,
  ) => {
    setFeedback(message);
    setNextReevaluation({
      landingPageId: landingPageIdValue,
      landingPageName,
      reason,
    });
    setReevaluationResult(null);
    setReevaluationError("");
  };

  const saveMapping = (event: React.FormEvent) => {
    event.preventDefault();
    if (!isAdmin) return;

    if (formMode === "create" && !landingPageId) {
      setFormError("Pilih Landing Page terlebih dahulu.");
      return;
    }
    if (formMode === "create" && campaignOptions.length === 0) {
      setFormError(
        "Landing Page ini belum memiliki Meta Campaign aktif yang dapat dipilih.",
      );
      return;
    }
    if (formMode === "create" && !metaCampaignId) {
      setFormError("Pilih Meta Campaign tujuan.");
      return;
    }
    const validation = validateMappingForm(selectedFields, utmValues);
    if (validation) {
      setFormError(validation);
      return;
    }

    startTransition(async () => {
      try {
        setFormError("");
        const signature = buildMappingSignaturePayload(
          selectedFields,
          utmValues,
          caseInsensitive,
        );
        const result =
          formMode === "edit" && editingMapping
            ? await updateAttributionMappingAction(editingMapping.id, signature)
            : await createAttributionMappingAction({
                metaCampaignId,
                signature,
              });
        if (!result.success) {
          setFormError(result.message);
          return;
        }

        const targetLandingPage =
          formMode === "edit" && editingMapping
            ? {
                id: editingMapping.landingPageId,
                name: editingMapping.landingPageName,
              }
            : {
                id: landingPageId,
                name:
                  landingPages.find((page) => page.id === landingPageId)
                    ?.name ?? "Landing Page",
              };
        rememberMutation(
          result.message,
          targetLandingPage.id,
          targetLandingPage.name,
          formMode === "edit" ? "mappingUpdated" : "mappingCreated",
        );
        resetForm();
        router.refresh();
      } catch {
        setFormError("Mapping tidak dapat disimpan. Silakan coba lagi.");
      }
    });
  };

  const changeLifecycle = (mapping: AttributionMappingAdminRow) => {
    if (!isAdmin) return;
    startTransition(async () => {
      try {
        const result =
          mapping.status === "ACTIVE"
            ? await deactivateAttributionMappingAction(mapping.id)
            : await reactivateAttributionMappingAction(mapping.id);
        if (!result.success) {
          setFeedback(result.message);
          setNextReevaluation(null);
          return;
        }
        rememberMutation(
          result.message,
          mapping.landingPageId,
          mapping.landingPageName,
          mapping.status === "ACTIVE"
            ? "mappingDeactivated"
            : "mappingReactivated",
        );
        router.refresh();
      } catch {
        setFeedback("Status mapping tidak dapat diubah. Silakan coba lagi.");
        setNextReevaluation(null);
      }
    });
  };

  const runReevaluation = (target: ReevaluationTarget) => {
    if (!isAdmin) return;
    setReevaluationError("");
    setReevaluationResult(null);
    startTransition(async () => {
      try {
        const result = await runLandingPageReevaluationAction({
          landingPageId: target.landingPageId,
          reason: target.reason,
        });
        if (!result.success) {
          setReevaluationError(result.message);
          return;
        }
        setReevaluationResult(result.data);
        setConfirmation(null);
        setNextReevaluation(null);
      } catch {
        setReevaluationError(
          "Evaluasi ulang terputus atau gagal dijalankan. Evaluasi ulang aman untuk dicoba kembali.",
        );
      }
    });
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Attribution Mapping
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Hubungkan kombinasi UTM transaksi website ke Meta Campaign,
            dikelompokkan berdasarkan Landing Page.
          </p>
        </div>
        {isAdmin ? (
          <button
            className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
            onClick={openCreate}
          >
            Tambah Mapping
          </button>
        ) : (
          <span className="rounded-md border bg-slate-50 px-3 py-2 text-xs text-slate-600">
            Akses baca saja
          </span>
        )}
      </div>

      <form
        className="grid gap-3 rounded-lg border bg-white p-4 sm:grid-cols-[1fr_180px_2fr_auto]"
        onSubmit={(event) => {
          event.preventDefault();
          updateFilters({ search: searchValue });
        }}
      >
        <select
          aria-label="Filter Landing Page"
          className="rounded-md border bg-white px-3 py-2 text-sm"
          onChange={(event) => updateFilters({ lp: event.target.value })}
          value={searchParams.get("lp") ?? ""}
        >
          <option value="">Semua Landing Page</option>
          {landingPages.map((page) => (
            <option key={page.id} value={page.id}>
              {page.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter status mapping"
          className="rounded-md border bg-white px-3 py-2 text-sm"
          onChange={(event) => updateFilters({ status: event.target.value })}
          value={searchParams.get("status") ?? "ALL"}
        >
          <option value="ALL">Semua Status</option>
          <option value="ACTIVE">Aktif</option>
          <option value="INACTIVE">Nonaktif</option>
        </select>
        <input
          aria-label="Cari mapping"
          className="rounded-md border px-3 py-2 text-sm"
          onChange={(event) => setSearchValue(event.target.value)}
          placeholder="Cari Meta Campaign atau nilai UTM..."
          value={searchValue}
        />
        <button
          className="rounded-md border bg-slate-50 px-4 py-2 text-sm font-medium hover:bg-slate-100"
          type="submit"
        >
          Cari
        </button>
      </form>

      {isPending ? (
        <p className="text-sm text-slate-500" role="status">
          Memproses...
        </p>
      ) : null}

      {feedback ? (
        <div className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-900">
          <p>{feedback}</p>
          {nextReevaluation ? (
            <button
              className="mt-3 rounded-md bg-green-700 px-3 py-2 font-medium text-white"
              onClick={() => setConfirmation(nextReevaluation)}
            >
              Evaluasi Ulang Landing Page
            </button>
          ) : null}
        </div>
      ) : null}

      {reevaluationResult ? (
        <div
          className={`rounded-lg border p-4 ${
            reevaluationResult.failed > 0
              ? "border-amber-300 bg-amber-50"
              : "border-green-200 bg-green-50"
          }`}
        >
          <h2 className="font-semibold">
            {reevaluationResult.failed > 0
              ? "Evaluasi ulang selesai dengan beberapa kegagalan"
              : "Evaluasi ulang selesai"}
          </h2>
          <p className="mt-1 text-sm text-slate-700">
            Hasil yang sudah berhasil diproses tetap tersimpan.
          </p>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-5">
            {[
              ["Total diproses", reevaluationResult.processed],
              ["Berubah", reevaluationResult.changed],
              ["Tidak berubah", reevaluationResult.noChange],
              ["Dilewati", reevaluationResult.skipped],
              ["Gagal", reevaluationResult.failed],
            ].map(([label, value]) => (
              <div className="rounded border bg-white p-2" key={label}>
                <dt className="text-xs text-slate-500">{label}</dt>
                <dd className="font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
          {reevaluationResult.errors.length > 0 ? (
            <div className="mt-3 text-xs text-slate-700">
              <p className="font-medium">Detail kegagalan operasional:</p>
              <ul className="mt-1 list-disc pl-5">
                {reevaluationResult.errors.map((error) => (
                  <li key={error.transactionId}>
                    Transaksi {error.transactionId}: {error.error}
                  </li>
                ))}
              </ul>
              {reevaluationResult.failed > reevaluationResult.errors.length ? (
                <p className="mt-1 font-medium">
                  Hanya {reevaluationResult.errors.length} detail pertama yang
                  ditampilkan dari {reevaluationResult.failed} kegagalan.
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {groups.length === 0 ? (
        <div className="rounded-lg border bg-slate-50 p-10 text-center">
          <h2 className="font-semibold text-slate-800">
            {filtersActive
              ? "Tidak ada mapping yang sesuai filter"
              : "Belum ada attribution mapping"}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Mapping menghubungkan kombinasi UTM dari transaksi website ke Meta
            Campaign yang sesuai.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {groups.map((group) => (
            <section
              className="overflow-hidden rounded-lg border bg-white"
              key={group.id}
            >
              <header className="flex flex-wrap items-center justify-between gap-3 border-b bg-slate-50 px-4 py-3">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    Landing Page
                  </p>
                  <h2 className="font-semibold text-slate-900">{group.name}</h2>
                  {group.status === "INACTIVE" ? (
                    <p className="text-xs text-amber-700">
                      Landing Page nonaktif
                    </p>
                  ) : null}
                </div>
                {isAdmin ? (
                  <button
                    className="rounded-md border border-blue-200 bg-white px-3 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50"
                    onClick={() =>
                      setConfirmation({
                        landingPageId: group.id,
                        landingPageName: group.name,
                        reason: "manualReevaluation",
                      })
                    }
                  >
                    Evaluasi Ulang
                  </button>
                ) : null}
              </header>
              <div className="divide-y">
                {group.mappings.map((mapping) => (
                  <article className="p-4" key={mapping.id}>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-medium text-slate-900">
                            {mapping.metaCampaignName}
                          </h3>
                          <span
                            className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                              mapping.status === "ACTIVE"
                                ? "bg-green-100 text-green-800"
                                : "bg-slate-200 text-slate-700"
                            }`}
                          >
                            Mapping{" "}
                            {mapping.status === "ACTIVE" ? "Aktif" : "Nonaktif"}
                          </span>
                        </div>
                        <p className="text-sm text-slate-500">
                          Ad Account: {mapping.adAccountName}
                        </p>
                        {mapping.metaCampaignStatus === "INACTIVE" ? (
                          <p className="mt-1 text-sm font-medium text-amber-700">
                            Meta Campaign tujuan saat ini nonaktif.
                          </p>
                        ) : null}
                      </div>
                      {isAdmin ? (
                        <div className="flex gap-3 text-sm">
                          <button
                            className="font-medium text-blue-700 hover:underline"
                            onClick={() => openEdit(mapping)}
                          >
                            Edit Signature
                          </button>
                          <button
                            className={
                              mapping.status === "ACTIVE"
                                ? "font-medium text-red-700 hover:underline"
                                : "font-medium text-green-700 hover:underline"
                            }
                            onClick={() => changeLifecycle(mapping)}
                          >
                            {mapping.status === "ACTIVE"
                              ? "Nonaktifkan"
                              : "Aktifkan Kembali"}
                          </button>
                        </div>
                      ) : null}
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {mapping.signature.fields.map((field) => (
                        <span
                          className="rounded border bg-slate-50 px-2 py-1 text-xs text-slate-700"
                          key={field}
                        >
                          <strong>{field}</strong>:{" "}
                          {mapping.signature.values[field] ?? "—"}
                        </span>
                      ))}
                      {mapping.signature.fields.includes("utm_campaign") ? (
                        <span className="rounded border border-amber-200 bg-amber-50 px-2 py-1 text-xs text-amber-800">
                          utm_campaign:{" "}
                          {mapping.signature.utmCampaignCaseInsensitive
                            ? "tidak membedakan huruf besar/kecil"
                            : "membedakan huruf besar/kecil"}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-3 text-xs text-slate-400">
                      Diperbarui {formatUpdatedAt(mapping.updatedAt)} WIB
                    </p>
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      <div className="rounded-lg border bg-white">
        <div className="px-4 pt-3 text-sm text-slate-500">
          {total} mapping ditemukan
        </div>
        <Pagination totalPages={totalPages} />
      </div>

      <Modal
        isOpen={formMode !== null}
        onClose={() => !isPending && resetForm()}
        title={
          formMode === "edit" ? "Edit Signature Mapping" : "Tambah Mapping"
        }
      >
        <form
          className="max-h-[70vh] space-y-4 overflow-y-auto"
          onSubmit={saveMapping}
        >
          {formMode === "create" ? (
            <>
              {landingPages.length === 0 ? (
                <p className="rounded bg-amber-50 p-3 text-sm text-amber-800">
                  Belum ada Landing Page. Buat Landing Page terlebih dahulu
                  sebelum menambahkan mapping.
                </p>
              ) : null}
              <label className="block text-sm font-medium">
                1. Landing Page
                <select
                  aria-label="Landing Page tujuan"
                  className="mt-1 w-full rounded-md border bg-white px-3 py-2"
                  disabled={isPending || landingPages.length === 0}
                  onChange={(event) =>
                    void selectLandingPage(event.target.value)
                  }
                  value={landingPageId}
                >
                  <option value="">Pilih Landing Page</option>
                  {landingPages.map((page) => (
                    <option key={page.id} value={page.id}>
                      {page.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-sm font-medium">
                2. Meta Campaign Aktif
                <select
                  aria-label="Meta Campaign tujuan"
                  className="mt-1 w-full rounded-md border bg-white px-3 py-2"
                  disabled={!landingPageId || campaignsLoading || isPending}
                  onChange={(event) => setMetaCampaignId(event.target.value)}
                  value={metaCampaignId}
                >
                  <option value="">
                    {campaignsLoading ? "Memuat..." : "Pilih Meta Campaign"}
                  </option>
                  {campaignOptions.map((campaign) => (
                    <option key={campaign.id} value={campaign.id}>
                      {campaign.name} — {campaign.adAccountName}
                    </option>
                  ))}
                </select>
              </label>
              {landingPageId &&
              !campaignsLoading &&
              campaignOptions.length === 0 ? (
                <p className="rounded bg-amber-50 p-2 text-sm text-amber-800">
                  Landing Page ini belum memiliki Meta Campaign aktif.
                </p>
              ) : null}
            </>
          ) : editingMapping ? (
            <div className="rounded-md border bg-slate-50 p-3 text-sm">
              <p>
                <span className="text-slate-500">Landing Page:</span>{" "}
                <strong>{editingMapping.landingPageName}</strong>
              </p>
              <p>
                <span className="text-slate-500">Meta Campaign tujuan:</span>{" "}
                <strong>{editingMapping.metaCampaignName}</strong>
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Landing Page dan target tidak dapat diubah. Nonaktifkan mapping
                lama dan buat mapping baru untuk mengganti target.
              </p>
            </div>
          ) : null}

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">
              3. Field Signature UTM
            </legend>
            <div className="flex flex-wrap gap-2">
              {MAPPING_UTM_FIELDS.map((field) => (
                <label
                  className="flex items-center gap-1 rounded border px-2 py-1 text-xs"
                  key={field}
                >
                  <input
                    checked={selectedFields.includes(field)}
                    disabled={isPending}
                    onChange={() => toggleField(field)}
                    type="checkbox"
                  />
                  {field}
                </label>
              ))}
            </div>
          </fieldset>

          {selectedFields.map((field) => (
            <label className="block text-sm font-medium" key={field}>
              Nilai tepat {field}
              <input
                className="mt-1 w-full rounded-md border px-3 py-2"
                disabled={isPending}
                onChange={(event) =>
                  setUtmValues((current) => ({
                    ...current,
                    [field]: event.target.value,
                  }))
                }
                value={utmValues[field] ?? ""}
              />
            </label>
          ))}

          {selectedFields.includes("utm_campaign") ? (
            <label className="flex items-center gap-2 text-sm">
              <input
                checked={caseInsensitive}
                disabled={isPending}
                onChange={(event) => setCaseInsensitive(event.target.checked)}
                type="checkbox"
              />
              utm_campaign tidak membedakan huruf besar/kecil
            </label>
          ) : null}

          {formError ? (
            <p className="rounded bg-red-50 p-2 text-sm text-red-700">
              {formError}
            </p>
          ) : null}
          <div className="flex justify-end gap-2 pt-2">
            <button
              className="rounded-md border px-4 py-2 text-sm"
              onClick={resetForm}
              type="button"
            >
              Batal
            </button>
            <button
              className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
              disabled={
                isPending ||
                (formMode === "create" && landingPages.length === 0)
              }
              type="submit"
            >
              {isPending ? "Menyimpan..." : "Simpan Mapping"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={confirmation !== null}
        onClose={() => !isPending && setConfirmation(null)}
        title="Konfirmasi Evaluasi Ulang"
      >
        {confirmation ? (
          <div className="space-y-4">
            <p className="text-sm">
              Evaluasi ulang akan memproses transaksi saat ini—baik yang sudah
              maupun belum teratribusi—pada Landing Page{" "}
              <strong>{confirmation.landingPageName}</strong> menggunakan
              konfigurasi mapping yang berlaku saat setiap transaksi diproses.
            </p>
            {reevaluationError ? (
              <p className="rounded bg-red-50 p-3 text-sm text-red-700">
                {reevaluationError}
              </p>
            ) : null}
            <div className="flex justify-end gap-2">
              <button
                className="rounded-md border px-4 py-2 text-sm"
                onClick={() => setConfirmation(null)}
              >
                Batal
              </button>
              <button
                className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                disabled={isPending}
                onClick={() => runReevaluation(confirmation)}
              >
                {isPending
                  ? "Mengevaluasi..."
                  : reevaluationError
                    ? "Coba Lagi"
                    : "Jalankan Evaluasi Ulang"}
              </button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
