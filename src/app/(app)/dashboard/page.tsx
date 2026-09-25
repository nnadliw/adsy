import { requirePermission } from "@/modules/auth/session";
import { DashboardQueriesService } from "@/modules/reports/application/dashboard-queries";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  await requirePermission("operate:snapshots");

  const params = await searchParams;
  const date = params.date ?? new Date().toISOString().split("T")[0];

  const service = new DashboardQueriesService();
  const report = await service.getDashboardReport(date);

  return <pre className="p-4">{JSON.stringify(report, null, 2)}</pre>;
}
