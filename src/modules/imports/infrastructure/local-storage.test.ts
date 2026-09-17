import { describe, expect, it, afterAll } from "vitest";
import { LocalDiskWorkbookStorage } from "./local-storage";

import * as fs from "node:fs/promises";
import * as path from "node:path";

describe("LocalDiskWorkbookStorage", () => {
  const storage = new LocalDiskWorkbookStorage();
  const createdKeys: string[] = [];

  afterAll(async () => {
    // Cleanup generated keys
    for (const key of createdKeys) {
      await storage.remove(key as unknown as never);
    }
  });

  it("stores file securely and returns metadata", async () => {
    const inputContent = new Uint8Array([1, 2, 3]);
    const stored = await storage.store({
      metadata: {
        fileName: "test.xlsx",
        contentType:
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        byteSize: 3,
        sha256: "",
      },
      content: inputContent,
    });

    createdKeys.push(stored.storageKey);

    expect(stored.storageKey).toMatch(/^wb_.*\.xlsx$/);
    expect(stored.fileName).toBe("test.xlsx");

    // Verify file exists on disk
    const filePath = path.join(
      process.cwd(),
      ".storage",
      "workbooks",
      stored.storageKey,
    );
    const content = await fs.readFile(filePath);
    expect(content).toEqual(Buffer.from(inputContent));
  });

  it("prevents path traversal during remove", async () => {
    await expect(
      storage.remove("../../../etc/passwd" as unknown as never),
    ).rejects.toThrow("Invalid storage key format");
  });
});
