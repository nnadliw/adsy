import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { ApplicationError } from "@/lib/errors";
import { auth } from "@/modules/auth/auth";
import {
  hasPermission,
  isUserRole,
  type Permission,
  type UserRole,
} from "@/modules/auth/permissions";

export async function getCurrentSession() {
  return auth.api.getSession({ headers: await headers() });
}

export async function requireSession() {
  const session = await getCurrentSession();

  if (!session || session.user.status !== "ACTIVE") {
    redirect("/login");
  }

  return session;
}

export async function requirePermission(permission: Permission) {
  const session = await requireSession();
  const role = session.user.role;

  if (!isUserRole(role) || !hasPermission(role, permission)) {
    throw new ApplicationError({
      code: "FORBIDDEN",
      message: "Anda tidak memiliki izin untuk melakukan tindakan ini.",
      status: 403,
    });
  }

  return session as typeof session & {
    user: typeof session.user & { role: UserRole };
  };
}
