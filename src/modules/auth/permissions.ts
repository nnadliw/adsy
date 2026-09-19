export const USER_ROLES = ["ADMIN", "OPERATOR"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const PERMISSIONS = {
  MANAGE_USERS: "manage:users",
  MANAGE_MASTER_DATA: "manage:master-data",
  MANAGE_ATTRIBUTION_MAPPINGS: "manage:attribution-mappings",
  IMPORT_WEBSITE_DATA: "operate:imports",
  CREATE_SNAPSHOT: "operate:snapshots",
  MANAGE_SNAPSHOTS: "manage:snapshots",
  VIEW_REPORTS: "view:reports",
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

const rolePermissions = {
  ADMIN: new Set<Permission>(Object.values(PERMISSIONS)),
  OPERATOR: new Set<Permission>([
    PERMISSIONS.IMPORT_WEBSITE_DATA,
    PERMISSIONS.CREATE_SNAPSHOT,
    PERMISSIONS.VIEW_REPORTS,
  ]),
} satisfies Record<UserRole, ReadonlySet<Permission>>;

export function isUserRole(value: unknown): value is UserRole {
  return typeof value === "string" && USER_ROLES.includes(value as UserRole);
}

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return rolePermissions[role].has(permission);
}

export function assertPermission(role: UserRole, permission: Permission): void {
  if (!hasPermission(role, permission)) {
    throw new Error(`Role ${role} is not authorized for ${permission}.`);
  }
}
