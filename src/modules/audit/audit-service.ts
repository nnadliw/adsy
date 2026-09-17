export interface AuditEvent {
  readonly actorUserId: string | null;
  readonly action: string;
  readonly entityType: string;
  readonly entityId: string;
  readonly metadata?: Readonly<Record<string, unknown>>;
}

export interface AuditService {
  record(event: AuditEvent): Promise<void>;
}
