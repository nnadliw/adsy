import { describe, expect, it } from "vitest";

import {
  importBatchStatusEnum,
  websiteTransactions,
  websiteTransactionStatusEnum,
  websiteTransactionVersions,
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
