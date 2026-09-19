"use server";

import { redirect } from "next/navigation";

import { db } from "@/db/client";
import { importBatches } from "@/db/schema/website";
import { auditLogs } from "@/db/schema/audit";
import { landingPages } from "@/db/schema/master-data";
import { eq } from "drizzle-orm";

import { getCurrentSession } from "@/modules/auth/session";
import { LocalDiskWorkbookStorage } from "@/modules/imports/infrastructure/local-storage";
import { parseWebsiteWorkbook } from "@/modules/imports/domain/workbook-parser";
import type { StagedDataInput } from "@/modules/imports/domain/staging-schema";

const storage = new LocalDiskWorkbookStorage();
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

export async function uploadWebsiteWorkbookAction(
  prevState: any,
  formData: FormData,
) {
  const session = await getCurrentSession();
  if (
    !session ||
    (session.user.role !== "ADMIN" && session.user.role !== "OPERATOR")
  ) {
    return { error: "Unauthorized access" };
  }

  const landingPageId = formData.get("landingPageId") as string;
  if (!landingPageId) {
    return { error: "Landing Page is required" };
  }

  const file = formData.get("file") as File | null;
  if (!file) {
    return { error: "File is required" };
  }

  if (file.size === 0) {
    return { error: "File is empty" };
  }

  if (file.size > MAX_FILE_SIZE) {
    return { error: "File exceeds 5MB limit" };
  }

  if (!file.name.endsWith(".xlsx")) {
    return { error: "Only .xlsx files are allowed" };
  }

  // Validate Landing Page is ACTIVE
  const lp = await db.query.landingPages.findFirst({
    where: eq(landingPages.id, landingPageId),
  });

  if (!lp || lp.status !== "ACTIVE") {
    return { error: "Invalid or inactive Landing Page selected" };
  }

  const coverageBusinessDate = formData.get("coverageBusinessDate") as string;
  if (!coverageBusinessDate) {
    return { error: "Tanggal Data (Business Date) is required" };
  }

  // Validate date (YYYY-MM-DD) strict Gregorian
  const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
  if (!dateRegex.test(coverageBusinessDate)) {
    return { error: "Tanggal Data format harus YYYY-MM-DD" };
  }
  const parsedCoverageDate = new Date(coverageBusinessDate);
  if (
    isNaN(parsedCoverageDate.getTime()) ||
    parsedCoverageDate.toISOString().slice(0, 10) !== coverageBusinessDate
  ) {
    return { error: "Tanggal kalender tidak valid" };
  }

  // Read file into Uint8Array
  const arrayBuffer = await file.arrayBuffer();
  const buffer = new Uint8Array(arrayBuffer);

  // Parse workbook
  const parseResult = parseWebsiteWorkbook(buffer);

  if (parseResult.workbookLevelError) {
    return { error: parseResult.workbookLevelError };
  }

  // Map parsed results into strictly allow-listed StagedWebsiteRow DTOs
  const stagedRows: StagedDataInput["rows"] = [];

  // Valid rows
  for (const r of parseResult.validRows) {
    stagedRows.push({
      sourceRowNumber: r.sourceRowNumber,
      invoiceId: r.invoiceId,
      transactionDate: r.transactionDate.toISOString(),
      canonicalStatus: r.status,
      rawPaymentStatus: r.rawPaymentStatus,
      canonicalRevenue: r.revenue.toString(),
      rawUtmSource: r.utm.source,
      rawUtmMedium: r.utm.medium,
      rawUtmCampaign: r.utm.campaign,
      rawUtmTerm: r.utm.term,
      rawUtmContent: r.utm.content,
      rawUtmId: r.utm.id,
      sourceProgram: r.sourceProgram,
      isValid: true,
      reasons: [],
    });
  }

  // Rejected rows
  for (const r of parseResult.rejectedRows) {
    stagedRows.push({
      sourceRowNumber: r.sourceRowNumber,
      invoiceId: r.rawValues["Invoice ID"] || null,
      transactionDate: null,
      canonicalStatus: null,
      rawPaymentStatus: r.rawValues["Payment Status"] || "",
      canonicalRevenue: null,
      rawUtmSource: r.rawValues["UTM Source"] || null,
      rawUtmMedium: r.rawValues["UTM Medium"] || null,
      rawUtmCampaign: r.rawValues["UTM Campaign"] || null,
      rawUtmTerm: r.rawValues["UTM Term"] || null,
      rawUtmContent: r.rawValues["UTM Content"] || null,
      rawUtmId: r.rawValues["UTM ID"] || null,
      sourceProgram: r.rawValues["Program"] || null,
      isValid: false,
      reasons: r.reasons,
    });
  }

  // Construct StagedData wrapping
  const stagedData = {
    v: 1 as const,
    rows: stagedRows,
  };

  // Store file safely
  let storedFile;
  try {
    storedFile = await storage.store({
      metadata: {
        fileName: file.name,
        contentType:
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        byteSize: file.size,
        sha256: "", // Hash not required yet but can be calculated if needed
      },
      content: buffer,
    });
  } catch (err) {
    console.error("Storage error:", err);
    return { error: "Failed to store the uploaded file securely" };
  }

  let batchId: string;

  try {
    batchId = await db.transaction(async (tx) => {
      const inserted = await tx
        .insert(importBatches)
        .values({
          landingPageId: lp.id,
          fileName: storedFile.fileName,
          storageKey: storedFile.storageKey,
          fileTimestamp: parseResult.sourceExportTimestamp || null,
          coverageBusinessDate,
          uploadedBy: session.user.id,
          status: "PENDING_REVIEW",
          totalRows: parseResult.totalTransactionRows,
          validCount: parseResult.counters.validCount,
          rejectedCount: parseResult.counters.rejectedCount,
          stagedData: stagedData,
        })
        .returning({ id: importBatches.id });

      const newBatchId = inserted[0].id;

      await tx.insert(auditLogs).values({
        id: crypto.randomUUID(),
        actorUserId: session.user.id,
        action: "IMPORT_BATCH_UPLOADED",
        entityType: "importBatches",
        entityId: newBatchId,
        metadata: {
          fileName: storedFile.fileName,
          totalRows: parseResult.totalTransactionRows,
        },
      });

      return newBatchId;
    });
  } catch (err) {
    console.error("Database insert error:", err);
    // Cleanup best-effort
    await storage.remove(storedFile.storageKey);
    return { error: "Failed to create import batch record" };
  }

  redirect(`/imports/${batchId}`);
}
