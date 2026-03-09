import { sql } from "drizzle-orm";

import { db } from "@/db/client";

export async function resetOperationalRuntime() {
  await db.execute(sql`
    TRUNCATE TABLE
      simulator_activity_log,
      simulator_events,
      simulator_shipments,
      simulator_state,
      job_runs,
      webhook_events,
      shipment_exceptions,
      shipment_status_history,
      shipments
    RESTART IDENTITY CASCADE;
  `);
}
