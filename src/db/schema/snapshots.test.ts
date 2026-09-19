import { describe, expect, it } from "vitest";
import {
  pixelSnapshots,
  pixelSnapshotItems,
  pixelSnapshotMemberships,
  pixelSnapshotStatusEnum,
} from "./snapshots";
import { getTableConfig } from "drizzle-orm/pg-core";

describe("Snapshots Schema Structural Constraints", () => {
  it("defines status enum correctly", () => {
    expect(pixelSnapshotStatusEnum.enumValues).toEqual(["VALID", "VOID"]);
  });

  it("ensures replacing snapshot ID is unique", () => {
    const tableConfig = getTableConfig(pixelSnapshots);
    const hasUniqueReplace = tableConfig.indexes.some((idx) => {
      const idxStr = idx.config.name;
      return idxStr === "pixel_snapshots_replacement_unique";
    });
    expect(hasUniqueReplace).toBe(true);
  });

  it("contains void metadata check constraint", () => {
    const tableConfig = getTableConfig(pixelSnapshots);
    const hasCheck = tableConfig.checks.some(
      (check) => check.name === "pixel_snapshots_void_metadata_check",
    );
    expect(hasCheck).toBe(true);
  });

  it("contains non-negative check constraints on items", () => {
    const tableConfig = getTableConfig(pixelSnapshotItems);
    const checkNames = tableConfig.checks.map((c) => c.name);
    expect(checkNames).toContain("pixel_snapshots_items_meta_leads_check");
    expect(checkNames).toContain("pixel_snapshots_items_spend_check");
    expect(checkNames).toContain(
      "pixel_snapshots_items_meta_conversion_value_check",
    );
    expect(checkNames).toContain("pixel_snapshots_items_website_leads_check");
  });

  it("contains unique constraint for one campaign per snapshot", () => {
    const tableConfig = getTableConfig(pixelSnapshotItems);
    const hasUnique = tableConfig.uniqueConstraints.some(
      (c) => c.name === "pixel_snapshot_items_snapshot_campaign_unique",
    );
    expect(hasUnique).toBe(true);
  });

  it("contains unique constraint for one transaction per snapshot", () => {
    const tableConfig = getTableConfig(pixelSnapshotMemberships);
    const hasUnique = tableConfig.uniqueConstraints.some(
      (c) => c.name === "pixel_snapshot_memberships_snapshot_tx_unique",
    );
    expect(hasUnique).toBe(true);
  });

  it("contains item/snapshot composite FK", () => {
    const tableConfig = getTableConfig(pixelSnapshotMemberships);
    const hasFK = tableConfig.foreignKeys.some(
      (fk) => fk.getName() === "pixel_snapshot_memberships_item_snapshot_fk",
    );
    expect(hasFK).toBe(true);
  });

  it("contains tx/version composite FK", () => {
    const tableConfig = getTableConfig(pixelSnapshotMemberships);
    const hasFK = tableConfig.foreignKeys.some(
      (fk) => fk.getName() === "pixel_snapshot_memberships_tx_version_fk",
    );
    expect(hasFK).toBe(true);
  });

  it("does not have speculative website metrics fields in items", () => {
    const columns = getTableConfig(pixelSnapshotItems).columns.map(
      (c) => c.name,
    );
    expect(columns).not.toContain("success_leads_at_snapshot");
    expect(columns).not.toContain("waiting_leads_at_snapshot");
    expect(columns).not.toContain("success_revenue_at_snapshot");
    expect(columns).not.toContain("waiting_revenue_at_snapshot");
  });

  it("uses restrict deletion behavior for critical historical FKs", () => {
    const itemTableConfig = getTableConfig(pixelSnapshotItems);
    itemTableConfig.foreignKeys.forEach((fk) => {
      expect(fk.onDelete).toBe("restrict");
    });

    const membershipTableConfig = getTableConfig(pixelSnapshotMemberships);
    membershipTableConfig.foreignKeys.forEach((fk) => {
      expect(fk.onDelete).toBe("restrict");
    });
  });
});
