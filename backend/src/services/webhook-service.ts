import { eq } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db/client";
import { partners, webhookEvents } from "@/db/schema";
import { SHIPMENT_STATUSES } from "@/domain/constants";
import type { SimulatorRetryPolicy } from "@/domain/simulator";
import { ApiError } from "@/lib/errors";
import { carrierWebhookQueue } from "@/queues";
import {
  createAutomaticException,
} from "@/services/exception-service";
import { createJobRun, finishJobRun } from "@/services/job-service";
import {
  handleSimulatorWebhookFailure,
  handleSimulatorWebhookProcessed,
} from "@/services/simulator-service";
import {
  applyShipmentTransition,
  getShipmentByReference,
  getShipmentRecord,
} from "@/services/shipment-service";
import { getAutomaticExceptionForStatus } from "@/services/workflow";

export const carrierWebhookPayloadSchema = z
  .object({
    eventId: z.string().min(1),
    idempotencyKey: z.string().min(1).optional(),
    shipmentId: z.string().uuid().optional(),
    shipmentReference: z.string().min(1).optional(),
    status: z.enum(SHIPMENT_STATUSES),
    reason: z.string().min(1).optional(),
    occurredAt: z.iso.datetime().optional(),
    metadata: z.record(z.string(), z.unknown()).optional(),
  })
  .refine((value) => value.shipmentId || value.shipmentReference, {
    message: "shipmentId or shipmentReference is required.",
    path: ["shipmentId"],
  });

export type CarrierWebhookPayload = z.infer<typeof carrierWebhookPayloadSchema>;

export async function ingestCarrierWebhook(
  partnerCode: string,
  payload: CarrierWebhookPayload,
  options?: {
    simulator?: {
      failureProbability: number;
      virtualOccurredAtMs: number;
      retryPolicy: SimulatorRetryPolicy;
      simulatorEventId?: string;
    };
  },
) {
  const partnerRows = await db
    .select()
    .from(partners)
    .where(eq(partners.code, partnerCode))
    .limit(1);

  const partner = partnerRows[0];

  if (!partner) {
    throw new ApiError(404, `Partner ${partnerCode} was not found.`);
  }

  const shipment = payload.shipmentId
    ? await getShipmentRecord(payload.shipmentId)
    : await getShipmentByReference(payload.shipmentReference ?? "");

  if (!shipment) {
    throw new ApiError(404, "Shipment could not be resolved for this webhook.");
  }

  const idempotencyKey = payload.idempotencyKey ?? `${partnerCode}:${payload.eventId}`;

  const insertedRows = await db
    .insert(webhookEvents)
    .values({
      partnerId: partner.id,
      shipmentId: shipment.id,
      externalEventId: payload.eventId,
      idempotencyKey,
      eventType: payload.status,
      status: "received",
      payload: payload as Record<string, unknown>,
      isSimulatorEvent: Boolean(options?.simulator),
      simulatorContext: options?.simulator
        ? {
            failureProbability: options.simulator.failureProbability,
            virtualOccurredAtMs: options.simulator.virtualOccurredAtMs,
            retryPolicy: options.simulator.retryPolicy,
            simulatorEventId: options.simulator.simulatorEventId ?? null,
          }
        : null,
      failureReason: null,
    })
    .onConflictDoNothing({
      target: webhookEvents.idempotencyKey,
    })
    .returning();

  const webhookEvent = insertedRows[0];

  if (!webhookEvent) {
    const existingRows = await db
      .select()
      .from(webhookEvents)
      .where(eq(webhookEvents.idempotencyKey, idempotencyKey))
      .limit(1);

    const existingEvent = existingRows[0];

    if (!existingEvent) {
      throw new ApiError(409, "Webhook idempotency conflict could not be resolved.");
    }

    return {
      duplicate: true,
      webhookEventId: existingEvent.id,
      status: existingEvent.status,
    };
  }

  await carrierWebhookQueue.add(
    "process_carrier_webhook",
    {
      webhookEventId: webhookEvent.id,
    },
    options?.simulator
      ? {
          jobId: webhookEvent.id,
          attempts: options.simulator.retryPolicy.attempts,
          backoff: {
            type: options.simulator.retryPolicy.backoffStrategy,
            delay: options.simulator.retryPolicy.baseDelayMs,
          },
        }
      : {
          jobId: webhookEvent.id,
        },
  );

  return {
    duplicate: false,
    webhookEventId: webhookEvent.id,
    status: webhookEvent.status,
  };
}

export async function processCarrierWebhookEvent(params: {
  webhookEventId: string;
  queueName: string;
  jobId: string;
  attemptNumber: number;
  maxAttempts: number;
}) {
  let jobRunId: string | null = null;
  let shipmentIdForFailure: string | null = null;
  let webhookWasSimulatorEvent = false;

  try {
    const rows = await db
      .select()
      .from(webhookEvents)
      .where(eq(webhookEvents.id, params.webhookEventId))
      .limit(1);

    const webhookEvent = rows[0];

    if (!webhookEvent) {
      throw new ApiError(404, "Webhook event not found.");
    }

    webhookWasSimulatorEvent = webhookEvent.isSimulatorEvent;
    shipmentIdForFailure = webhookEvent.shipmentId ?? null;

    const payload = carrierWebhookPayloadSchema.parse(
      webhookEvent.payload,
    ) as CarrierWebhookPayload;

    const jobRun = await createJobRun({
      queueName: params.queueName,
      jobName: "process_carrier_webhook",
      jobId: params.jobId,
      shipmentId: webhookEvent.shipmentId,
      webhookEventId: webhookEvent.id,
      attemptNumber: params.attemptNumber,
      payload: webhookEvent.payload,
    });

    if (!jobRun) {
      throw new ApiError(500, "Unable to create a job run for webhook processing.");
    }

    jobRunId = jobRun.id;

    if (webhookEvent.status === "processed") {
      await finishJobRun({
        jobRunId,
        status: "completed",
      });

      return {
        webhookEventId: webhookEvent.id,
        skipped: true,
      };
    }

    if (!webhookEvent.shipmentId) {
      throw new ApiError(422, "Webhook event is missing shipment linkage.");
    }

    const shipment = await getShipmentRecord(webhookEvent.shipmentId);

    if (!shipment) {
      throw new ApiError(404, "Shipment linked to webhook event was not found.");
    }

    if (
      webhookEvent.isSimulatorEvent &&
      webhookEvent.simulatorContext &&
      Math.random() * 100 < webhookEvent.simulatorContext.failureProbability
    ) {
      throw new Error("Simulator injected webhook processing failure.");
    }

    if (shipment.currentStatus !== payload.status) {
      await applyShipmentTransition({
        shipmentId: shipment.id,
        nextStatus: payload.status,
        sourceType: "partner_webhook",
        reason: payload.reason ?? `Carrier webhook reported ${payload.status}.`,
        actorUserId: null,
        webhookEventId: webhookEvent.id,
        jobRunId,
        metadata: {
          eventId: payload.eventId,
          partnerCode: payload.shipmentReference ?? shipment.reference,
          webhookStatus: payload.status,
          webhookMetadata: payload.metadata ?? {},
        },
      });
    }

    const exceptionConfig = getAutomaticExceptionForStatus(payload.status);
    let exceptionOpened = false;
    if (exceptionConfig) {
      await createAutomaticException({
        shipmentId: shipment.id,
        type: exceptionConfig.type,
        title: exceptionConfig.title,
        description: payload.reason ?? exceptionConfig.description,
        openedFromStatus: payload.status,
      });
      exceptionOpened = true;
    }

    await db
      .update(webhookEvents)
      .set({
        status: "processed",
        processedAt: new Date(),
        failureReason: null,
      })
      .where(eq(webhookEvents.id, webhookEvent.id));

    await finishJobRun({
      jobRunId,
      status: "completed",
    });

    if (webhookEvent.isSimulatorEvent) {
      await handleSimulatorWebhookProcessed({
        shipmentId: shipment.id,
        webhookEventId: webhookEvent.id,
        processedStatus: payload.status,
        exceptionOpened,
      });
    }

    return {
      webhookEventId: webhookEvent.id,
      shipmentId: shipment.id,
      processedStatus: payload.status,
    };
  } catch (error) {
    if (jobRunId) {
      await finishJobRun({
        jobRunId,
        status: "failed",
        failureReason:
          error instanceof Error ? error.message : "Unknown webhook processing error.",
      });
    }

    await db
      .update(webhookEvents)
      .set({
        status: "failed",
        failureReason:
          error instanceof Error ? error.message : "Unknown webhook processing error.",
      })
      .where(eq(webhookEvents.id, params.webhookEventId));

    if (webhookWasSimulatorEvent && shipmentIdForFailure) {
      await handleSimulatorWebhookFailure({
        shipmentId: shipmentIdForFailure,
        webhookEventId: params.webhookEventId,
        jobRunId,
        attemptNumber: params.attemptNumber,
        maxAttempts: params.maxAttempts,
        failureReason:
          error instanceof Error ? error.message : "Unknown webhook processing error.",
      });
    }

    throw error;
  }
}
