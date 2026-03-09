import { Router } from "express";
import { z } from "zod";

import { SIMULATOR_BACKOFF_STRATEGIES } from "@/domain/constants";
import { parseWithSchema } from "@/lib/validation";
import { requireRole } from "@/modules/auth";
import {
  getSimulatorOverview,
  getSimulatorSummary,
  listSimulatorActiveShipments,
  listSimulatorEvents,
  pauseSimulator,
  resetSimulator,
  startSimulator,
  updateSimulatorConfig,
} from "@/services/simulator-service";

const simulatorConfigPatchSchema = z.object({
  speedMultiplier: z.number().min(1).max(3_600).optional(),
  creationIntervalSeconds: z.number().int().min(1).max(3_600).optional(),
  maxActiveShipments: z.number().int().min(1).max(200).optional(),
  webhookFailureProbability: z.number().min(0).max(100).optional(),
  outcomeProbabilities: z
    .object({
      delivered: z.number().min(0).optional(),
      delayed: z.number().min(0).optional(),
      delivery_failed: z.number().min(0).optional(),
      returned: z.number().min(0).optional(),
    })
    .optional(),
  retryPolicy: z
    .object({
      attempts: z.number().int().min(1).max(10).optional(),
      baseDelayMs: z.number().int().min(500).max(120_000).optional(),
      backoffStrategy: z.enum(SIMULATOR_BACKOFF_STRATEGIES).optional(),
    })
    .optional(),
});

const simulatorEventsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

export function registerSimulatorRoutes(router: Router) {
  router.get("/simulator", async (_req, res) => {
    const overview = await getSimulatorOverview();
    res.json(overview);
  });

  router.get("/simulator/shipments", async (_req, res) => {
    const shipments = await listSimulatorActiveShipments();
    res.json(shipments);
  });

  router.get("/simulator/summary", async (_req, res) => {
    const summary = await getSimulatorSummary();
    res.json(summary);
  });

  router.get("/simulator/events", async (req, res) => {
    const query = parseWithSchema(simulatorEventsQuerySchema, req.query);
    const events = await listSimulatorEvents(query.limit ?? 40);
    res.json(events);
  });

  router.post("/simulator/start", requireRole("operations_manager"), async (_req, res) => {
    const overview = await startSimulator();
    res.json(overview);
  });

  router.post("/simulator/pause", requireRole("operations_manager"), async (_req, res) => {
    const overview = await pauseSimulator();
    res.json(overview);
  });

  router.post("/simulator/reset", requireRole("operations_manager"), async (_req, res) => {
    const overview = await resetSimulator();
    res.json(overview);
  });

  router.patch(
    "/simulator/config",
    requireRole("operations_manager"),
    async (req, res) => {
      const body = parseWithSchema(simulatorConfigPatchSchema, req.body);
      const overview = await updateSimulatorConfig(body);
      res.json(overview);
    },
  );
}
