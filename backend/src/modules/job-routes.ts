import { Router } from "express";

import { retryQueue } from "@/queues";
import { ApiError } from "@/lib/errors";
import { requireRole } from "@/modules/auth";
import {
  listFailedJobRuns,
  markLatestFailedJobRunRequeued,
} from "@/services/job-service";
import { handleSimulatorManualRequeueRequested } from "@/services/simulator-service";

export function registerJobRoutes(router: Router) {
  router.get("/jobs/failed", async (_req, res) => {
    const failedJobs = await listFailedJobRuns();
    res.json(failedJobs);
  });

  router.post(
    "/jobs/webhooks/:webhookEventId/requeue",
    requireRole("operations_manager"),
    async (req, res) => {
      const webhookEventId = req.params.webhookEventId;
      if (!webhookEventId || Array.isArray(webhookEventId)) {
        throw new ApiError(400, "Webhook event id is required.");
      }

      await markLatestFailedJobRunRequeued(webhookEventId);
      await handleSimulatorManualRequeueRequested(webhookEventId);

      await retryQueue.add(
        "requeue_webhook",
        {
          webhookEventId,
        },
        {
          jobId: `requeue:${webhookEventId}:${Date.now()}`,
        },
      );

      res.status(202).json({
        ok: true,
        webhookEventId,
      });
    },
  );
}
