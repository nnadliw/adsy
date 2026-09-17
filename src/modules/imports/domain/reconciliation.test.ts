import { describe, expect, it } from "vitest";
import {
  determineReconciliationOutcome,
  isCanonicalStateIdentical,
} from "./reconciliation";
import type { CanonicalWebsiteTransaction } from "./types";
import type { StagedWebsiteRow } from "./staging-schema";

describe("reconciliation domain logic", () => {
  const baseStaged: StagedWebsiteRow = {
    sourceRowNumber: 2,
    invoiceId: "INV-1",
    transactionDate: "2024-01-01T10:00:00Z",
    canonicalStatus: "SUCCESS",
    rawPaymentStatus: "Settled",
    canonicalRevenue: 10000n,
    rawUtmSource: "fb",
    rawUtmMedium: "cpc",
    rawUtmCampaign: "camp1",
    rawUtmTerm: "term1",
    rawUtmContent: "content1",
    rawUtmId: "123",
    sourceProgram: "Prog1",
    isValid: true,
    reasons: [],
  };

  const baseCurrent: CanonicalWebsiteTransaction = {
    invoiceId: "INV-1",
    transactionDate: new Date("2024-01-01T10:00:00Z"),
    status: "SUCCESS",
    rawPaymentStatus: "Settled",
    revenue: 10000n,
    utm: {
      source: "fb",
      medium: "cpc",
      campaign: "camp1",
      term: "term1",
      content: "content1",
      id: "123",
    },
    sourceProgram: "Prog1",
    sourceRowNumber: 1,
    sourceExportTimestamp: new Date("2024-01-01T11:00:00Z"),
    importBatchId: "batch-old",
  };

  describe("isCanonicalStateIdentical", () => {
    it("returns true for identical payload", () => {
      expect(isCanonicalStateIdentical(baseStaged, baseCurrent)).toBe(true);
    });

    it("ignores non-canonical fields (sourceRowNumber)", () => {
      const staged = { ...baseStaged, sourceRowNumber: 99 };
      expect(isCanonicalStateIdentical(staged, baseCurrent)).toBe(true);
    });

    it("returns false if canonicalStatus differs", () => {
      const staged = { ...baseStaged, canonicalStatus: "WAITING" as const };
      expect(isCanonicalStateIdentical(staged, baseCurrent)).toBe(false);
    });

    it("returns false if transactionDate differs", () => {
      const staged = { ...baseStaged, transactionDate: "2024-01-01T10:00:01Z" };
      expect(isCanonicalStateIdentical(staged, baseCurrent)).toBe(false);
    });

    it("returns false if revenue differs", () => {
      const staged = { ...baseStaged, canonicalRevenue: 20000n };
      expect(isCanonicalStateIdentical(staged, baseCurrent)).toBe(false);
    });

    it("returns false if UTM fields differ", () => {
      const staged = { ...baseStaged, rawUtmSource: "ig" };
      expect(isCanonicalStateIdentical(staged, baseCurrent)).toBe(false);
    });
  });

  describe("determineReconciliationOutcome", () => {
    it("INSERTED when no current transaction", () => {
      const result = determineReconciliationOutcome(
        baseStaged,
        null,
        new Date("2024-01-01T12:00:00Z"),
      );
      expect(result.outcome).toBe("INSERTED");
    });

    it("STALE when incoming < current, even if changed", () => {
      const changedStaged = {
        ...baseStaged,
        canonicalStatus: "WAITING" as const,
      };
      const result = determineReconciliationOutcome(
        changedStaged,
        baseCurrent, // current = 11:00
        new Date("2024-01-01T10:00:00Z"), // incoming = 10:00
      );
      expect(result.outcome).toBe("STALE");
    });

    it("STALE when incoming < current and identical", () => {
      const result = determineReconciliationOutcome(
        baseStaged,
        baseCurrent, // current = 11:00
        new Date("2024-01-01T10:00:00Z"), // incoming = 10:00
      );
      expect(result.outcome).toBe("STALE");
    });

    it("UNCHANGED when incoming == current and identical", () => {
      const result = determineReconciliationOutcome(
        baseStaged,
        baseCurrent, // current = 11:00
        new Date("2024-01-01T11:00:00Z"), // incoming = 11:00
      );
      expect(result.outcome).toBe("UNCHANGED");
    });

    it("CONFLICT when incoming == current and changed", () => {
      const changedStaged = {
        ...baseStaged,
        canonicalStatus: "WAITING" as const,
      };
      const result = determineReconciliationOutcome(
        changedStaged,
        baseCurrent, // current = 11:00
        new Date("2024-01-01T11:00:00Z"), // incoming = 11:00
      );
      expect(result.outcome).toBe("CONFLICT");
      expect(result.conflictReason).toBe("EQUAL_TIMESTAMP_DIFFERENT_PAYLOAD");
    });

    it("UNCHANGED when incoming > current and identical", () => {
      const result = determineReconciliationOutcome(
        baseStaged,
        baseCurrent, // current = 11:00
        new Date("2024-01-01T12:00:00Z"), // incoming = 12:00
      );
      expect(result.outcome).toBe("UNCHANGED");
    });

    it("UPDATED when incoming > current and changed", () => {
      const changedStaged = {
        ...baseStaged,
        canonicalStatus: "WAITING" as const,
      };
      const result = determineReconciliationOutcome(
        changedStaged,
        baseCurrent, // current = 11:00
        new Date("2024-01-01T12:00:00Z"), // incoming = 12:00
      );
      expect(result.outcome).toBe("UPDATED");
    });

    it("UPDATED on UTM-only change", () => {
      const changedStaged = { ...baseStaged, rawUtmCampaign: "camp2" };
      const result = determineReconciliationOutcome(
        changedStaged,
        baseCurrent, // current = 11:00
        new Date("2024-01-01T12:00:00Z"), // incoming = 12:00
      );
      expect(result.outcome).toBe("UPDATED");
    });
  });
});
