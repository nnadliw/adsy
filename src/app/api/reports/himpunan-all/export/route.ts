import { NextRequest } from "next/server";
import { requirePermission } from "@/modules/auth/session";
import { HimpunanExportService } from "@/modules/reports/application/himpunan-export-service";
import { DailyReportQueriesService } from "@/modules/reports/application/daily-report-queries";
import { resolveBusinessDateBounds } from "@/modules/snapshots/application/preview-service";

const UUID_REGEX =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

export async function GET(request: NextRequest) {
  try {
    // Enforce permission boundary
    await requirePermission("operate:snapshots");

    const searchParams = new URL(request.url).searchParams;
    const rawDateFrom = searchParams.get("dateFrom")?.trim() || undefined;
    const rawDateTo = searchParams.get("dateTo")?.trim() || undefined;
    const rawLp = searchParams.get("lp")?.trim() || undefined;

    // Validate LP UUID if provided
    if (rawLp && !UUID_REGEX.test(rawLp)) {
      return new Response("Invalid landing page ID", { status: 400 });
    }

    // Validate dateFrom if provided
    if (rawDateFrom) {
      try {
        resolveBusinessDateBounds(rawDateFrom);
      } catch {
        return new Response("Invalid dateFrom", { status: 400 });
      }
    }

    // Validate dateTo if provided
    if (rawDateTo) {
      try {
        resolveBusinessDateBounds(rawDateTo);
      } catch {
        return new Response("Invalid dateTo", { status: 400 });
      }
    }

    // Reject reversed date range
    if (rawDateFrom && rawDateTo && rawDateFrom > rawDateTo) {
      return new Response("Invalid date range", { status: 400 });
    }

    const queriesService = new DailyReportQueriesService();
    const exportService = new HimpunanExportService(queriesService);

    const buffer = await exportService.generateExport({
      dateFrom: rawDateFrom,
      dateTo: rawDateTo,
      landingPageId: rawLp,
    });

    let filename = "himpunan-all";
    if (rawDateFrom && rawDateTo) {
      if (rawDateFrom === rawDateTo) {
        filename += `_${rawDateFrom}`;
      } else {
        filename += `_${rawDateFrom}_${rawDateTo}`;
      }
    } else if (rawDateFrom) {
      filename += `_${rawDateFrom}`;
    } else if (rawDateTo) {
      filename += `_${rawDateTo}`;
    }
    filename += ".xlsx";

    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (error: unknown) {
    if (error instanceof Error) {
      if (error.message === "Unauthorized") {
        return new Response("Unauthorized", { status: 401 });
      }
      if (error.message === "Forbidden") {
        return new Response("Forbidden", { status: 403 });
      }
      if (error.message?.includes("Export limit exceeded")) {
        return new Response(error.message, { status: 400 });
      }
    }
    console.error("Export Error:", error);
    return new Response("Internal Server Error", { status: 500 });
  }
}
