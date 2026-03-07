import { createApp } from "@/app";
import { closeDatabase } from "@/db/client";
import { appEnv } from "@/config/env";
import { logger } from "@/lib/logger";
import { closeQueues } from "@/queues";

const app = createApp();

const server = app.listen(appEnv.PORT, () => {
  logger.info(
    {
      port: appEnv.PORT,
      mode: appEnv.NODE_ENV,
    },
    "API server started.",
  );
});

async function shutdown(signal: string) {
  logger.info({ signal }, "Shutting down API server.");

  server.close(async () => {
    await closeQueues();
    await closeDatabase();
    process.exit(0);
  });
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
