import { index, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";

import { users } from "@/db/schema/auth";

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: text("id").primaryKey(),
    actorUserId: text("actor_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    metadata: jsonb("metadata").$type<Readonly<Record<string, unknown>>>(),
    occurredAt: timestamp("occurred_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("audit_logs_entity_idx").on(table.entityType, table.entityId),
    index("audit_logs_actor_occurred_at_idx").on(
      table.actorUserId,
      table.occurredAt,
    ),
    index("audit_logs_occurred_at_idx").on(table.occurredAt),
  ],
);
