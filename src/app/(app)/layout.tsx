import type { ReactNode } from "react";

import { AppHeader } from "@/components/layout/app-header";
import { Sidebar } from "@/components/layout/sidebar";
import { isUserRole } from "@/modules/auth/permissions";
import { requireSession } from "@/modules/auth/session";

export default async function ProtectedLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  const session = await requireSession();
  const role = session.user.role;

  if (!isUserRole(role)) {
    throw new Error("Authenticated user has an unsupported role.");
  }

  return (
    <div className="min-h-screen">
      <Sidebar />
      <div className="lg:pl-64">
        <AppHeader
          user={{
            name: session.user.name,
            email: session.user.email,
            role,
          }}
        />
        <main className="p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
