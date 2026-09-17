import { describe, expect, it } from "vitest";
import { StagedDataSchema } from "./staging-schema";

describe("Staging Schema Validation", () => {
  it("serializes and deserializes bigint exact precision", () => {
    // 9007199254740993n is larger than Number.MAX_SAFE_INTEGER
    const hugeRevenueStr = "9007199254740993";
    const hugeRevenueBigInt = 9007199254740993n;

    const validData = {
      v: 1,
      rows: [
        {
          sourceRowNumber: 1,
          invoiceId: "INV-1",
          transactionDate: "2026-09-17T06:31:00.000Z",
          canonicalStatus: "SUCCESS",
          rawPaymentStatus: "SUCCESS",
          canonicalRevenue: hugeRevenueStr,
          rawUtmSource: null,
          rawUtmMedium: null,
          rawUtmCampaign: null,
          rawUtmTerm: null,
          rawUtmContent: null,
          rawUtmId: null,
          sourceProgram: "Test Program",
          isValid: true,
          reasons: [],
        },
      ],
    };

    const parsed = StagedDataSchema.parse(validData);
    expect(parsed.rows[0].canonicalRevenue).toBe(hugeRevenueBigInt);
    expect(typeof parsed.rows[0].canonicalRevenue).toBe("bigint");
  });

  it("ensures staged datetime round-trip is deterministic", () => {
    const dateStr = "2026-09-17T06:31:00.000Z";

    const validData = {
      v: 1,
      rows: [
        {
          sourceRowNumber: 1,
          invoiceId: "INV-1",
          transactionDate: dateStr,
          canonicalStatus: "WAITING",
          rawPaymentStatus: "WAITING",
          canonicalRevenue: "1000",
          rawUtmSource: null,
          rawUtmMedium: null,
          rawUtmCampaign: null,
          rawUtmTerm: null,
          rawUtmContent: null,
          rawUtmId: null,
          sourceProgram: null,
          isValid: true,
          reasons: [],
        },
      ],
    };

    const parsed = StagedDataSchema.parse(validData);
    expect(parsed.rows[0].transactionDate).toBe(dateStr);
    expect(new Date(parsed.rows[0].transactionDate!).toISOString()).toBe(
      dateStr,
    );
  });

  it("strips and ignores unlisted fields (no donor PII leaks)", () => {
    const inputWithPII = {
      v: 1,
      rows: [
        {
          sourceRowNumber: 1,
          invoiceId: "INV-1",
          transactionDate: null,
          canonicalStatus: null,
          rawPaymentStatus: "FAILED",
          canonicalRevenue: null,
          rawUtmSource: null,
          rawUtmMedium: null,
          rawUtmCampaign: null,
          rawUtmTerm: null,
          rawUtmContent: null,
          rawUtmId: null,
          sourceProgram: null,
          isValid: false,
          reasons: ["Missing data"],
          // PII fields that should be stripped out!
          donorName: "John Doe",
          donorPhone: "08123456789",
          donorEmail: "john@example.com",
          comments: "Donasi hamba Allah",
        },
      ],
    };

    const parsed = StagedDataSchema.parse(inputWithPII);

    // Zod strips unrecognized keys by default when parsing objects
    expect(parsed.rows[0]).not.toHaveProperty("donorName");
    expect(parsed.rows[0]).not.toHaveProperty("donorPhone");
    expect(parsed.rows[0]).not.toHaveProperty("donorEmail");
    expect(parsed.rows[0]).not.toHaveProperty("comments");
  });

  it("rejects malformed staged JSON (server-side decoding safety)", () => {
    const malformed = {
      v: 2, // incorrect version
      rows: [],
    };

    expect(() => StagedDataSchema.parse(malformed)).toThrow();

    const malformedRows = {
      v: 1,
      rows: [
        {
          sourceRowNumber: "one", // should be number
          invoiceId: 123, // should be string | null
          rawPaymentStatus: null, // should be string
        },
      ],
    };

    expect(() => StagedDataSchema.parse(malformedRows)).toThrow();
  });
});
