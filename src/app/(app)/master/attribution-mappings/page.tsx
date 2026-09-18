import { isUserRole } from "@/modules/auth/permissions";
import { requireSession } from "@/modules/auth/session";
import {
  ATTRIBUTION_MAPPING_PAGE_SIZE,
  AttributionMappingQueries,
  type AttributionMappingStatusFilter,
} from "@/modules/master-data/attribution-mapping-queries";
import { DrizzleMasterDataRepository } from "@/modules/master-data/repository";
import { AttributionMappingsClient } from "./client";

function single(value: string | string[] | undefined): string | undefined {
  return typeof value === "string" ? value : undefined;
}

export default async function AttributionMappingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireSession();
  if (!isUserRole(session.user.role)) {
    throw new Error("Authenticated user has an unsupported role.");
  }

  const params = await searchParams;
  const requestedPage = Number(single(params.page) ?? "1");
  const statusParam = single(params.status);
  const status: AttributionMappingStatusFilter =
    statusParam === "ACTIVE" || statusParam === "INACTIVE"
      ? statusParam
      : "ALL";
  const landingPageId = single(params.lp);
  const search = single(params.search)?.trim() ?? "";

  const queries = new AttributionMappingQueries();
  const repository = new DrizzleMasterDataRepository();
  const [result, landingPages] = await Promise.all([
    queries.getPage({
      page: Number.isFinite(requestedPage) ? requestedPage : 1,
      pageSize: ATTRIBUTION_MAPPING_PAGE_SIZE,
      landingPageId,
      status,
      search,
    }),
    repository.listLandingPages(),
  ]);

  return (
    <AttributionMappingsClient
      data={result.data}
      landingPages={landingPages}
      page={result.page}
      total={result.total}
      totalPages={result.totalPages}
      userRole={session.user.role}
    />
  );
}
