"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { authClient } from "@/modules/auth/auth-client";

export function SignOutButton() {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  return (
    <button
      className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm text-slate-300 transition hover:bg-white/8 hover:text-white disabled:opacity-50"
      disabled={isPending}
      onClick={async () => {
        setIsPending(true);
        await authClient.signOut();
        router.replace("/login");
        router.refresh();
      }}
      type="button"
    >
      <LogOut aria-hidden className="size-4" />
      {isPending ? "Keluar..." : "Keluar"}
    </button>
  );
}
