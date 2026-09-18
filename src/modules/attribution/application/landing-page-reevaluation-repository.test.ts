import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";

import { db } from "@/db/client";
import { importBatches, websiteTransactions } from "@/db/schema/website";
import {
  DrizzleLandingPageReevaluationRepository,
  MAX_LANDING_PAGE_REEVALUATION_PAGE_SIZE,
} from "./landing-page-reevaluation-repository";

vi.mock("@/db/client", () => ({
  db: {
    select: vi.fn(),
    insert: vi.fn(),
  },
}));

type QueryBuilderMock = {
  from: Mock;
  innerJoin: Mock;
  where: Mock;
  orderBy: Mock;
  limit: Mock;
  then: (
    resolve: (value: unknown[]) => unknown,
    reject?: (reason: unknown) => unknown,
  ) => Promise<unknown>;
};

function makeBuilder(result: unknown[]): QueryBuilderMock {
  const builder = {} as QueryBuilderMock;
  builder.from = vi.fn(() => builder);
  builder.innerJoin = vi.fn(() => builder);
  builder.where = vi.fn(() => builder);
  builder.orderBy = vi.fn(() => builder);
  builder.limit = vi.fn(() => builder);
  builder.then = (resolve, reject) =>
    Promise.resolve(result).then(resolve, reject);
  return builder;
}

function compiledSql(value: unknown): { sql: string; params: unknown[] } {
  return new PgDialect().sqlToQuery(value as SQL);
}

describe("DrizzleLandingPageReevaluationRepository", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("enumerates attributed and unattributed current transactions through their current import batch", async () => {
    const rows = [
      { websiteTransactionId: "tx-attributed", importBatchId: "batch-1" },
      { websiteTransactionId: "tx-unattributed", importBatchId: "batch-2" },
    ];
    const builder = makeBuilder(rows);
    vi.mocked(db.select).mockReturnValue(builder as never);

    const repository = new DrizzleLandingPageReevaluationRepository();
    const result = await repository.listTransactionPage({
      landingPageId: "lp-1",
      cursor: null,
      limit: 100,
    });

    expect(result).toEqual(rows);
    expect(builder.from).toHaveBeenCalledWith(websiteTransactions);
    expect(builder.innerJoin).toHaveBeenCalledWith(
      importBatches,
      expect.anything(),
    );

    const selection = vi.mocked(db.select).mock.calls[0][0] as Record<
      string,
      unknown
    >;
    expect(Object.keys(selection)).toEqual([
      "websiteTransactionId",
      "importBatchId",
    ]);

    const where = compiledSql(builder.where.mock.calls[0][0]);
    expect(where.sql).toContain('"import_batches"."landing_page_id" = $1');
    expect(where.params).toEqual(["lp-1"]);
    expect(where.sql).not.toContain("meta_campaign_id");
    expect(where.sql).not.toContain("attribution_mapping_id");
  });

  it("uses deterministic transaction-id keyset pagination for the next page", async () => {
    const builder = makeBuilder([]);
    vi.mocked(db.select).mockReturnValue(builder as never);

    const repository = new DrizzleLandingPageReevaluationRepository();
    await repository.listTransactionPage({
      landingPageId: "lp-1",
      cursor: "tx-100",
      limit: 25,
    });

    const where = compiledSql(builder.where.mock.calls[0][0]);
    expect(where.sql).toContain('"website_transactions"."id" > $2');
    expect(where.params).toEqual(["lp-1", "tx-100"]);

    const order = compiledSql(builder.orderBy.mock.calls[0][0]);
    expect(order.sql).toBe('"website_transactions"."id" asc');
    expect(builder.limit).toHaveBeenCalledWith(25);
    expect(builder).not.toHaveProperty("offset");
  });

  it("keeps the first page cursor-free and caps the requested page size", async () => {
    const builder = makeBuilder([]);
    vi.mocked(db.select).mockReturnValue(builder as never);

    const repository = new DrizzleLandingPageReevaluationRepository();
    await repository.listTransactionPage({
      landingPageId: "lp-other",
      cursor: null,
      limit: 10_000,
    });

    const where = compiledSql(builder.where.mock.calls[0][0]);
    expect(where.sql).not.toContain('"website_transactions"."id" >');
    expect(where.params).toEqual(["lp-other"]);
    expect(builder.limit).toHaveBeenCalledWith(
      MAX_LANDING_PAGE_REEVALUATION_PAGE_SIZE,
    );
  });
});
