import { requirePermission } from "@/modules/auth/session";
import { SnapshotQueriesService } from "@/modules/snapshots/application/queries";
import { getPixelSnapshotPreview } from "@/modules/snapshots/application/preview-service";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ReplacePixelClient } from "./replace-pixel-client";

export default async function ReplaceSnapshotPage({
  params,
}: {
  params: Promise<{ snapshotId: string }> | { snapshotId: string };
}) {
  await requirePermission("manage:snapshots");

  const resolvedParams = await params;
  const snapshotId = resolvedParams.snapshotId;

  const queries = new SnapshotQueriesService();
  let detail;

  try {
    detail = await queries.getSnapshotDetail(snapshotId);
  } catch (error) {
    const e = error as Error;
    if (e.message === "SNAPSHOT_NOT_FOUND") {
      notFound();
      return null;
    }
    throw error;
  }

  if (detail.status === "VOID") {
    return (
      <div className="space-y-6">
        <div>
          <Link
            href={`/tracking/pixel/snapshots/${snapshotId}`}
            className="text-sm text-blue-600 hover:underline inline-flex items-center gap-1"
          >
            &larr; Kembali ke Detail Snapshot
          </Link>
        </div>
        <div className="p-4 bg-amber-50 text-amber-800 rounded-md border border-amber-200">
          <h2 className="font-semibold mb-2">Tidak dapat mengganti snapshot</h2>
          <p>Snapshot ini sudah VOID dan tidak dapat diganti.</p>
        </div>
      </div>
    );
  }

  const preview = await getPixelSnapshotPreview({
    landingPageId: detail.landingPageId,
    businessDate: detail.businessDate,
  });

  return (
    <div className="space-y-6">
      <div>
        <Link
          href={`/tracking/pixel/snapshots/${snapshotId}`}
          className="text-sm text-blue-600 hover:underline inline-flex items-center gap-1"
        >
          &larr; Batal dan kembali ke Detail
        </Link>
      </div>
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Replace Snapshot</h1>
        <p className="text-sm text-muted-foreground font-mono">
          Target: {snapshotId}
        </p>
      </div>

      <ReplacePixelClient targetDetail={detail} initialPreview={preview} />
    </div>
  );
}
