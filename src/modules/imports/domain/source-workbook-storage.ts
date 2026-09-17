export type WorkbookStorageKey = string & {
  readonly __brand: "WorkbookStorageKey";
};

export interface SourceWorkbookMetadata {
  readonly fileName: string;
  readonly contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  readonly byteSize: number;
  readonly sha256: string;
}

export interface StoredSourceWorkbook extends SourceWorkbookMetadata {
  readonly storageKey: WorkbookStorageKey;
  readonly storedAt: Date;
}

export interface SourceWorkbookStorage {
  store(input: {
    metadata: SourceWorkbookMetadata;
    content: Uint8Array;
  }): Promise<StoredSourceWorkbook>;
  remove(storageKey: WorkbookStorageKey): Promise<void>;
}
