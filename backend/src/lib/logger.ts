import pino from "pino";

import { appEnv } from "@/config/env";

export const logger = pino({
  level: appEnv.NODE_ENV === "development" ? "debug" : "info",
  base: undefined,
  timestamp: pino.stdTimeFunctions.isoTime,
});
