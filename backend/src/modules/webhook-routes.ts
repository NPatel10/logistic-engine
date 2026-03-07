import { Router } from "express";

import { parseWithSchema } from "@/lib/validation";
import {
  carrierWebhookPayloadSchema,
  ingestCarrierWebhook,
} from "@/services/webhook-service";

export function registerWebhookRoutes(router: Router) {
  router.post("/webhooks/carriers/:partnerCode", async (req, res) => {
    const body = parseWithSchema(carrierWebhookPayloadSchema, req.body);
    const result = await ingestCarrierWebhook(req.params.partnerCode, body);
    res.status(202).json(result);
  });
}
