import { Router } from "express";
import { z } from "zod";

import { RESOLUTION_ACTIONS } from "@/domain/constants";
import { ApiError } from "@/lib/errors";
import { parseWithSchema } from "@/lib/validation";
import { getCurrentUser, requireRole } from "@/modules/auth";
import { listExceptions, resolveException } from "@/services/exception-service";

const listExceptionsQuerySchema = z.object({
  status: z.enum(["open", "resolved"]).optional(),
});

const resolveExceptionSchema = z.object({
  action: z.enum(RESOLUTION_ACTIONS),
  notes: z.string().min(3).max(240).optional(),
});

export function registerExceptionRoutes(router: Router) {
  router.get("/exceptions", async (req, res) => {
    const query = parseWithSchema(listExceptionsQuerySchema, req.query);
    const exceptions = await listExceptions(query.status);
    res.json(exceptions);
  });

  router.post(
    "/exceptions/:exceptionId/resolve",
    requireRole("operations_manager"),
    async (req, res) => {
      const actor = getCurrentUser(req);
      const body = parseWithSchema(resolveExceptionSchema, req.body);
      const exceptionId = req.params.exceptionId;

      if (!exceptionId || Array.isArray(exceptionId)) {
        throw new ApiError(400, "Exception id is required.");
      }

      const result = await resolveException(exceptionId, body, actor);
      res.json(result);
    },
  );
}
