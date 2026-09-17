import { describe, it, expect } from "vitest";
import { getLifecycleLabel, getOutcomeLabel } from "./labels";

describe("Presentation Labels", () => {
  describe("getLifecycleLabel", () => {
    it("returns correct friendly labels", () => {
      expect(getLifecycleLabel("PENDING_REVIEW")).toBe("Menunggu Konfirmasi");
      expect(getLifecycleLabel("CONFIRMED")).toBe("Selesai");
      expect(getLifecycleLabel("ABORTED")).toBe("Dibatalkan");
    });
  });

  describe("getOutcomeLabel", () => {
    it("returns correct friendly labels", () => {
      expect(getOutcomeLabel("INSERTED")).toBe("Data Baru");
      expect(getOutcomeLabel("UPDATED")).toBe("Diperbarui");
      expect(getOutcomeLabel("UNCHANGED")).toBe("Tidak Ada Perubahan");
      expect(getOutcomeLabel("STALE")).toBe("Data Usang");
      expect(getOutcomeLabel("CONFLICT")).toBe("Konflik Data");
    });
  });
});
