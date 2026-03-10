import { Router } from "express";
import { z } from "zod";

import { SHIPMENT_PRIORITIES, SHIPMENT_STATUSES } from "@/domain/constants";
import { ApiError } from "@/lib/errors";
import { parseWithSchema } from "@/lib/validation";
import { getCurrentUser, requireRole } from "@/modules/auth";
import {
  applyShipmentTransition,
  createShipment,
  getShipmentDetail,
  getShipmentTimelineView,
  listShipments,
  updateShipmentDetails,
} from "@/services/shipment-service";

const shipmentQuerySchema = z.object({
  status: z.enum(SHIPMENT_STATUSES).optional(),
  partnerCode: z.string().min(1).optional(),
  openExceptionOnly: z
    .enum(["true", "false"])
    .optional()
    .transform((value) => value === "true"),
});

const shipmentCreateSchema = z.object({
  reference: z.string().min(3).max(64).optional(),
  partnerCode: z.string().min(1),
  senderName: z.string().min(2),
  senderCity: z.string().min(2),
  receiverName: z.string().min(2),
  receiverCity: z.string().min(2),
  slaHours: z.coerce.number().int().min(1).max(240),
  packageCount: z.coerce.number().int().min(1).max(100),
  packageWeightKg: z.coerce.number().int().min(1).max(1000),
  priority: z.enum(SHIPMENT_PRIORITIES),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

const shipmentTransitionSchema = z.object({
  nextStatus: z.enum(SHIPMENT_STATUSES),
  reason: z.string().min(3).max(240),
});

const shipmentUpdateSchema = shipmentCreateSchema
  .omit({ reference: true })
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one editable shipment field is required.",
  });

export function registerShipmentRoutes(router: Router) {
  router.get("/shipments", async (req, res) => {
    const query = parseWithSchema(shipmentQuerySchema, req.query);
    const shipments = await listShipments({
      status: query.status,
      partnerCode: query.partnerCode,
      openExceptionOnly: query.openExceptionOnly,
    });
    res.json(shipments);
  });

  router.post(
    "/shipments",
    requireRole("operations_manager"),
    async (req, res) => {
      const actor = getCurrentUser(req);
      const body = parseWithSchema(shipmentCreateSchema, req.body);
      const shipment = await createShipment(body, actor);
      res.status(201).json(shipment);
    },
  );

  router.get("/shipments/:shipmentId", async (req, res) => {
    const shipmentId = req.params.shipmentId;

    if (!shipmentId || Array.isArray(shipmentId)) {
      throw new ApiError(400, "Shipment id is required.");
    }

    const shipment = await getShipmentDetail(shipmentId);
    res.json(shipment);
  });

  router.patch(
    "/shipments/:shipmentId",
    requireRole("operations_manager"),
    async (req, res) => {
      const body = parseWithSchema(shipmentUpdateSchema, req.body);
      const shipmentId = req.params.shipmentId;

      if (!shipmentId || Array.isArray(shipmentId)) {
        throw new ApiError(400, "Shipment id is required.");
      }

      const shipment = await updateShipmentDetails(shipmentId, body);
      res.json(shipment);
    },
  );

  router.post(
    "/shipments/:shipmentId/transition",
    requireRole("operations_manager"),
    async (req, res) => {
      const actor = getCurrentUser(req);
      const body = parseWithSchema(shipmentTransitionSchema, req.body);
      const shipmentId = req.params.shipmentId;

      if (!shipmentId || Array.isArray(shipmentId)) {
        throw new ApiError(400, "Shipment id is required.");
      }

      const shipment = await applyShipmentTransition({
        shipmentId,
        nextStatus: body.nextStatus,
        sourceType: "user",
        reason: body.reason,
        actorUserId: actor.id,
        metadata: {
          actorRole: actor.roleKey,
        },
      });
      res.json(shipment);
    },
  );

  router.get("/shipments/:shipmentId/timeline", async (req, res) => {
    const shipmentId = req.params.shipmentId;

    if (!shipmentId || Array.isArray(shipmentId)) {
      throw new ApiError(400, "Shipment id is required.");
    }

    const timeline = await getShipmentTimelineView(shipmentId);
    res.json(timeline);
  });
}
