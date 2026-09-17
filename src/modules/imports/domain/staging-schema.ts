import { z } from "zod";

export const StagedWebsiteRowSchema = z.object({
  sourceRowNumber: z.number(),
  invoiceId: z.string().nullable(),
  transactionDate: z.string().nullable(), // ISO-8601 string
  canonicalStatus: z.enum(["SUCCESS", "WAITING"]).nullable(),
  rawPaymentStatus: z.string(),
  canonicalRevenue: z
    .string()
    .regex(/^\d+$/, "Must be a base-10 integer string")
    .transform((val) => BigInt(val))
    .nullable(), // Decode base-10 integer string into exact BigInt
  rawUtmSource: z.string().nullable(),
  rawUtmMedium: z.string().nullable(),
  rawUtmCampaign: z.string().nullable(),
  rawUtmTerm: z.string().nullable(),
  rawUtmContent: z.string().nullable(),
  rawUtmId: z.string().nullable(),
  sourceProgram: z.string().nullable(),

  isValid: z.boolean(),
  reasons: z.array(z.string()),
});

export type StagedWebsiteRow = z.infer<typeof StagedWebsiteRowSchema>;

export const StagedDataSchema = z.object({
  v: z.literal(1),
  rows: z.array(StagedWebsiteRowSchema),
});

export type StagedData = z.output<typeof StagedDataSchema>;
export type StagedDataInput = z.input<typeof StagedDataSchema>;

export const ReconciliationOutcomeRowSchema = z.object({
  sourceRowNumber: z.number(),
  invoiceId: z.string(),
  outcome: z.enum(["INSERTED", "UPDATED", "UNCHANGED", "STALE", "CONFLICT"]),
  conflictReason: z.literal("EQUAL_TIMESTAMP_DIFFERENT_PAYLOAD").optional(),
});

export const ReconciliationOutcomesSchema = z.object({
  version: z.literal(1),
  rows: z.array(ReconciliationOutcomeRowSchema),
});

export type ReconciliationOutcomes = z.infer<
  typeof ReconciliationOutcomesSchema
>;
