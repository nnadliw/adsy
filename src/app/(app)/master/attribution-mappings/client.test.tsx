import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AttributionMappingAdminRow } from "@/modules/master-data/attribution-mapping-queries";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  deactivate: vi.fn(),
  reactivate: vi.fn(),
  listOptions: vi.fn(),
  reevaluate: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push, refresh: mocks.refresh }),
  usePathname: () => "/master/attribution-mappings",
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("../(actions)", () => ({
  createAttributionMappingAction: mocks.create,
  updateAttributionMappingAction: mocks.update,
  deactivateAttributionMappingAction: mocks.deactivate,
  reactivateAttributionMappingAction: mocks.reactivate,
  listActiveMetaCampaignOptionsForLandingPageAction: mocks.listOptions,
  runLandingPageReevaluationAction: mocks.reevaluate,
}));

import { AttributionMappingsClient } from "./client";

const landingPages = [
  {
    id: "lp-1",
    name: "Landing One",
    status: "ACTIVE" as const,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
  },
];

const activeMapping: AttributionMappingAdminRow = {
  id: "mapping-1",
  landingPageId: "lp-1",
  landingPageName: "Landing One",
  landingPageStatus: "ACTIVE" as const,
  metaCampaignId: "campaign-1",
  metaCampaignName: "Campaign One",
  metaCampaignStatus: "INACTIVE" as const,
  adAccountName: "Account One",
  status: "ACTIVE" as const,
  signature: {
    fields: ["utm_source", "utm_campaign"] as const,
    values: { utm_source: "facebook", utm_campaign: "Sale" },
    utmCampaignCaseInsensitive: true,
  },
  updatedAt: new Date("2026-09-18T00:00:00.000Z"),
};

function renderClient(
  role: "ADMIN" | "OPERATOR",
  data: readonly AttributionMappingAdminRow[] = [activeMapping],
  availableLandingPages = landingPages,
) {
  return render(
    <AttributionMappingsClient
      data={data}
      landingPages={availableLandingPages}
      page={1}
      total={data.length}
      totalPages={1}
      userRole={role}
    />,
  );
}

describe("AttributionMappingsClient", () => {
  afterEach(cleanup);

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.create.mockResolvedValue({
      success: true,
      code: "MAPPING_CREATED",
      message: "Mapping berhasil dibuat. Data lama belum dievaluasi ulang.",
    });
    mocks.update.mockResolvedValue({
      success: true,
      code: "MAPPING_UPDATED",
      message: "Mapping berhasil diperbarui. Data lama belum dievaluasi ulang.",
    });
    mocks.deactivate.mockResolvedValue({
      success: true,
      code: "MAPPING_DEACTIVATED",
      message:
        "Mapping berhasil dinonaktifkan. Data lama belum dievaluasi ulang.",
    });
    mocks.reactivate.mockResolvedValue({
      success: true,
      code: "MAPPING_REACTIVATED",
      message:
        "Mapping berhasil diaktifkan kembali. Data lama belum dievaluasi ulang.",
    });
    mocks.listOptions.mockResolvedValue([
      {
        id: "campaign-new",
        name: "Campaign New",
        adAccountName: "Account One",
        landingPageId: "lp-1",
      },
    ]);
    mocks.reevaluate.mockResolvedValue({
      success: true,
      data: {
        total: 2,
        processed: 2,
        changed: 1,
        noChange: 0,
        skipped: 0,
        failed: 1,
        errors: [
          { transactionId: "tx-1", error: "TRANSACTION_EVALUATION_FAILED" },
        ],
      },
    });
  });

  it("gives OPERATOR read-only visibility including inactive-target warning", () => {
    renderClient("OPERATOR");

    expect(screen.getByText("Campaign One")).toBeInTheDocument();
    expect(screen.getByText(/facebook/)).toBeInTheDocument();
    expect(
      screen.getByText("Meta Campaign tujuan saat ini nonaktif."),
    ).toBeInTheDocument();
    expect(screen.getByText("Akses baca saja")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Tambah Mapping" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Nonaktifkan" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Evaluasi Ulang" }),
    ).not.toBeInTheDocument();
  });

  it("creates Landing-Page-first with server-filtered campaign options and no client status", async () => {
    const user = userEvent.setup();
    renderClient("ADMIN", []);

    await user.click(screen.getByRole("button", { name: "Tambah Mapping" }));
    await user.selectOptions(
      screen.getByLabelText("Landing Page tujuan"),
      "lp-1",
    );
    await waitFor(() => expect(mocks.listOptions).toHaveBeenCalledWith("lp-1"));
    await waitFor(() => expect(screen.getByRole("option", { name: /Campaign New/ })).toBeInTheDocument());
    await user.selectOptions(
      screen.getByLabelText("Meta Campaign tujuan"),
      "campaign-new",
    );
    await user.click(screen.getByLabelText("utm_source"));
    await user.type(screen.getByLabelText("Nilai tepat utm_source"), "google");
    await user.click(screen.getByRole("button", { name: "Simpan Mapping" }));

    await waitFor(() =>
      expect(mocks.create).toHaveBeenCalledWith({
        metaCampaignId: "campaign-new",
        signature: {
          fields: ["utm_source"],
          values: { utm_source: "google" },
          utmCampaignCaseInsensitive: false,
        },
      }),
    );
    expect(JSON.stringify(mocks.create.mock.calls[0][0])).not.toContain(
      "status",
    );
    expect(mocks.reevaluate).not.toHaveBeenCalled();

    await user.click(
      screen.getByRole("button", { name: "Evaluasi Ulang Landing Page" }),
    );
    await user.click(
      screen.getByRole("button", { name: "Jalankan Evaluasi Ulang" }),
    );
    await waitFor(() =>
      expect(mocks.reevaluate).toHaveBeenCalledWith({
        landingPageId: "lp-1",
        reason: "mappingCreated",
      }),
    );
  });

  it("shows a clear create state when no Landing Pages exist", async () => {
    const user = userEvent.setup();
    renderClient("ADMIN", [], []);

    await user.click(screen.getByRole("button", { name: "Tambah Mapping" }));
    expect(
      screen.getByText(
        /Belum ada Landing Page.*Buat Landing Page terlebih dahulu/,
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Landing Page tujuan")).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Simpan Mapping" }),
    ).toBeDisabled();
  });

  it("keeps Landing Page and target immutable while editing only the signature", async () => {
    const user = userEvent.setup();
    renderClient("ADMIN");

    await user.click(screen.getByRole("button", { name: "Edit Signature" }));
    expect(
      screen.getByText(/Landing Page dan target tidak dapat diubah/),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Landing One", { selector: "strong" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Campaign One", { selector: "strong" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByLabelText("Meta Campaign tujuan"),
    ).not.toBeInTheDocument();

    await user.click(screen.getByLabelText("utm_campaign"));
    await user.click(screen.getByRole("button", { name: "Simpan Mapping" }));
    await waitFor(() => expect(mocks.update).toHaveBeenCalledOnce());
    expect(mocks.update.mock.calls[0][1].utmCampaignCaseInsensitive).toBe(
      false,
    );
    expect(mocks.reevaluate).not.toHaveBeenCalled();

    await user.click(
      screen.getByRole("button", { name: "Evaluasi Ulang Landing Page" }),
    );
    await user.click(
      screen.getByRole("button", { name: "Jalankan Evaluasi Ulang" }),
    );
    await waitFor(() =>
      expect(mocks.reevaluate).toHaveBeenCalledWith({
        landingPageId: "lp-1",
        reason: "mappingUpdated",
      }),
    );
  });

  it("keeps lifecycle mutation separate and retains mappingDeactivated reevaluation context", async () => {
    const user = userEvent.setup();
    renderClient("ADMIN");

    await user.click(screen.getByRole("button", { name: "Nonaktifkan" }));
    await waitFor(() =>
      expect(mocks.deactivate).toHaveBeenCalledWith("mapping-1"),
    );
    expect(mocks.reevaluate).not.toHaveBeenCalled();

    await user.click(
      screen.getByRole("button", { name: "Evaluasi Ulang Landing Page" }),
    );
    await user.click(
      screen.getByRole("button", { name: "Jalankan Evaluasi Ulang" }),
    );
    await waitFor(() =>
      expect(mocks.reevaluate).toHaveBeenCalledWith({
        landingPageId: "lp-1",
        reason: "mappingDeactivated",
      }),
    );
  });

  it("shows structured reactivation feedback without auto-reevaluation", async () => {
    const user = userEvent.setup();
    mocks.reactivate.mockResolvedValueOnce({
      success: false,
      code: "INACTIVE_ATTRIBUTION_TARGET_CAMPAIGN",
      message:
        "Meta Campaign tujuan tidak aktif. Aktifkan campaign terlebih dahulu.",
    });
    renderClient("ADMIN", [{ ...activeMapping, status: "INACTIVE" as const }]);

    await user.click(screen.getByRole("button", { name: "Aktifkan Kembali" }));
    expect(
      await screen.findByText(
        "Meta Campaign tujuan tidak aktif. Aktifkan campaign terlebih dahulu.",
      ),
    ).toBeInTheDocument();
    expect(mocks.reevaluate).not.toHaveBeenCalled();
  });

  it("retains mappingReactivated reevaluation context after successful activation", async () => {
    const user = userEvent.setup();
    renderClient("ADMIN", [
      {
        ...activeMapping,
        status: "INACTIVE" as const,
        metaCampaignStatus: "ACTIVE" as const,
      },
    ]);

    await user.click(screen.getByRole("button", { name: "Aktifkan Kembali" }));
    await waitFor(() => expect(mocks.reactivate).toHaveBeenCalledOnce());
    expect(mocks.reevaluate).not.toHaveBeenCalled();
    await user.click(
      screen.getByRole("button", { name: "Evaluasi Ulang Landing Page" }),
    );
    await user.click(
      screen.getByRole("button", { name: "Jalankan Evaluasi Ulang" }),
    );
    await waitFor(() =>
      expect(mocks.reevaluate).toHaveBeenCalledWith({
        landingPageId: "lp-1",
        reason: "mappingReactivated",
      }),
    );
  });

  it("uses manualReevaluation and represents partial failure as committed partial completion", async () => {
    const user = userEvent.setup();
    renderClient("ADMIN");

    await user.click(screen.getByRole("button", { name: "Evaluasi Ulang" }));
    expect(
      screen.getByText(/baik yang sudah maupun belum teratribusi/),
    ).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "Jalankan Evaluasi Ulang" }),
    );

    await waitFor(() =>
      expect(mocks.reevaluate).toHaveBeenCalledWith({
        landingPageId: "lp-1",
        reason: "manualReevaluation",
      }),
    );
    expect(
      await screen.findByText(
        "Evaluasi ulang selesai dengan beberapa kegagalan",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Hasil yang sudah berhasil diproses tetap tersimpan."),
    ).toBeInTheDocument();
    const result = screen.getByText("Total diproses").closest("dl");
    expect(result).not.toBeNull();
    expect(within(result!).getByText("2")).toBeInTheDocument();
  });

  it("keeps a safe retry after an interrupted reevaluation request", async () => {
    const user = userEvent.setup();
    mocks.reevaluate
      .mockRejectedValueOnce(new Error("connection interrupted"))
      .mockResolvedValueOnce({
        success: true,
        data: {
          total: 0,
          processed: 0,
          changed: 0,
          noChange: 0,
          skipped: 0,
          failed: 0,
          errors: [],
        },
      });
    renderClient("ADMIN");

    await user.click(screen.getByRole("button", { name: "Evaluasi Ulang" }));
    await user.click(
      screen.getByRole("button", { name: "Jalankan Evaluasi Ulang" }),
    );
    expect(
      await screen.findByText(/Evaluasi ulang aman untuk dicoba kembali/),
    ).toBeInTheDocument();
    const retry = await waitFor(
      () => screen.getByRole("button", { name: "Coba Lagi" }),
      { timeout: 5_000 },
    );
    await user.click(retry);
    await waitFor(() => expect(mocks.reevaluate).toHaveBeenCalledTimes(2));
  });
});
