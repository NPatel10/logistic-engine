import type { ZodType } from "zod";

import { ApiError } from "@/lib/errors";

export function parseWithSchema<TSchema extends ZodType>(
  schema: TSchema,
  value: unknown,
) {
  const parsed = schema.safeParse(value);

  if (!parsed.success) {
    throw new ApiError(400, "Request validation failed.", parsed.error.flatten());
  }

  return parsed.data;
}
