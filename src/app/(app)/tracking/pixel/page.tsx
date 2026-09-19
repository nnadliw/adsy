import { requirePermission } from "@/modules/auth/session";
import { db } from "@/db/client";
import { eq, desc } from "drizzle-orm";
import { landingPages } from "@/db/schema/master-data";
import { getPixelSnapshotPreview } from "@/modules/snapshots/application/preview-service";
import { PixelClient } from "./client";

export default async function TrackingPixelPage({
  searchParams,
}: {
  searchParams: { lp?: string; date?: string };
}) {
  await requirePermission("operate:snapshots");

  const activeLPs = await db.query.landingPages.findMany({
    where: eq(landingPages.status, "ACTIVE"),
    orderBy: desc(landingPages.createdAt),
  });

  const lp = searchParams.lp;
  const date = searchParams.date;

  let preview = null;
  let previewError = null;

  const activeLp = activeLPs.find((p) => p.id === lp);

  if (lp && date) {
    if (!activeLp) {
      previewError = "Landing Page tidak aktif atau tidak ditemukan.";
    } else {
      try {
        preview = await getPixelSnapshotPreview({
          landingPageId: lp,
          businessDate: date,
        });
      } catch (error) {
        const e = error as Error;
        if (
          e.message.includes("Invalid date") ||
          e.message.includes("businessDate")
        ) {
          previewError = "Tanggal bisnis tidak valid.";
        } else if (e.message.includes("Landing Page not found")) {
          previewError = "Landing Page tidak ditemukan. Muat ulang halaman.";
        } else {
          previewError = "Gagal memuat data preview.";
        }
      }
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Analisa Pixel</h1>
      </div>

      <PixelClient
        activeLPs={activeLPs}
        initialPreview={preview}
        initialPreviewError={previewError}
        selectedLp={lp}
        selectedDate={date}
      />
    </div>
  );
}
