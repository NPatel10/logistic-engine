import { cleanEnv, num, str } from "envalid";

import { ROLE_KEYS } from "@/domain/constants";

export const appEnv = cleanEnv(process.env, {
  NODE_ENV: str({
    choices: ["development", "test", "production"],
    default: "development",
  }),
  PORT: num({ default: 8080 }),
  APP_ORIGIN: str({ default: "http://localhost:5173" }),
  DATABASE_URL: str(),
  REDIS_URL: str(),
  DEMO_AUTH_MODE: str({
    choices: ["none", "seeded"],
    default: "seeded",
  }),
  DEFAULT_DEMO_ROLE: str({
    choices: [...ROLE_KEYS],
    default: "operations_manager",
  }),
  DEFAULT_DEMO_USER_EMAIL: str({ default: "ops.manager@demo.local" }),
});
