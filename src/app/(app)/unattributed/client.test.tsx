import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { UnattributedClient } from "./client";
import type {
  UnattributedTransaction,
  UnattributedReason,
} from "@/modules/attribution/application/unattributed-queries";
import { runManualAttributionAction } from "./(actions)/run-manual-attribution";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/unattributed",
}));

vi.mock("./(actions)/run-manual-attribution", () => ({
  runManualAttributionAction: vi.fn().mockResolvedValue({ status: "success", message: "ok" }),
}));

window.alert = vi.fn();

const mockTransaction = (
  reason: UnattributedReason,
): UnattributedTransaction => ({
  id: "tx-1",
  invoiceId: "INV-001",
  transactionDate: new Date("2026-01-01T00:00:00Z"),
  landingPageId: "lp-uuid-1234",
  landingPageName: "LP Test",
  revenue: 100000n,
  rawPaymentStatus: "PAID",
  rawUtmSource: "fb",
  rawUtmMedium: "cpc",
  rawUtmCampaign: "sale",
  rawUtmContent: null,
  rawUtmTerm: null,
  rawUtmId: null,
  reason,
});

function renderClient(role: "ADMIN" | "OPERATOR", reason: UnattributedReason) {
  return render(
    <UnattributedClient
      data={[mockTransaction(reason)]}
      totalPages={1}
      landingPages={[
        {
          id: "lp-uuid-1234",
          name: "LP Test",
          status: "ACTIVE",
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ]}
      userRole={role}
    />,
  );
}

describe("UnattributedClient Handoff", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("ADMIN + NO_USABLE_UTM -> no Kelola Mapping", () => {
    renderClient("ADMIN", "NO_USABLE_UTM");
    expect(screen.queryByText("Kelola Mapping")).not.toBeInTheDocument();
    expect(screen.queryByText("Lihat Mapping")).not.toBeInTheDocument();
    expect(
      screen.queryByText("Evaluasi Ulang Transaksi"),
    ).not.toBeInTheDocument();
  });

  it("OPERATOR + NO_USABLE_UTM -> no Lihat Mapping", () => {
    renderClient("OPERATOR", "NO_USABLE_UTM");
    expect(screen.queryByText("Kelola Mapping")).not.toBeInTheDocument();
    expect(screen.queryByText("Lihat Mapping")).not.toBeInTheDocument();
  });

  it("ADMIN + NO_ACTIVE_MAPPING_MATCH -> Kelola Mapping", () => {
    renderClient("ADMIN", "NO_ACTIVE_MAPPING_MATCH");
    const link = screen.getByRole("link", { name: "Kelola Mapping" });
    expect(link).toHaveAttribute(
      "href",
      "/master/attribution-mappings?lp=lp-uuid-1234",
    );
    expect(
      screen.queryByText("Evaluasi Ulang Transaksi"),
    ).not.toBeInTheDocument();
  });

  it("OPERATOR + NO_ACTIVE_MAPPING_MATCH -> Lihat Mapping", () => {
    renderClient("OPERATOR", "NO_ACTIVE_MAPPING_MATCH");
    const link = screen.getByRole("link", { name: "Lihat Mapping" });
    expect(link).toHaveAttribute(
      "href",
      "/master/attribution-mappings?lp=lp-uuid-1234",
    );
    expect(screen.queryByText("Kelola Mapping")).not.toBeInTheDocument();
  });

  it("ADMIN + MATCH_AVAILABLE -> Evaluasi Ulang Transaksi, no Kelola Mapping", async () => {
    const user = userEvent.setup();
    renderClient("ADMIN", "MATCH_AVAILABLE");

    expect(screen.queryByText("Kelola Mapping")).not.toBeInTheDocument();
    expect(screen.queryByText("Lihat Mapping")).not.toBeInTheDocument();

    const button = screen.getByRole("button", {
      name: "Evaluasi Ulang Transaksi",
    });
    await user.click(button);
    expect(runManualAttributionAction).toHaveBeenCalledWith("tx-1");
  });

  it("OPERATOR + MATCH_AVAILABLE -> Lihat Mapping, no transaction reevaluation", () => {
    renderClient("OPERATOR", "MATCH_AVAILABLE");
    const link = screen.getByRole("link", { name: "Lihat Mapping" });
    expect(link).toHaveAttribute(
      "href",
      "/master/attribution-mappings?lp=lp-uuid-1234",
    );
    expect(
      screen.queryByText("Evaluasi Ulang Transaksi"),
    ).not.toBeInTheDocument();
  });

  it("ADMIN + ATTRIBUTION_CONFIGURATION_ERROR -> Kelola Mapping", () => {
    renderClient("ADMIN", "ATTRIBUTION_CONFIGURATION_ERROR");
    const link = screen.getByRole("link", { name: "Kelola Mapping" });
    expect(link).toHaveAttribute(
      "href",
      "/master/attribution-mappings?lp=lp-uuid-1234",
    );
  });

  it("OPERATOR + ATTRIBUTION_CONFIGURATION_ERROR -> Lihat Mapping", () => {
    renderClient("OPERATOR", "ATTRIBUTION_CONFIGURATION_ERROR");
    const link = screen.getByRole("link", { name: "Lihat Mapping" });
    expect(link).toHaveAttribute(
      "href",
      "/master/attribution-mappings?lp=lp-uuid-1234",
    );
  });

  it("contains no mapping mutation controls", () => {
    renderClient("ADMIN", "NO_ACTIVE_MAPPING_MATCH");
    expect(
      screen.queryByRole("button", { name: /Tambah Mapping/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Edit Mapping/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Nonaktifkan Mapping/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Aktifkan Kembali/i }),
    ).not.toBeInTheDocument();
  });
});
