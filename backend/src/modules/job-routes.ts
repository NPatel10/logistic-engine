import { Router } from "express";

import { retryQueue } from "@/queues";
import { requireRole } from "@/modules/auth";
import { listFailedJobRuns } from "@/services/job-service";

export function registerJobRoutes(router: Router) {
  router.get("/jobs/failed", async (_req, res) => {
    const failedJobs = await listFailedJobRuns();
    res.json(failedJobs);
  });

  router.post(
    "/jobs/webhooks/:webhookEventId/requeue",
    requireRole("operations_manager"),
    async (req, res) => {
      await retryQueue.add(
        "requeue_webhook",
        {
          webhookEventId: req.params.webhookEventId,
        },
        {
          jobId: `requeue:${req.params.webhookEventId}:${Date.now()}`,
        },
      );

      res.status(202).json({
        ok: true,
        webhookEventId: req.params.webhookEventId,
      });
    },
  );
}
