import cors from "cors";
import express, { Router } from "express";
import pinoHttp from "pino-http";
import swaggerUi from "swagger-ui-express";

import { appEnv } from "@/config/env";
import { openApiDocument } from "@/docs/openapi";
import { isApiError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { attachCurrentUser } from "@/modules/auth";
import { registerDashboardRoutes } from "@/modules/dashboard-routes";
import { registerExceptionRoutes } from "@/modules/exception-routes";
import { registerJobRoutes } from "@/modules/job-routes";
import { registerShipmentRoutes } from "@/modules/shipment-routes";
import { registerSimulatorRoutes } from "@/modules/simulator-routes";
import { registerWebhookRoutes } from "@/modules/webhook-routes";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  app.use(
    cors({
      origin: appEnv.APP_ORIGIN,
    }),
  );
  app.use(express.json({ limit: "1mb" }));
  app.use(
    pinoHttp({
      logger,
      genReqId: (req) =>
        req.headers["x-request-id"]?.toString() ?? crypto.randomUUID(),
    }),
  );

  app.get("/", (_req, res) => {
    res.json({
      name: "logistics-workflow-engine",
      docs: "/docs",
      health: "/health",
    });
  });

  app.get("/health", (_req, res) => {
    res.json({
      ok: true,
      service: "api",
      timestamp: new Date().toISOString(),
    });
  });

  app.get("/api/openapi.json", (_req, res) => {
    res.json(openApiDocument);
  });

  app.use("/docs", swaggerUi.serve, swaggerUi.setup(openApiDocument));

  const publicApi = Router();
  publicApi.get("/health", (_req, res) => {
    res.json({
      ok: true,
      service: "api",
      scope: "public",
      timestamp: new Date().toISOString(),
    });
  });
  registerWebhookRoutes(publicApi);
  app.use("/api", publicApi);

  const privateApi = Router();
  privateApi.use(attachCurrentUser);
  privateApi.get("/auth/me", (req, res) => {
    res.json({
      user: req.currentUser,
    });
  });
  registerDashboardRoutes(privateApi);
  registerShipmentRoutes(privateApi);
  registerExceptionRoutes(privateApi);
  registerJobRoutes(privateApi);
  registerSimulatorRoutes(privateApi);
  app.use("/api", privateApi);

  app.use((error: unknown, req: express.Request, res: express.Response, _next: express.NextFunction) => {
    logger.error(
      {
        err: error,
        requestId: req.id,
        path: req.path,
      },
      "Request failed.",
    );

    if (isApiError(error)) {
      res.status(error.statusCode).json({
        message: error.message,
        details: error.details,
        requestId: req.id,
      });
      return;
    }

    res.status(500).json({
      message: "Unexpected server error.",
      requestId: req.id,
    });
  });

  return app;
}
