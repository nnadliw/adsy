import { db } from "@/db/client";
import { importBatches } from "@/db/schema/website";
import { users } from "@/db/schema/auth";
import { landingPages } from "@/db/schema/master-data";
import { desc, eq, count } from "drizzle-orm";
import { getCurrentSession } from "@/modules/auth/session";
export interface GetImportHistoryOptions {
  page: number;
  pageSize: number;
}

export interface ImportHistoryRow {
  id: string;
  fileName: string;
  landingPageName: string | null;
  uploadedByEmail: string;
  fileTimestamp: Date | null;
  coverageBusinessDate: string | null;
  createdAt: Date;
  status: "PENDING_REVIEW" | "CONFIRMED" | "ABORTED";
  validCount: number;
  rejectedCount: number;
  insertedCount: number;
  updatedCount: number;
  unchangedCount: number;
  staleCount: number;
  conflictCount: number;
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export class ImportQueriesService {
  async getImportHistory(
    userId: string,
    options: GetImportHistoryOptions,
  ): Promise<PaginatedResult<ImportHistoryRow>> {
    const session = await getCurrentSession();
    if (
      !session ||
      (session.user.role !== "ADMIN" && session.user.role !== "OPERATOR")
    ) {
      throw new Error("Forbidden: Insufficient role for website imports read");
    }

    let { page, pageSize } = options;

    if (typeof page !== "number" || !Number.isFinite(page) || page < 1) {
      page = 1;
    }
    if (
      typeof pageSize !== "number" ||
      !Number.isFinite(pageSize) ||
      pageSize !== 20
    ) {
      pageSize = 20;
    }

    const offset = Math.max(0, (page - 1) * pageSize);

    const query = db
      .select({
        id: importBatches.id,
        fileName: importBatches.fileName,
        landingPageName: landingPages.name,
        uploadedByEmail: users.email,
        fileTimestamp: importBatches.fileTimestamp,
        coverageBusinessDate: importBatches.coverageBusinessDate,
        createdAt: importBatches.createdAt,
        status: importBatches.status,
        validCount: importBatches.validCount,
        rejectedCount: importBatches.rejectedCount,
        insertedCount: importBatches.insertedCount,
        updatedCount: importBatches.updatedCount,
        unchangedCount: importBatches.unchangedCount,
        staleCount: importBatches.staleCount,
        conflictCount: importBatches.conflictCount,
      })
      .from(importBatches)
      .leftJoin(users, eq(importBatches.uploadedBy, users.id))
      .leftJoin(landingPages, eq(importBatches.landingPageId, landingPages.id))
      .orderBy(desc(importBatches.createdAt), desc(importBatches.id))
      .limit(pageSize)
      .offset(offset);

    const totalCountQuery = await db
      .select({ count: count() })
      .from(importBatches);

    const data = await query;
    const total = totalCountQuery[0].count;

    return {
      data: data as ImportHistoryRow[],
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async getBatchDetail(userId: string, batchId: string) {
    const session = await getCurrentSession();
    if (
      !session ||
      (session.user.role !== "ADMIN" && session.user.role !== "OPERATOR")
    ) {
      throw new Error("Forbidden: Insufficient role for website imports read");
    }

    try {
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(batchId)) {
        return null;
      }

      const batchRes = await db
        .select({
          id: importBatches.id,
          fileName: importBatches.fileName,
          landingPageName: landingPages.name,
          uploadedByEmail: users.email,
          fileTimestamp: importBatches.fileTimestamp,
          coverageBusinessDate: importBatches.coverageBusinessDate,
          createdAt: importBatches.createdAt,
          status: importBatches.status,
          totalRows: importBatches.totalRows,
          validCount: importBatches.validCount,
          rejectedCount: importBatches.rejectedCount,
          insertedCount: importBatches.insertedCount,
          updatedCount: importBatches.updatedCount,
          unchangedCount: importBatches.unchangedCount,
          staleCount: importBatches.staleCount,
          conflictCount: importBatches.conflictCount,
          stagedData: importBatches.stagedData,
          reconciliationOutcomes: importBatches.reconciliationOutcomes,
        })
        .from(importBatches)
        .leftJoin(users, eq(importBatches.uploadedBy, users.id))
        .leftJoin(
          landingPages,
          eq(importBatches.landingPageId, landingPages.id),
        )
        .where(eq(importBatches.id, batchId))
        .limit(1);

      return batchRes[0] || null;
    } catch (err) {
      console.error(err);
      return null;
    }
  }
}
