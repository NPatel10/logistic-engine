import { Queue } from "bullmq";

import { getRedisConnectionOptions } from "@/config/redis";

export const queueNames = {
  carrierWebhooks: "carrier-webhooks",
  retryJobs: "retry-jobs",
  delayedFollowUps: "delayed-follow-ups",
} as const;

export const redisConnection = getRedisConnectionOptions();

const defaultJobOptions = {
  attempts: 4,
  backoff: {
    type: "exponential" as const,
    delay: 2_500,
  },
  removeOnComplete: 500,
  removeOnFail: 500,
};

export const carrierWebhookQueue = new Queue(queueNames.carrierWebhooks, {
  connection: redisConnection,
  defaultJobOptions,
});

export const retryQueue = new Queue(queueNames.retryJobs, {
  connection: redisConnection,
  defaultJobOptions,
});

export const delayedFollowUpQueue = new Queue(queueNames.delayedFollowUps, {
  connection: redisConnection,
  defaultJobOptions: {
    ...defaultJobOptions,
    attempts: 2,
  },
});

export async function closeQueues() {
  await Promise.all([
    carrierWebhookQueue.close(),
    retryQueue.close(),
    delayedFollowUpQueue.close(),
  ]);
}
