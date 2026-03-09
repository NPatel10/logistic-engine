import { and, desc, eq } from "drizzle-orm";

import { db } from "@/db/client";
import { shipmentExceptions, shipments, partners } from "@/db/schema";
import type {
  ExceptionType,
  ResolutionAction,
  ShipmentStatus,
} from "@/domain/constants";
import { delayedFollowUpQueue } from "@/queues";
import { logger } from "@/lib/logger";
import { ApiError } from "@/lib/errors";
import type { CurrentUser } from "@/modules/auth";
import {
  handleSimulatorExceptionResolved,
  isSimulatorShipment,
} from "@/services/simulator-service";
import {
  applyShipmentTransition,
  getShipmentDetail,
  getShipmentRecord,
} from "@/services/shipment-service";
import { getResolutionTargetStatus } from "@/services/workflow";

type ResolveExceptionInput = {
  action: ResolutionAction;
  notes?: string;
};

export async function listExceptions(status?: "open" | "resolved") {
  return db
    .select({
      id: shipmentExceptions.id,
      shipmentId: shipmentExceptions.shipmentId,
      type: shipmentExceptions.type,
      status: shipmentExceptions.status,
      title: shipmentExceptions.title,
      description: shipmentExceptions.description,
      openedFromStatus: shipmentExceptions.openedFromStatus,
      resolutionAction: shipmentExceptions.resolutionAction,
      resolutionNotes: shipmentExceptions.resolutionNotes,
      createdAt: shipmentExceptions.createdAt,
      resolvedAt: shipmentExceptions.resolvedAt,
      shipmentReference: shipments.reference,
      shipmentStatus: shipments.currentStatus,
      partnerName: partners.name,
    })
    .from(shipmentExceptions)
    .innerJoin(shipments, eq(shipmentExceptions.shipmentId, shipments.id))
    .innerJoin(partners, eq(shipments.carrierPartnerId, partners.id))
    .where(status ? eq(shipmentExceptions.status, status) : undefined)
    .orderBy(desc(shipmentExceptions.createdAt));
}

export async function createAutomaticException(input: {
  shipmentId: string;
  type: ExceptionType;
  title: string;
  description: string;
  openedFromStatus: ShipmentStatus;
}) {
  const existingRows = await db
    .select()
    .from(shipmentExceptions)
    .where(
      and(
        eq(shipmentExceptions.shipmentId, input.shipmentId),
        eq(shipmentExceptions.type, input.type),
        eq(shipmentExceptions.status, "open"),
      ),
    )
    .limit(1);

  if (existingRows[0]) {
    return existingRows[0];
  }

  const [exception] = await db
    .insert(shipmentExceptions)
    .values({
      shipmentId: input.shipmentId,
      type: input.type,
      title: input.title,
      description: input.description,
      openedFromStatus: input.openedFromStatus,
      status: "open",
    })
    .returning();

  return exception;
}

export async function resolveException(
  exceptionId: string,
  input: ResolveExceptionInput,
  actor: CurrentUser,
) {
  const rows = await db
    .select()
    .from(shipmentExceptions)
    .where(eq(shipmentExceptions.id, exceptionId))
    .limit(1);

  const exception = rows[0];

  if (!exception) {
    throw new ApiError(404, "Exception not found.");
  }

  if (exception.status !== "open") {
    throw new ApiError(409, "Only open exceptions can be resolved.");
  }

  const shipment = await getShipmentRecord(exception.shipmentId);

  if (!shipment) {
    throw new ApiError(404, "Shipment for exception not found.");
  }

  const targetStatus = getResolutionTargetStatus({
    currentStatus: shipment.currentStatus,
    action: input.action,
  });

  await db.transaction(async (transaction) => {
    await transaction
      .update(shipmentExceptions)
      .set({
        status: "resolved",
        resolutionAction: input.action,
        resolutionNotes: input.notes ?? "Resolved from the operations dashboard.",
        resolvedByUserId: actor.id,
        resolvedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(shipmentExceptions.id, exceptionId));

    await applyShipmentTransition(
      {
        shipmentId: shipment.id,
        nextStatus: targetStatus,
        sourceType: "user",
        reason: `Exception resolved via ${input.action}.`,
        actorUserId: actor.id,
        metadata: {
          exceptionId,
          resolutionAction: input.action,
        },
      },
      transaction as unknown as typeof db,
    );
  });

  let followUpScheduled = false;
  const simulatorManagedShipment = await isSimulatorShipment(shipment.id);

  if (simulatorManagedShipment) {
    await handleSimulatorExceptionResolved({
      shipmentId: shipment.id,
      exceptionId,
      reason: `Exception resolved via ${input.action}.`,
    });
  } else if (targetStatus === "out_for_delivery") {
    try {
      await delayedFollowUpQueue.add(
        "delivery_follow_up",
        {
          shipmentId: shipment.id,
          targetStatus: "delivered",
          reason: "Automated follow-up confirmed delivery after recovery.",
        },
        {
          jobId: `follow-up:${exceptionId}`,
          delay: 15_000,
        },
      );
      followUpScheduled = true;
    } catch (error) {
      logger.warn(
        {
          exceptionId,
          shipmentId: shipment.id,
          error,
        },
        "Failed to schedule delayed follow-up job after exception resolution.",
      );
    }
  }

  return {
    exceptionId,
    followUpScheduled,
    shipment: await getShipmentDetail(shipment.id),
  };
}
