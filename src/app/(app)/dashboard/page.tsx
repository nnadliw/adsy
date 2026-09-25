import { requirePermission } from "@/modules/auth/session";
import { DashboardQueriesService } from "@/modules/reports/application/dashboard-queries";
import { toBusinessDate } from "@/lib/datetime";
import { resolveBusinessDateBounds } from "@/modules/snapshots/application/preview-service";
import { DashboardClient } from "./client";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  await requirePermission("operate:snapshots");

  const params = await searchParams;
  let selectedDate = params.date;

  if (!selectedDate) {
    selectedDate = toBusinessDate(new Date());
  }

  // Validate format and real Gregorian calendar date
  let isDateValid = true;
  try {
    resolveBusinessDateBounds(selectedDate);
  } catch {
    isDateValid = false;
  }

  if (!isDateValid) {
    return (
      <div className="space-y-6 p-4 sm:p-6 max-w-7xl mx-auto">
        <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          Format tanggal tidak valid. Harap gunakan format YYYY-MM-DD.
        </div>
      </div>
    );
  }

  let report = null;
  try {
    const service = new DashboardQueriesService();
    report = await service.getDashboardReport(selectedDate);
  } catch {
    report = null;
  }

  if (!report) {
    return (
      <div className="space-y-6 p-4 sm:p-6 max-w-7xl mx-auto">
        <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          Gagal memuat Dashboard. Silakan coba beberapa saat lagi.
        </div>
      </div>
    );
  }

  return <DashboardClient report={report} />;
}
