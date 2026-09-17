import { createAccessControl } from "better-auth/plugins/access";
import { adminAc, defaultStatements } from "better-auth/plugins/admin/access";

const statements = {
  ...defaultStatements,
  masterData: ["create", "read", "update", "deactivate"],
  attributionMapping: ["create", "read", "update", "deactivate"],
  import: ["create", "read"],
  snapshot: ["create", "read", "void"],
  report: ["read", "export"],
} as const;

export const accessControl = createAccessControl(statements);

export const adminRole = accessControl.newRole({
  ...adminAc.statements,
  masterData: ["create", "read", "update", "deactivate"],
  attributionMapping: ["create", "read", "update", "deactivate"],
  import: ["create", "read"],
  snapshot: ["create", "read", "void"],
  report: ["read", "export"],
});

export const operatorRole = accessControl.newRole({
  masterData: ["read"],
  attributionMapping: ["read"],
  import: ["create", "read"],
  snapshot: ["create", "read"],
  report: ["read", "export"],
});

export const authRoles = {
  ADMIN: adminRole,
  OPERATOR: operatorRole,
};
