import { and, desc, eq, inArray, isNull } from "drizzle-orm";

import { db } from "@/db/client";
import { jobRuns, webhookEvents } from "@/db/schema";
import type { JobRunStatus } from "@/domain/constants";

type CreateJobRunInput = {
  queueName: string;
  jobName: string;
  jobId: string;
  shipmentId?: string | null;
  webhookEventId?: string | null;
  attemptNumber: number;
  payload: Record<string, unknown>;
};

export async function createJobRun(input: CreateJobRunInput) {
  const [jobRun] = await db
    .insert(jobRuns)
    .values({
      queueName: input.queueName,
      jobName: input.jobName,
      jobId: input.jobId,
      shipmentId: input.shipmentId ?? null,
      webhookEventId: input.webhookEventId ?? null,
      attemptNumber: input.attemptNumber,
      payload: input.payload,
      status: "running",
    })
    .returning();

  return jobRun;
}

export async function finishJobRun(params: {
  jobRunId: string;
  status: Exclude<JobRunStatus, "running">;
  failureReason?: string;
}) {
  const [jobRun] = await db
    .update(jobRuns)
    .set({
      status: params.status,
      failureReason: params.failureReason ?? null,
      finishedAt: new Date(),
    })
    .where(eq(jobRuns.id, params.jobRunId))
    .returning();

  return jobRun;
}

async function getCurrentFailedJobRunsSnapshot() {
  const failedWebhookRows = await db
    .select({
      id: webhookEvents.id,
    })
    .from(webhookEvents)
    .where(eq(webhookEvents.status, "failed"));

  const failedWebhookIds = failedWebhookRows.map((row) => row.id);

  const [failedWebhookJobRuns, standaloneJobRuns] = await Promise.all([
    failedWebhookIds.length === 0
      ? Promise.resolve([] as Array<typeof jobRuns.$inferSelect>)
      : db
          .select()
          .from(jobRuns)
          .where(
            and(
              inArray(jobRuns.webhookEventId, failedWebhookIds),
              eq(jobRuns.status, "failed"),
            ),
          )
          .orderBy(desc(jobRuns.executedAt)),
    db
      .select()
      .from(jobRuns)
      .where(isNull(jobRuns.webhookEventId))
      .orderBy(desc(jobRuns.executedAt)),
  ]);

  const latestFailedWebhookJobByEventId = new Map<
    string,
    typeof jobRuns.$inferSelect
  >();

  for (const jobRun of failedWebhookJobRuns) {
    if (!jobRun.webhookEventId) {
      continue;
    }

    if (!latestFailedWebhookJobByEventId.has(jobRun.webhookEventId)) {
      latestFailedWebhookJobByEventId.set(jobRun.webhookEventId, jobRun);
    }
  }

  const latestStandaloneJobById = new Map<string, typeof jobRuns.$inferSelect>();

  for (const jobRun of standaloneJobRuns) {
    if (!latestStandaloneJobById.has(jobRun.jobId)) {
      latestStandaloneJobById.set(jobRun.jobId, jobRun);
    }
  }

  return [
    ...latestFailedWebhookJobByEventId.values(),
    ...Array.from(latestStandaloneJobById.values()).filter(
      (jobRun) => jobRun.status === "failed",
    ),
  ].sort(
    (left, right) =>
      right.executedAt.getTime() - left.executedAt.getTime(),
  );
}

export async function listFailedJobRuns(limit = 25) {
  const rows = await getCurrentFailedJobRunsSnapshot();
  return rows.slice(0, limit);
}

export async function countCurrentFailedJobRuns() {
  const rows = await getCurrentFailedJobRunsSnapshot();
  return rows.length;
}

export async function markLatestFailedJobRunRequeued(webhookEventId: string) {
  const rows = await db
    .select({
      id: jobRuns.id,
    })
    .from(jobRuns)
    .where(
      and(eq(jobRuns.webhookEventId, webhookEventId), eq(jobRuns.status, "failed")),
    )
    .orderBy(desc(jobRuns.executedAt))
    .limit(1);

  const latest = rows[0];
  if (!latest) {
    return null;
  }

  const [jobRun] = await db
    .update(jobRuns)
    .set({
      status: "requeued",
      finishedAt: new Date(),
    })
    .where(eq(jobRuns.id, latest.id))
    .returning();

  return jobRun ?? null;
}
