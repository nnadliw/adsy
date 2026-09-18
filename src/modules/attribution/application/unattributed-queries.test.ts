import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";

import { db } from "@/db/client";
import { landingPages } from "@/db/schema/master-data";
import {
  importBatches,
  websiteTransactions,
  websiteTransactionVersions,
} from "@/db/schema/website";
import { ApplicationError } from "@/lib/errors";
import { buildExactSignature } from "../domain/signature";
import { UnattributedQueriesService } from "./unattributed-queries";

vi.mock("@/db/client", () => ({
  db: {
    select: vi.fn(),
    query: {
      attributionMappings: {
        findMany: vi.fn(),
      },
    },
  },
}));

type QueryBuilderMock = {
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

const transactionDate = new Date("2026-01-02T03:04:05.000Z");

const pageRow = {
  id: "tx-1",
  invoiceId: "INV-1",
  importBatchId: "batch-1",
  landingPageId: "lp-1",
  landingPageName: "Landing One",
};

const exactVersion = {
  websiteTransactionId: "tx-1",
  importBatchId: "batch-1",
  transactionDate,
  revenue: 125_000n,
  rawPaymentStatus: "paid",
  rawUtmSource: null,
  rawUtmMedium: null,
  rawUtmCampaign: null,
  rawUtmTerm: null,
  rawUtmContent: null,
  rawUtmId: null,
};

function makeBuilder(result: unknown[]): QueryBuilderMock {
  const builder = {} as QueryBuilderMock;
  builder.from = vi.fn(() => builder);
  builder.innerJoin = vi.fn(() => builder);
  builder.where = vi.fn(() => builder);
  builder.orderBy = vi.fn(() => builder);
  builder.limit = vi.fn(() => builder);
  builder.offset = vi.fn(() => builder);
  builder.then = (resolve, reject) =>
    Promise.resolve(result).then(resolve, reject);
  return builder;
}

function queueQueryResults(...results: unknown[][]): QueryBuilderMock[] {
  const builders: QueryBuilderMock[] = [];
  vi.mocked(db.select).mockImplementation(() => {
    const result = results.shift();
    if (!result) throw new Error("Unexpected select query");
    const builder = makeBuilder(result);
    builders.push(builder);
    return builder as never;
  });
  return builders;
}

function compiledSql(value: unknown): { sql: string; params: unknown[] } {
  return new PgDialect().sqlToQuery(value as SQL);
}

function mappingRow(id: string, landingPageId: string, utmSource: string) {
  const signature = buildExactSignature({
    fields: ["utm_source"],
    values: { utm_source: utmSource },
    utmCampaignCaseInsensitive: false,
  });

  return {
    id,
    metaCampaignId: `campaign-${id}`,
    landingPageId,
    signatureFields: signature.fields,
    rawSignature: signature.raw,
    normalizedSignature: signature.normalized,
    signatureHash: signature.hash,
    normalizationVersion: signature.normalizationVersion,
    utmCampaignCaseInsensitive: signature.utmCampaignCaseInsensitive,
    status: "ACTIVE" as const,
  };
}

describe("UnattributedQueriesService", () => {
  let service: UnattributedQueriesService;

  beforeEach(() => {
    service = new UnattributedQueriesService();
    vi.clearAllMocks();
    vi.mocked(db.query.attributionMappings.findMany).mockResolvedValue([]);
  });

  it("returns the empty result without running page or version queries", async () => {
    const builders = queueQueryResults([{ count: 0 }]);

    await expect(
      service.getUnattributedTransactions({ page: 1, pageSize: 20 }),
    ).resolves.toEqual({ data: [], total: 0, totalPages: 1 });

    expect(builders).toHaveLength(1);
    expect(db.query.attributionMappings.findMany).not.toHaveBeenCalled();
  });

  it("uses the current null/null attribution predicate", async () => {
    const builders = queueQueryResults([{ count: 0 }]);

    await service.getUnattributedTransactions({ page: 1, pageSize: 20 });

    const where = compiledSql(builders[0].where.mock.calls[0][0]).sql;
    expect(where).toContain(
      '"website_transactions"."meta_campaign_id" is null',
    );
    expect(where).toContain(
      '"website_transactions"."attribution_mapping_id" is null',
    );
    expect(where).toContain(" and ");
  });

  it("paginates transaction rows, orders by transaction fields, and resolves the exact current version in bulk", async () => {
    const currentVersion = {
      ...exactVersion,
      transactionDate,
      revenue: 777n,
      rawPaymentStatus: "settled",
      rawUtmSource: "version-source",
    };
    const builders = queueQueryResults(
      [{ count: 1 }],
      [pageRow],
      [currentVersion],
    );

    const result = await service.getUnattributedTransactions({
      page: 1,
      pageSize: 20,
    });

    expect(builders[0].from).toHaveBeenCalledWith(websiteTransactions);
    expect(builders[0].innerJoin).toHaveBeenCalledTimes(2);
    expect(builders[1].from).toHaveBeenCalledWith(websiteTransactions);
    expect(builders[1].innerJoin).toHaveBeenCalledTimes(2);
    expect(builders[1].innerJoin.mock.calls.map((call) => call[0])).toEqual([
      importBatches,
      landingPages,
    ]);

    const pageSelection = vi.mocked(db.select).mock.calls[1][0] as Record<
      string,
      unknown
    >;
    expect(Object.keys(pageSelection)).toEqual([
      "id",
      "invoiceId",
      "importBatchId",
      "landingPageId",
      "landingPageName",
    ]);

    const order = builders[1].orderBy.mock.calls[0].map(
      (clause: unknown) => compiledSql(clause).sql,
    );
    expect(order).toEqual([
      '"website_transactions"."transaction_date" desc',
      '"website_transactions"."id" desc',
    ]);

    expect(builders[2].from).toHaveBeenCalledWith(websiteTransactionVersions);
    const versionWhere = compiledSql(builders[2].where.mock.calls[0][0]);
    expect(versionWhere.sql).toContain(
      '"website_transaction_versions"."website_transaction_id" = $1',
    );
    expect(versionWhere.sql).toContain(
      '"website_transaction_versions"."import_batch_id" = $2',
    );
    expect(versionWhere.params).toEqual(["tx-1", "batch-1"]);

    expect(result.data[0]).toMatchObject({
      id: "tx-1",
      transactionDate,
      revenue: 777n,
      rawPaymentStatus: "settled",
      rawUtmSource: "version-source",
      reason: "NO_ACTIVE_MAPPING_MATCH",
    });
    expect(Object.keys(result.data[0]).sort()).toEqual(
      [
        "id",
        "invoiceId",
        "transactionDate",
        "revenue",
        "rawPaymentStatus",
        "landingPageId",
        "landingPageName",
        "rawUtmSource",
        "rawUtmMedium",
        "rawUtmCampaign",
        "rawUtmTerm",
        "rawUtmContent",
        "rawUtmId",
        "reason",
      ].sort(),
    );
  });

  it("fails closed when the selected transaction has no exact current version", async () => {
    queueQueryResults([{ count: 1 }], [pageRow], []);

    const promise = service.getUnattributedTransactions({
      page: 1,
      pageSize: 20,
    });

    await expect(promise).rejects.toMatchObject({
      code: "ATTRIBUTION_VERSION_PROVENANCE_INVALID",
      status: 409,
    } satisfies Partial<ApplicationError>);
  });

  it("counts transaction rows once and fails closed on duplicate exact versions", async () => {
    const builders = queueQueryResults(
      [{ count: 1 }],
      [pageRow],
      [exactVersion, { ...exactVersion }],
    );

    const promise = service.getUnattributedTransactions({
      page: 1,
      pageSize: 20,
    });

    await expect(promise).rejects.toMatchObject({
      code: "ATTRIBUTION_VERSION_PROVENANCE_INVALID",
      status: 409,
    } satisfies Partial<ApplicationError>);
    expect(builders[0].from).toHaveBeenCalledWith(websiteTransactions);
    expect(builders[0].innerJoin).toHaveBeenCalledTimes(2);
    expect(builders[2].from).toHaveBeenCalledWith(websiteTransactionVersions);
  });

  it.each([
    ["all-null", {}],
    [
      "empty",
      {
        rawUtmSource: "",
        rawUtmMedium: "",
        rawUtmCampaign: "",
        rawUtmTerm: "",
        rawUtmContent: "",
        rawUtmId: "",
      },
    ],
    [
      "whitespace-only",
      {
        rawUtmSource: " ",
        rawUtmMedium: "\t",
        rawUtmCampaign: "\n",
        rawUtmTerm: "  ",
        rawUtmContent: "\r\n",
        rawUtmId: "   ",
      },
    ],
  ])("classifies %s UTM as NO_USABLE_UTM", async (_label, utm) => {
    queueQueryResults([{ count: 1 }], [pageRow], [{ ...exactVersion, ...utm }]);

    const result = await service.getUnattributedTransactions({
      page: 1,
      pageSize: 20,
    });

    expect(result.data[0].reason).toBe("NO_USABLE_UTM");
  });

  it("classifies usable UTM without a mapping as NO_ACTIVE_MAPPING_MATCH", async () => {
    queueQueryResults(
      [{ count: 1 }],
      [pageRow],
      [{ ...exactVersion, rawUtmSource: "facebook" }],
    );

    const result = await service.getUnattributedTransactions({
      page: 1,
      pageSize: 20,
    });

    expect(result.data[0].reason).toBe("NO_ACTIVE_MAPPING_MATCH");
  });

  it("uses the existing exact-match evaluator for MATCH_AVAILABLE", async () => {
    queueQueryResults(
      [{ count: 1 }],
      [pageRow],
      [{ ...exactVersion, rawUtmSource: " facebook " }],
    );
    vi.mocked(db.query.attributionMappings.findMany).mockResolvedValue([
      mappingRow("map-1", "lp-1", "facebook"),
    ] as never[]);

    const result = await service.getUnattributedTransactions({
      page: 1,
      pageSize: 20,
    });

    expect(result.data[0].reason).toBe("MATCH_AVAILABLE");
  });

  it("isolates ambiguous mapping diagnosis to its row and performs one bulk mapping query", async () => {
    const secondPageRow = {
      ...pageRow,
      id: "tx-2",
      invoiceId: "INV-2",
      importBatchId: "batch-2",
      landingPageId: "lp-2",
      landingPageName: "Landing Two",
    };
    queueQueryResults(
      [{ count: 2 }],
      [pageRow, secondPageRow],
      [
        { ...exactVersion, rawUtmSource: "facebook" },
        {
          ...exactVersion,
          websiteTransactionId: "tx-2",
          importBatchId: "batch-2",
          rawUtmSource: "google",
        },
      ],
    );
    vi.mocked(db.query.attributionMappings.findMany).mockResolvedValue([
      mappingRow("map-1", "lp-1", "facebook"),
      mappingRow("map-2", "lp-1", "facebook"),
      mappingRow("map-3", "lp-2", "google"),
    ] as never[]);

    const result = await service.getUnattributedTransactions({
      page: 1,
      pageSize: 20,
    });

    expect(result.data.map((row) => row.reason)).toEqual([
      "ATTRIBUTION_CONFIGURATION_ERROR",
      "MATCH_AVAILABLE",
    ]);
    expect(db.query.attributionMappings.findMany).toHaveBeenCalledTimes(1);
  });

  it("filters by authoritative Landing Page without excluding inactive records", async () => {
    const builders = queueQueryResults([{ count: 0 }]);

    await service.getUnattributedTransactions({
      page: 1,
      pageSize: 20,
      landingPageId: "inactive-lp",
    });

    const where = compiledSql(builders[0].where.mock.calls[0][0]);
    expect(where.sql).toContain('"import_batches"."landing_page_id" = $1');
    expect(where.params).toEqual(["inactive-lp"]);
    expect(where.sql).not.toContain('"landing_pages"."status"');
  });

  it("applies Memiliki UTM as a pre-pagination exact-version EXISTS predicate", async () => {
    const builders = queueQueryResults([{ count: 1 }], []);

    await service.getUnattributedTransactions({
      page: 1,
      pageSize: 20,
      utmStatus: "HAS_UTM",
    });

    const countWhere = compiledSql(
      builders[0].where.mock.calls[0][0],
    ).sql.toLowerCase();
    const pageWhere = compiledSql(
      builders[1].where.mock.calls[0][0],
    ).sql.toLowerCase();
    expect(countWhere).toMatch(
      /exists\s*\(\s*select\s+1\s+from\s+"website_transaction_versions"/,
    );
    expect(countWhere).toContain(
      '"website_transaction_versions"."website_transaction_id" = "website_transactions"."id"',
    );
    expect(countWhere).toContain(
      '"website_transaction_versions"."import_batch_id" = "website_transactions"."import_batch_id"',
    );
    expect(pageWhere).toBe(countWhere);
    expect(builders[1].where.mock.invocationCallOrder[0]).toBeLessThan(
      builders[1].limit.mock.invocationCallOrder[0],
    );
  });

  it("applies Tanpa UTM before pagination with null, empty, and whitespace normalization semantics", async () => {
    const builders = queueQueryResults([{ count: 1 }], []);

    await service.getUnattributedTransactions({
      page: 1,
      pageSize: 20,
      utmStatus: "NO_UTM",
    });

    const countWhere = compiledSql(
      builders[0].where.mock.calls[0][0],
    ).sql.toLowerCase();
    const pageWhere = compiledSql(
      builders[1].where.mock.calls[0][0],
    ).sql.toLowerCase();
    expect(countWhere).toMatch(/not\s+exists\s*\(\s*select\s+1/);
    for (const column of [
      "raw_utm_source",
      "raw_utm_medium",
      "raw_utm_campaign",
      "raw_utm_content",
      "raw_utm_term",
      "raw_utm_id",
    ]) {
      expect(countWhere).toContain(
        `"website_transaction_versions"."${column}" is not null`,
      );
      expect(countWhere).toContain(
        `trim("website_transaction_versions"."${column}") <>`,
      );
    }
    expect(pageWhere).toBe(countWhere);
    expect(builders[1].where.mock.invocationCallOrder[0]).toBeLessThan(
      builders[1].limit.mock.invocationCallOrder[0],
    );
  });

  it("searches Invoice ID only", async () => {
    const builders = queueQueryResults([{ count: 0 }]);

    await service.getUnattributedTransactions({
      page: 1,
      pageSize: 20,
      invoiceIdSearch: "INV-42",
    });

    const where = compiledSql(builders[0].where.mock.calls[0][0]);
    expect(where.sql.toLowerCase()).toContain(
      '"website_transactions"."invoice_id" ilike $1',
    );
    expect(where.params).toEqual(["%INV-42%"]);
    expect(where.sql).not.toContain("raw_payment_status");
  });

  it("returns transaction-based pagination metadata and the requested offset", async () => {
    const builders = queueQueryResults([{ count: 25 }], []);

    const result = await service.getUnattributedTransactions({
      page: 2,
      pageSize: 10,
    });

    expect(result).toEqual({ data: [], total: 25, totalPages: 3 });
    expect(builders[1].limit).toHaveBeenCalledWith(10);
    expect(builders[1].offset).toHaveBeenCalledWith(10);
  });
});
