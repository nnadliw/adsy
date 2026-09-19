export function mapSnapshotErrorToBahasa(errorMsg: string): string {
  if (errorMsg.includes("SNAPSHOT_NO_ACTIVE_CAMPAIGNS")) {
    return "Tidak ada Meta Campaign aktif pada Landing Page ini.";
  }
  if (errorMsg.includes("SNAPSHOT_DUPLICATE_CAMPAIGN_ITEM")) {
    return "Terdapat data Campaign yang duplikat dalam pengajuan.";
  }
  if (errorMsg.includes("SNAPSHOT_CAMPAIGN_MEMBERSHIP_CHANGED")) {
    return "Daftar Campaign telah berubah di server. Mohon periksa kembali data terbaru.";
  }
  if (errorMsg.includes("SNAPSHOT_CAMPAIGN_ITEM_SET_MISMATCH")) {
    return "Data Campaign yang diajukan tidak sesuai dengan yang aktif saat ini.";
  }
  if (errorMsg.includes("SNAPSHOT_WEBSITE_DATA_UNKNOWN")) {
    return "Data website belum tersedia untuk Landing Page dan tanggal ini.";
  }
  if (errorMsg.includes("SNAPSHOT_TRANSACTION_VERSION_PROVENANCE_INVALID")) {
    return "Terjadi masalah pada sinkronisasi versi transaksi. Silakan coba lagi nanti.";
  }
  if (
    errorMsg.includes("Invalid metaLeads") ||
    errorMsg.includes("invalid Meta Leads")
  ) {
    return "Nilai IKLAN tidak valid.";
  }
  if (
    errorMsg.includes("Invalid spend") ||
    errorMsg.includes("invalid Spend")
  ) {
    return "Nilai Spend tidak valid.";
  }
  if (
    errorMsg.includes("Invalid metaConversionValue") ||
    errorMsg.includes("invalid Meta Conversion Value")
  ) {
    return "Nilai Meta Conversion Value tidak valid.";
  }
  if (errorMsg.includes("UNAUTHORIZED") || errorMsg.includes("permission")) {
    return "Anda tidak memiliki akses untuk melakukan tindakan ini.";
  }

  if (errorMsg.includes("SNAPSHOT_VOID_REASON_INVALID")) {
    return "Alasan pembatalan (VOID) tidak valid.";
  }
  if (errorMsg.includes("SNAPSHOT_ALREADY_VOID")) {
    return "Snapshot sudah di-VOID oleh proses lain.";
  }

  return "Operasi tidak dapat diselesaikan. Silakan coba lagi.";
}
