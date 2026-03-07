import { desc, eq } from "drizzle-orm";

import { db } from "@/db/client";
import {
  jobRuns,
  shipmentExceptions,
  shipmentStatusHistory,
  users,
  webhookEvents,
} from "@/db/schema";

export async function getShipmentTimeline(shipmentId: string) {
  const [statusRows, exceptionRows, webhookRows, jobRows] = await Promise.all([
    db
      .select({
        id: shipmentStatusHistory.id,
        kind: shipmentStatusHistory.sourceType,
        fromStatus: shipmentStatusHistory.fromStatus,
        toStatus: shipmentStatusHistory.toStatus,
        reason: shipmentStatusHistory.reason,
        metadata: shipmentStatusHistory.metadata,
        createdAt: shipmentStatusHistory.createdAt,
        actorName: users.name,
        actorEmail: users.email,
      })
      .from(shipmentStatusHistory)
      .leftJoin(users, eq(shipmentStatusHistory.actedByUserId, users.id))
      .where(eq(shipmentStatusHistory.shipmentId, shipmentId))
      .orderBy(desc(shipmentStatusHistory.createdAt)),
    db
      .select({
        id: shipmentExceptions.id,
        type: shipmentExceptions.type,
        status: shipmentExceptions.status,
        title: shipmentExceptions.title,
        description: shipmentExceptions.description,
        resolutionAction: shipmentExceptions.resolutionAction,
        resolutionNotes: shipmentExceptions.resolutionNotes,
        createdAt: shipmentExceptions.createdAt,
        resolvedAt: shipmentExceptions.resolvedAt,
        resolvedByName: users.name,
      })
      .from(shipmentExceptions)
      .leftJoin(users, eq(shipmentExceptions.resolvedByUserId, users.id))
      .where(eq(shipmentExceptions.shipmentId, shipmentId))
      .orderBy(desc(shipmentExceptions.createdAt)),
    db
      .select({
        id: webhookEvents.id,
        eventType: webhookEvents.eventType,
        status: webhookEvents.status,
        payload: webhookEvents.payload,
        failureReason: webhookEvents.failureReason,
        receivedAt: webhookEvents.receivedAt,
        processedAt: webhookEvents.processedAt,
      })
      .from(webhookEvents)
      .where(eq(webhookEvents.shipmentId, shipmentId))
      .orderBy(desc(webhookEvents.receivedAt)),
    db
      .select()
      .from(jobRuns)
      .where(eq(jobRuns.shipmentId, shipmentId))
      .orderBy(desc(jobRuns.executedAt)),
  ]);

  const timeline = [
    ...statusRows.map((row) => ({
      id: row.id,
      type: "status_transition",
      timestamp: row.createdAt,
      source: row.kind,
      title: `Status changed to ${row.toStatus}`,
      description: row.reason,
      actor: row.actorName
        ? `${row.actorName} (${row.actorEmail})`
        : row.kind === "partner_webhook"
          ? "Carrier webhook"
          : "System",
      metadata: {
        fromStatus: row.fromStatus,
        toStatus: row.toStatus,
        ...row.metadata,
      },
    })),
    ...exceptionRows.map((row) => ({
      id: row.id,
      type: "exception",
      timestamp: row.resolvedAt ?? row.createdAt,
      source: row.status === "resolved" ? "user" : "system",
      title:
        row.status === "resolved"
          ? `Exception resolved: ${row.title}`
          : `Exception opened: ${row.title}`,
      description:
        row.status === "resolved"
          ? row.resolutionNotes ?? row.description
          : row.description,
      actor: row.resolvedByName ?? "System",
      metadata: {
        exceptionType: row.type,
        exceptionStatus: row.status,
        resolutionAction: row.resolutionAction,
      },
    })),
    ...webhookRows.map((row) => ({
      id: row.id,
      type: "partner_webhook",
      timestamp: row.processedAt ?? row.receivedAt,
      source: "partner_webhook",
      title: `Carrier webhook: ${row.eventType}`,
      description: row.failureReason ?? `Webhook marked ${row.status}.`,
      actor: "Carrier system",
      metadata: {
        status: row.status,
        payload: row.payload,
      },
    })),
    ...jobRows.map((row) => ({
      id: row.id,
      type: "job_run",
      timestamp: row.finishedAt ?? row.executedAt,
      source: "background_worker",
      title: `Worker job ${row.jobName}`,
      description: row.failureReason ?? `Queue ${row.queueName} ${row.status}.`,
      actor: "Background worker",
      metadata: {
        queueName: row.queueName,
        status: row.status,
        attemptNumber: row.attemptNumber,
      },
    })),
  ];

  return timeline.sort(
    (left, right) =>
      new Date(right.timestamp).getTime() - new Date(left.timestamp).getTime(),
  );
}
