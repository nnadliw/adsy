import { describe, expect, it } from "vitest";

import {
  hasPermission,
  isUserRole,
  PERMISSIONS,
} from "@/modules/auth/permissions";

describe("role permissions", () => {
  it("allows operators to import, snapshot, and view reports", () => {
    expect(hasPermission("OPERATOR", PERMISSIONS.IMPORT_WEBSITE_DATA)).toBe(
      true,
    );
    expect(hasPermission("OPERATOR", PERMISSIONS.CREATE_SNAPSHOT)).toBe(true);
    expect(hasPermission("OPERATOR", PERMISSIONS.VIEW_REPORTS)).toBe(true);
  });

  it("keeps reusable attribution mapping management admin-only", () => {
    expect(
      hasPermission("ADMIN", PERMISSIONS.MANAGE_ATTRIBUTION_MAPPINGS),
    ).toBe(true);
    expect(
      hasPermission("OPERATOR", PERMISSIONS.MANAGE_ATTRIBUTION_MAPPINGS),
    ).toBe(false);
  });

  it("rejects an unknown role", () => {
    expect(isUserRole("ADMIN")).toBe(true);
    expect(isUserRole("OWNER")).toBe(false);
  });
});
