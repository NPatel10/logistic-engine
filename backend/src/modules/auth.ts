import type { NextFunction, Request, RequestHandler, Response } from "express";
import { eq } from "drizzle-orm";

import { appEnv } from "@/config/env";
import { db } from "@/db/client";
import { roles, users } from "@/db/schema";
import type { RoleKey } from "@/domain/constants";
import { ROLE_LABELS } from "@/domain/constants";
import { ApiError } from "@/lib/errors";

export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  roleKey: RoleKey;
  roleName: string;
};

declare global {
  namespace Express {
    interface Request {
      currentUser?: CurrentUser;
    }
  }
}

function normalizeRole(value: string | undefined): RoleKey | undefined {
  if (!value) {
    return undefined;
  }

  const normalized = value.trim().toLowerCase();
  if (
    normalized === "operations_manager" ||
    normalized === "support_coordinator"
  ) {
    return normalized;
  }

  return undefined;
}

async function getUserByEmail(email: string) {
  const rows = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      roleKey: roles.key,
      roleName: roles.name,
    })
    .from(users)
    .innerJoin(roles, eq(users.roleId, roles.id))
    .where(eq(users.email, email))
    .limit(1);

  return rows[0];
}

async function getUserByRole(roleKey: RoleKey) {
  const rows = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      roleKey: roles.key,
      roleName: roles.name,
    })
    .from(users)
    .innerJoin(roles, eq(users.roleId, roles.id))
    .where(eq(roles.key, roleKey))
    .limit(1);

  return rows[0];
}

export async function resolveCurrentUser(req: Request): Promise<CurrentUser> {
  if (appEnv.DEMO_AUTH_MODE === "none") {
    return {
      id: "internal-dashboard",
      name: "Internal Dashboard",
      email: "internal@demo.local",
      roleKey: appEnv.DEFAULT_DEMO_ROLE,
      roleName: ROLE_LABELS[appEnv.DEFAULT_DEMO_ROLE],
    };
  }

  const requestedRole = normalizeRole(req.header("x-demo-role") ?? undefined);
  const requestedEmail =
    req.header("x-demo-user-email") ?? appEnv.DEFAULT_DEMO_USER_EMAIL;

  const userRow = requestedRole
    ? await getUserByRole(requestedRole)
    : await getUserByEmail(requestedEmail);

  if (!userRow) {
    throw new ApiError(
      401,
      "Demo user could not be resolved from the seeded accounts.",
    );
  }

  return {
    id: userRow.id,
    name: userRow.name,
    email: userRow.email,
    roleKey: userRow.roleKey,
    roleName: userRow.roleName,
  };
}

export async function attachCurrentUser(
  req: Request,
  _res: Response,
  next: NextFunction,
) {
  try {
    req.currentUser = await resolveCurrentUser(req);
    next();
  } catch (error) {
    next(error);
  }
}

export function requireRole(...allowedRoles: RoleKey[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.currentUser) {
      next(new ApiError(401, "Current user is not available."));
      return;
    }

    if (!allowedRoles.includes(req.currentUser.roleKey)) {
      next(
        new ApiError(403, "This action is restricted to operations roles."),
      );
      return;
    }

    next();
  };
}

export function getCurrentUser(req: Request): CurrentUser {
  if (!req.currentUser) {
    throw new ApiError(401, "Current user is not available.");
  }

  return req.currentUser;
}
