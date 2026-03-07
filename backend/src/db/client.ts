import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import { appEnv } from "@/config/env";

export const sql = postgres(appEnv.DATABASE_URL, {
  max: 10,
  idle_timeout: 20,
  connect_timeout: 10,
});

export const db = drizzle(sql);

export async function closeDatabase() {
  await sql.end({ timeout: 5 });
}
