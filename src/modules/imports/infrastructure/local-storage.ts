import * as fs from "node:fs/promises";
import * as path from "node:path";
import { randomUUID } from "node:crypto";
import {
  type SourceWorkbookMetadata,
  type SourceWorkbookStorage,
  type StoredSourceWorkbook,
  type WorkbookStorageKey,
} from "../domain/source-workbook-storage";

// V1 local persistent filesystem deployment implementation
// Must be a non-public directory, ignored by Git.
const STORAGE_DIR = path.join(process.cwd(), ".storage", "workbooks");

export class LocalDiskWorkbookStorage implements SourceWorkbookStorage {
  private async ensureStorageDirectory(): Promise<void> {
    try {
      await fs.access(STORAGE_DIR);
    } catch {
      await fs.mkdir(STORAGE_DIR, { recursive: true });
    }
  }

  async store(input: {
    metadata: SourceWorkbookMetadata;
    content: Uint8Array;
  }): Promise<StoredSourceWorkbook> {
    await this.ensureStorageDirectory();

    // Generate a server-controlled unique storage key without client influence to prevent path traversal
    const uuidStr = randomUUID();
    const key = `wb_${uuidStr}.xlsx` as WorkbookStorageKey;

    const filePath = path.join(STORAGE_DIR, key);

    // Verify filePath cannot escape STORAGE_DIR
    const resolvedPath = path.resolve(filePath);
    if (!resolvedPath.startsWith(path.resolve(STORAGE_DIR))) {
      throw new Error("Invalid storage path generated");
    }

    await fs.writeFile(filePath, input.content);

    return {
      ...input.metadata,
      storageKey: key,
      storedAt: new Date(),
    };
  }

  async remove(storageKey: WorkbookStorageKey): Promise<void> {
    // Validate key prevents path traversal
    if (
      storageKey.includes("/") ||
      storageKey.includes("\\") ||
      storageKey.includes("..")
    ) {
      throw new Error("Invalid storage key format for cleanup");
    }

    const filePath = path.join(STORAGE_DIR, storageKey);

    try {
      await fs.rm(filePath, { force: true });
    } catch (err) {
      console.error(`Failed to cleanup storage key ${storageKey}`, err);
      // Suppress error because this is best-effort cleanup
    }
  }
}
