import { Worker } from "bullmq";
import { z } from "zod";

import { getRedisConnectionOptions } from "@/config/redis";
import { closeDatabase } from "@/db/client";
import { SHIPMENT_STATUSES } from "@/domain/constants";
import { logger } from "@/lib/logger";
import { createJobRun, finishJobRun } from "@/services/job-service";
import {
  applyShipmentTransition,
  getShipmentRecord,
} from "@/services/shipment-service";
import { runSimulatorSchedulerTick } from "@/services/simulator-service";
import { processCarrierWebhookEvent } from "@/services/webhook-service";

const queueNames = {
  carrierWebhooks: "carrier-webhooks",
  retryJobs: "retry-jobs",
  delayedFollowUps: "delayed-follow-ups",
} as const;

const workerConnection = getRedisConnectionOptions();

const delayedFollowUpSchema = z.object({
  shipmentId: z.string().uuid(),
  targetStatus: z.enum(SHIPMENT_STATUSES),
  reason: z.string().min(3),
});

const webhookWorker = new Worker(
  queueNames.carrierWebhooks,
  async (job) =>
    processCarrierWebhookEvent({
      webhookEventId: job.data.webhookEventId,
      queueName: queueNames.carrierWebhooks,
      jobId: String(job.id ?? job.name),
      attemptNumber: job.attemptsMade + 1,
      maxAttempts: job.opts.attempts ?? 1,
    }),
  {
    connection: workerConnection,
    concurrency: 5,
  },
);

const retryWorker = new Worker(
  queueNames.retryJobs,
  async (job) =>
    processCarrierWebhookEvent({
      webhookEventId: job.data.webhookEventId,
      queueName: queueNames.retryJobs,
      jobId: String(job.id ?? job.name),
      attemptNumber: job.attemptsMade + 1,
      maxAttempts: job.opts.attempts ?? 1,
    }),
  {
    connection: workerConnection,
    concurrency: 2,
  },
);

const delayedFollowUpWorker = new Worker(
  queueNames.delayedFollowUps,
  async (job) => {
    const payload = delayedFollowUpSchema.parse(job.data);

    const shipment = await getShipmentRecord(payload.shipmentId);
    if (!shipment) {
      throw new Error("Shipment missing for delayed follow-up job.");
    }

    const jobRun = await createJobRun({
      queueName: queueNames.delayedFollowUps,
      jobName: "delivery_follow_up",
      jobId: String(job.id ?? job.name),
      shipmentId: shipment.id,
      webhookEventId: null,
      attemptNumber: job.attemptsMade + 1,
      payload,
    });

    if (!jobRun) {
      throw new Error("Unable to create a job run for the delayed follow-up.");
    }

    try {
      await applyShipmentTransition({
        shipmentId: shipment.id,
        nextStatus: payload.targetStatus,
        sourceType: "background_worker",
        reason: payload.reason,
        actorUserId: null,
        jobRunId: jobRun.id,
        metadata: {
          jobType: "delivery_follow_up",
        },
      });

      await finishJobRun({
        jobRunId: jobRun.id,
        status: "completed",
      });
    } catch (error) {
      await finishJobRun({
        jobRunId: jobRun.id,
        status: "failed",
        failureReason:
          error instanceof Error ? error.message : "Delayed follow-up failed.",
      });
      throw error;
    }
  },
  {
    connection: workerConnection,
    concurrency: 2,
  },
);

for (const worker of [webhookWorker, retryWorker, delayedFollowUpWorker]) {
  worker.on("completed", (job) => {
    logger.info(
      {
        queueName: worker.name,
        jobId: String(job.id ?? job.name),
      },
      "Worker job completed.",
    );
  });

  worker.on("failed", (job, error) => {
    logger.error(
      {
        queueName: worker.name,
        jobId: String(job?.id ?? job?.name ?? "unknown"),
        error,
      },
      "Worker job failed.",
    );
  });
}

logger.info("Worker processes started.");

let simulatorTickInFlight = false;
const simulatorTickHandle = setInterval(() => {
  if (simulatorTickInFlight) {
    return;
  }

  simulatorTickInFlight = true;
  void runSimulatorSchedulerTick()
    .catch((error) => {
      logger.error({ error }, "Simulator scheduler tick failed.");
    })
    .finally(() => {
      simulatorTickInFlight = false;
    });
}, 1_000);

async function shutdown(signal: string) {
  logger.info({ signal }, "Shutting down worker process.");
  clearInterval(simulatorTickHandle);
  await Promise.all([
    webhookWorker.close(),
    retryWorker.close(),
    delayedFollowUpWorker.close(),
  ]);
  await closeDatabase();
  process.exit(0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
