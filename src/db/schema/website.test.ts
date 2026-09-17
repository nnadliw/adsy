import { describe, expect, it } from "vitest";

import {
  importBatchStatusEnum,
  websiteTransactions,
  websiteTransactionStatusEnum,
  websiteTransactionVersions,
  transactionAttributionHistory,
  transactionAttributionTriggerEnum,
} from "./website";

describe("website import schema constraints", () => {
  it("constrains transaction status to SUCCESS and WAITING only", () => {
    expect(websiteTransactionStatusEnum.enumValues).toEqual([
      "SUCCESS",
      "WAITING",
    ]);
  });

  it("constrains import batch status correctly", () => {
    expect(importBatchStatusEnum.enumValues).toEqual([
      "PENDING_REVIEW",
      "CONFIRMED",
      "ABORTED",
    ]);
  });

  it("links transaction to its import batch", () => {
    expect(websiteTransactions.importBatchId).toBeDefined();
  });

  it("links transaction version to its original transaction", () => {
    expect(websiteTransactionVersions.websiteTransactionId).toBeDefined();
  });

  it("links transaction version to its import batch", () => {
    expect(websiteTransactionVersions.importBatchId).toBeDefined();
  });

  it("uses bigint for monetary revenue to be integer-safe", () => {
    expect(websiteTransactions.revenue.columnType).toBe("PgBigInt64");
    expect(websiteTransactionVersions.revenue.columnType).toBe("PgBigInt64");
  });

  it("ensures version model contains full historical reconstruction state", () => {
    const versionKeys = Object.keys(websiteTransactionVersions);

    // Check canonical fields exist
    expect(versionKeys).toContain("status");
    expect(versionKeys).toContain("transactionDate");
    expect(versionKeys).toContain("revenue");

    // Check raw source fields exist
    expect(versionKeys).toContain("rawPaymentStatus");
    expect(versionKeys).toContain("rawUtmSource");
    expect(versionKeys).toContain("sourceExportTimestamp");
  });
});

describe("Current Attribution Pointers", () => {
  it("defines both pointer fields as nullable", () => {
    expect(websiteTransactions.metaCampaignId.notNull).toBe(false);
    expect(websiteTransactions.attributionMappingId.notNull).toBe(false);
  });
});

describe("Transaction Attribution History", () => {
  it("requires transaction version provenance", () => {
    expect(transactionAttributionHistory.transactionVersionId.notNull).toBe(
      true,
    );
  });

  it("locks trigger enum to approved values", () => {
    expect(transactionAttributionTriggerEnum.enumValues).toEqual([
      "IMPORT_EVALUATION",
      "MAPPING_CREATED",
      "MAPPING_UPDATED",
      "MAPPING_DEACTIVATED",
      "TRANSACTION_UPDATED",
      "MANUAL_REEVALUATION",
    ]);
  });

  it("does not duplicate source payload", () => {
    const keys = Object.keys(transactionAttributionHistory);
    expect(keys).not.toContain("rawUtmSource");
    expect(keys).not.toContain("revenue");
    expect(keys).not.toContain("invoiceId");
  });

  it("contains no PII fields", () => {
    const keys = Object.keys(transactionAttributionHistory);
    expect(keys).not.toContain("email");
    expect(keys).not.toContain("phone");
    expect(keys).not.toContain("name");
  });
});
