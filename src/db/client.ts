import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import * as schema from "@/db/schema";
import { getServerEnvironment } from "@/lib/env/server";

const globalDatabase = globalThis as unknown as {
  adsTrackerSql?: ReturnType<typeof postgres>;
};

const sql =
  globalDatabase.adsTrackerSql ??
  postgres(getServerEnvironment().DATABASE_URL, {
    max: 10,
    idle_timeout: 20,
    connect_timeout: 10,
    prepare: false,
  });

if (process.env.NODE_ENV !== "production") {
  globalDatabase.adsTrackerSql = sql;
}

export const db = drizzle({ client: sql, schema });
