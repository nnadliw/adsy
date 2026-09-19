import { requirePermission } from "@/modules/auth/session";
import { hasPermission } from "@/modules/auth/permissions";
import { SnapshotQueriesService } from "@/modules/snapshots/application/queries";
import { notFound } from "next/navigation";
import { SnapshotDetailView } from "./snapshot-detail";

export default async function SnapshotDetailPage({
  params,
}: {
  params: Promise<{ snapshotId: string }> | { snapshotId: string };
}) {
  const session = await requirePermission("operate:snapshots");
  const canManageSnapshots = hasPermission(
    session.user.role,
    "manage:snapshots",
  );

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

  return (
    <SnapshotDetailView
      detail={detail}
      canManageSnapshots={canManageSnapshots}
    />
  );
}
