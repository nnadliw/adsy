import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";

import { db } from "@/db/client";
import {
  adAccounts,
  attributionMappings,
  landingPages,
  metaCampaigns,
} from "@/db/schema/master-data";
import {
  AttributionMappingQueries,
  MAX_ACTIVE_CAMPAIGN_OPTIONS,
  MAX_ATTRIBUTION_MAPPING_PAGE_SIZE,
} from "./attribution-mapping-queries";

vi.mock("@/db/client", () => ({ db: { select: vi.fn() } }));

type Builder = {
  from: Mock;
  innerJoin: Mock;
  where: Mock;
  orderBy: Mock;
  limit: Mock;
  offset: Mock;
  then: (
    resolve: (value: unknown[]) => unknown,
    reject?: (reason: unknown) => unknown,
  ) => Promise<unknown>;
};

function builder(result: unknown[]): Builder {
  const query = {} as Builder;
  query.from = vi.fn(() => query);
  query.innerJoin = vi.fn(() => query);
  query.where = vi.fn(() => query);
  query.orderBy = vi.fn(() => query);
  query.limit = vi.fn(() => query);
  query.offset = vi.fn(() => query);
  query.then = (resolve, reject) =>
    Promise.resolve(result).then(resolve, reject);
  return query;
}

function queue(...results: unknown[][]): Builder[] {
  const builders: Builder[] = [];
  vi.mocked(db.select).mockImplementation(() => {
    const result = results.shift();
    if (!result) throw new Error("Unexpected query");
    const query = builder(result);
    builders.push(query);
    return query as never;
  });
  return builders;
}

function compile(value: unknown) {
  return new PgDialect().sqlToQuery(value as SQL);
}

const record = {
  id: "mapping-1",
  landingPageId: "lp-1",
  landingPageName: "Landing One",
  landingPageStatus: "ACTIVE" as const,
  metaCampaignId: "campaign-1",
  metaCampaignName: "Campaign One",
  metaCampaignStatus: "INACTIVE" as const,
  adAccountName: "Account One",
  status: "INACTIVE" as const,
  signatureFields: ["utm_source"] as const,
  rawSignature: { utm_source: "facebook" },
  utmCampaignCaseInsensitive: false,
  updatedAt: new Date("2026-09-18T00:00:00.000Z"),
};

describe("AttributionMappingQueries", () => {
  beforeEach(() => vi.clearAllMocks());

  it("returns a joined view model without exposing signature hash internals", async () => {
    const builders = queue([{ count: 1 }], [record]);
    const result = await new AttributionMappingQueries().getPage({ page: 1 });

    expect(builders[1].from).toHaveBeenCalledWith(attributionMappings);
    expect(builders[1].innerJoin.mock.calls.map((call) => call[0])).toEqual([
      metaCampaigns,
      landingPages,
      adAccounts,
    ]);
    expect(result.data[0]).toEqual({
      id: "mapping-1",
      landingPageId: "lp-1",
      landingPageName: "Landing One",
      landingPageStatus: "ACTIVE",
      metaCampaignId: "campaign-1",
      metaCampaignName: "Campaign One",
      metaCampaignStatus: "INACTIVE",
      adAccountName: "Account One",
      status: "INACTIVE",
      signature: {
        fields: ["utm_source"],
        values: { utm_source: "facebook" },
        utmCampaignCaseInsensitive: false,
      },
      updatedAt: record.updatedAt,
    });
    expect(JSON.stringify(result)).not.toContain("signatureHash");
  });

  it.each(["ACTIVE", "INACTIVE"] as const)(
    "applies the %s mapping-status filter server-side",
    async (status) => {
      const builders = queue([{ count: 0 }]);
      await new AttributionMappingQueries().getPage({ page: 1, status });

      const where = compile(builders[0].where.mock.calls[0][0]);
      expect(where.sql).toContain('"attribution_mappings"."status" = $1');
      expect(where.params).toEqual([status]);
    },
  );

  it("filters by authoritative Landing Page ID", async () => {
    const builders = queue([{ count: 0 }]);
    await new AttributionMappingQueries().getPage({
      page: 1,
      landingPageId: "lp-2",
    });

    const where = compile(builders[0].where.mock.calls[0][0]);
    expect(where.sql).toContain(
      '"attribution_mappings"."landing_page_id" = $1',
    );
    expect(where.params).toEqual(["lp-2"]);
  });

  it("searches Meta Campaign name and configured UTM values server-side", async () => {
    const builders = queue([{ count: 0 }]);
    await new AttributionMappingQueries().getPage({
      page: 1,
      search: "facebook",
    });

    const where = compile(builders[0].where.mock.calls[0][0]);
    expect(where.sql).toContain('"meta_campaigns"."name" ilike $1');
    expect(where.sql).toContain("jsonb_each_text");
    expect(where.sql).toContain("signature_value.value ilike $2");
    expect(where.params).toEqual(["%facebook%", "%facebook%"]);
  });

  it("uses deterministic bounded pagination", async () => {
    const builders = queue([{ count: 101 }], []);
    const result = await new AttributionMappingQueries().getPage({
      page: 3,
      pageSize: 1_000,
    });

    expect(builders[1].limit).toHaveBeenCalledWith(
      MAX_ATTRIBUTION_MAPPING_PAGE_SIZE,
    );
    expect(builders[1].offset).toHaveBeenCalledWith(100);
    const order = builders[1].orderBy.mock.calls[0].map(
      (value: unknown) => compile(value).sql,
    );
    expect(order).toEqual([
      '"landing_pages"."name" asc',
      '"landing_pages"."id" asc',
      '"attribution_mappings"."updated_at" desc',
      '"attribution_mappings"."id" asc',
    ]);
    expect(result.totalPages).toBe(3);
  });

  it("returns only ACTIVE campaigns belonging to the selected Landing Page", async () => {
    const builders = queue([]);
    await new AttributionMappingQueries().listActiveCampaignOptions("lp-1");

    const where = compile(builders[0].where.mock.calls[0][0]);
    expect(where.sql).toContain('"meta_campaigns"."landing_page_id" = $1');
    expect(where.sql).toContain('"meta_campaigns"."status" = $2');
    expect(where.params).toEqual(["lp-1", "ACTIVE"]);
    expect(builders[0].limit).toHaveBeenCalledWith(MAX_ACTIVE_CAMPAIGN_OPTIONS);
  });
});
