import { describe, it, expect } from "vitest";
import { mapSnapshotErrorToBahasa } from "./error-messages";

describe("mapSnapshotErrorToBahasa", () => {
  it("maps SNAPSHOT_NO_ACTIVE_CAMPAIGNS", () => {
    expect(mapSnapshotErrorToBahasa("SNAPSHOT_NO_ACTIVE_CAMPAIGNS")).toBe(
      "Tidak ada Meta Campaign aktif pada Landing Page ini.",
    );
  });

  it("maps SNAPSHOT_DUPLICATE_CAMPAIGN_ITEM", () => {
    expect(mapSnapshotErrorToBahasa("SNAPSHOT_DUPLICATE_CAMPAIGN_ITEM")).toBe(
      "Terdapat data Campaign yang duplikat dalam pengajuan.",
    );
  });

  it("maps SNAPSHOT_CAMPAIGN_MEMBERSHIP_CHANGED", () => {
    expect(
      mapSnapshotErrorToBahasa("SNAPSHOT_CAMPAIGN_MEMBERSHIP_CHANGED"),
    ).toBe(
      "Daftar Campaign telah berubah di server. Mohon periksa kembali data terbaru.",
    );
  });

  it("maps SNAPSHOT_CAMPAIGN_ITEM_SET_MISMATCH", () => {
    expect(
      mapSnapshotErrorToBahasa("SNAPSHOT_CAMPAIGN_ITEM_SET_MISMATCH"),
    ).toBe(
      "Data Campaign yang diajukan tidak sesuai dengan yang aktif saat ini.",
    );
  });

  it("maps SNAPSHOT_WEBSITE_DATA_UNKNOWN", () => {
    expect(mapSnapshotErrorToBahasa("SNAPSHOT_WEBSITE_DATA_UNKNOWN")).toBe(
      "Data website belum tersedia untuk Landing Page dan tanggal ini.",
    );
  });

  it("maps SNAPSHOT_TRANSACTION_VERSION_PROVENANCE_INVALID", () => {
    expect(
      mapSnapshotErrorToBahasa(
        "SNAPSHOT_TRANSACTION_VERSION_PROVENANCE_INVALID",
      ),
    ).toBe(
      "Terjadi masalah pada sinkronisasi versi transaksi. Silakan coba lagi nanti.",
    );
  });

  it("maps invalid Meta Leads", () => {
    expect(mapSnapshotErrorToBahasa("Invalid metaLeads for campaign c-1")).toBe(
      "Nilai IKLAN tidak valid.",
    );
  });

  it("maps invalid Spend", () => {
    expect(mapSnapshotErrorToBahasa("Invalid spend for campaign c-1")).toBe(
      "Nilai Spend tidak valid.",
    );
  });

  it("maps invalid Meta Conversion Value", () => {
    expect(
      mapSnapshotErrorToBahasa("Invalid metaConversionValue for campaign c-1"),
    ).toBe("Nilai Meta Conversion Value tidak valid.");
  });

  it("maps permission / unauthorized failure", () => {
    expect(mapSnapshotErrorToBahasa("UNAUTHORIZED: missing permission")).toBe(
      "Anda tidak memiliki akses untuk melakukan tindakan ini.",
    );
  });

  it("maps raw DB error / unexpected error to safe generic message without exposing DB details", () => {
    const rawDbError =
      "error: duplicate key value violates unique constraint 'pixel_snapshots_pkey' at pg_execute";
    expect(mapSnapshotErrorToBahasa(rawDbError)).toBe(
      "Operasi tidak dapat diselesaikan. Silakan coba lagi.",
    );
  });
});
