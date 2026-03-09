import { and, desc, eq } from "drizzle-orm";

import { db } from "@/db/client";
import { jobRuns } from "@/db/schema";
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

export async function listFailedJobRuns() {
  return db
    .select()
    .from(jobRuns)
    .where(eq(jobRuns.status, "failed"))
    .orderBy(desc(jobRuns.executedAt))
    .limit(25);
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
