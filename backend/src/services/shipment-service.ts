import { and, count, desc, eq, inArray } from "drizzle-orm";

import { db } from "@/db/client";
import {
  partners,
  roles,
  shipmentExceptions,
  shipments,
  shipmentStatusHistory,
  users,
} from "@/db/schema";
import type {
  EventSourceType,
  ShipmentPriority,
  ShipmentStatus,
} from "@/domain/constants";
import { SHIPMENT_STATUS_LABELS } from "@/domain/constants";
import { ApiError } from "@/lib/errors";
import type { CurrentUser } from "@/modules/auth";
import { countCurrentFailedJobRuns } from "@/services/job-service";
import { getShipmentTimeline } from "@/services/timeline-service";
import { assertTransitionAllowed, getAllowedTransitions } from "@/services/workflow";

type ShipmentCreateInput = {
  reference?: string;
  partnerCode: string;
  senderName: string;
  senderCity: string;
  receiverName: string;
  receiverCity: string;
  slaHours: number;
  packageCount: number;
  packageWeightKg: number;
  priority: ShipmentPriority;
  metadata?: Record<string, unknown>;
};

type ShipmentUpdateInput = Partial<{
  partnerCode: string;
  senderName: string;
  senderCity: string;
  receiverName: string;
  receiverCity: string;
  slaHours: number;
  packageCount: number;
  packageWeightKg: number;
  priority: ShipmentPriority;
  metadata: Record<string, unknown>;
}>;

type ShipmentCreateOptions = {
  sourceType?: EventSourceType;
  reason?: string;
  metadata?: Record<string, unknown>;
};

type ShipmentFilters = {
  status?: ShipmentStatus;
  partnerCode?: string;
  openExceptionOnly?: boolean;
};

type TransitionInput = {
  shipmentId: string;
  nextStatus: ShipmentStatus;
  sourceType: EventSourceType;
  reason: string;
  actorUserId?: string | null;
  webhookEventId?: string | null;
  jobRunId?: string | null;
  metadata?: Record<string, unknown>;
};

function generateShipmentReference() {
  const randomSegment = crypto.randomUUID().slice(0, 8).toUpperCase();
  const dateSegment = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  return `SHP-${dateSegment}-${randomSegment}`;
}

function buildWhereClause(filters: ShipmentFilters) {
  const predicates = [];

  if (filters.status) {
    predicates.push(eq(shipments.currentStatus, filters.status));
  }

  if (filters.partnerCode) {
    predicates.push(eq(partners.code, filters.partnerCode));
  }

  return predicates.length > 0 ? and(...predicates) : undefined;
}

export async function getPartnersList() {
  return db.select().from(partners).orderBy(partners.name);
}

export async function getRoleList() {
  return db.select().from(roles).orderBy(roles.name);
}

export async function getUserList() {
  return db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      roleKey: roles.key,
      roleName: roles.name,
    })
    .from(users)
    .innerJoin(roles, eq(users.roleId, roles.id))
    .orderBy(users.name);
}

export async function getOperationsManagerActor() {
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
    .where(eq(roles.key, "operations_manager"))
    .limit(1);

  const actor = rows[0];

  if (!actor) {
    throw new ApiError(500, "Operations manager seed user is not available.");
  }

  return actor;
}

export async function getShipmentRecord(shipmentId: string) {
  const rows = await db
    .select()
    .from(shipments)
    .where(eq(shipments.id, shipmentId))
    .limit(1);

  return rows[0];
}

export async function getShipmentByReference(reference: string) {
  const rows = await db
    .select()
    .from(shipments)
    .where(eq(shipments.reference, reference))
    .limit(1);

  return rows[0];
}

async function getPartnerByCode(partnerCode: string) {
  const rows = await db
    .select()
    .from(partners)
    .where(eq(partners.code, partnerCode))
    .limit(1);

  return rows[0];
}

async function getOpenExceptionsByShipmentIds(shipmentIds: string[]) {
  if (shipmentIds.length === 0) {
    return new Map<string, Array<{ id: string; type: string; title: string }>>();
  }

  const rows = await db
    .select({
      id: shipmentExceptions.id,
      shipmentId: shipmentExceptions.shipmentId,
      type: shipmentExceptions.type,
      title: shipmentExceptions.title,
    })
    .from(shipmentExceptions)
    .where(
      and(
        inArray(shipmentExceptions.shipmentId, shipmentIds),
        eq(shipmentExceptions.status, "open"),
      ),
    );

  const grouped = new Map<
    string,
    Array<{ id: string; type: string; title: string }>
  >();

  for (const row of rows) {
    const current = grouped.get(row.shipmentId) ?? [];
    current.push({
      id: row.id,
      type: row.type,
      title: row.title,
    });
    grouped.set(row.shipmentId, current);
  }

  return grouped;
}

export async function listShipments(filters: ShipmentFilters = {}) {
  const baseRows = await db
    .select({
      id: shipments.id,
      reference: shipments.reference,
      currentStatus: shipments.currentStatus,
      priority: shipments.priority,
      senderName: shipments.senderName,
      senderCity: shipments.senderCity,
      receiverName: shipments.receiverName,
      receiverCity: shipments.receiverCity,
      slaHours: shipments.slaHours,
      packageCount: shipments.packageCount,
      packageWeightKg: shipments.packageWeightKg,
      createdAt: shipments.createdAt,
      updatedAt: shipments.updatedAt,
      partnerCode: partners.code,
      partnerName: partners.name,
      createdByName: users.name,
    })
    .from(shipments)
    .innerJoin(partners, eq(shipments.carrierPartnerId, partners.id))
    .innerJoin(users, eq(shipments.createdByUserId, users.id))
    .where(buildWhereClause(filters))
    .orderBy(desc(shipments.createdAt));

  const shipmentIds = baseRows.map((row) => row.id);
  const openExceptionsByShipment = await getOpenExceptionsByShipmentIds(shipmentIds);

  const mappedRows = baseRows.map((row) => {
    const openExceptions = openExceptionsByShipment.get(row.id) ?? [];
    return {
      ...row,
      statusLabel: SHIPMENT_STATUS_LABELS[row.currentStatus],
      openExceptions,
      hasOpenException: openExceptions.length > 0,
    };
  });

  if (filters.openExceptionOnly) {
    return mappedRows.filter((row) => row.hasOpenException);
  }

  return mappedRows;
}

export async function getShipmentDetail(shipmentId: string) {
  const rows = await db
    .select({
      id: shipments.id,
      reference: shipments.reference,
      currentStatus: shipments.currentStatus,
      priority: shipments.priority,
      senderName: shipments.senderName,
      senderCity: shipments.senderCity,
      receiverName: shipments.receiverName,
      receiverCity: shipments.receiverCity,
      slaHours: shipments.slaHours,
      packageCount: shipments.packageCount,
      packageWeightKg: shipments.packageWeightKg,
      metadata: shipments.metadata,
      createdAt: shipments.createdAt,
      updatedAt: shipments.updatedAt,
      partnerId: partners.id,
      partnerCode: partners.code,
      partnerName: partners.name,
      createdByName: users.name,
      createdByEmail: users.email,
    })
    .from(shipments)
    .innerJoin(partners, eq(shipments.carrierPartnerId, partners.id))
    .innerJoin(users, eq(shipments.createdByUserId, users.id))
    .where(eq(shipments.id, shipmentId))
    .limit(1);

  const shipment = rows[0];

  if (!shipment) {
    throw new ApiError(404, "Shipment not found.");
  }

  const [exceptions] = await Promise.all([
    db
      .select()
      .from(shipmentExceptions)
      .where(eq(shipmentExceptions.shipmentId, shipmentId))
      .orderBy(desc(shipmentExceptions.createdAt)),
  ]);

  return {
    ...shipment,
    statusLabel: SHIPMENT_STATUS_LABELS[shipment.currentStatus],
    availableUserTransitions: getAllowedTransitions(
      shipment.currentStatus,
      "user",
    ),
    exceptions,
  };
}

export async function createShipment(
  input: ShipmentCreateInput,
  actor: CurrentUser,
  options: ShipmentCreateOptions = {},
) {
  const partner = await getPartnerByCode(input.partnerCode);

  if (!partner) {
    throw new ApiError(404, `Partner ${input.partnerCode} was not found.`);
  }

  const reference = (input.reference?.trim() || generateShipmentReference()).toUpperCase();

  const [shipment] = await db
    .insert(shipments)
    .values({
      reference,
      carrierPartnerId: partner.id,
      createdByUserId: actor.id,
      currentStatus: "created",
      priority: input.priority,
      senderName: input.senderName,
      senderCity: input.senderCity,
      receiverName: input.receiverName,
      receiverCity: input.receiverCity,
      slaHours: input.slaHours,
      packageCount: input.packageCount,
      packageWeightKg: input.packageWeightKg,
      metadata: input.metadata ?? {},
    })
    .returning();

  if (!shipment) {
    throw new ApiError(500, "Shipment creation did not return a persisted row.");
  }

  await db.insert(shipmentStatusHistory).values({
    shipmentId: shipment.id,
    fromStatus: null,
    toStatus: "created",
    sourceType: options.sourceType ?? "user",
    reason: options.reason ?? "Shipment created from the ops dashboard.",
    actedByUserId: actor.id,
    webhookEventId: null,
    jobRunId: null,
    metadata: {
      reference,
      actorRole: actor.roleKey,
      ...options.metadata,
    },
  });

  return getShipmentDetail(shipment.id);
}

export async function updateShipmentDetails(
  shipmentId: string,
  input: ShipmentUpdateInput,
) {
  const [shipment] = await db
    .select()
    .from(shipments)
    .where(eq(shipments.id, shipmentId))
    .limit(1);

  if (!shipment) {
    throw new ApiError(404, "Shipment not found.");
  }

  let carrierPartnerId = shipment.carrierPartnerId;

  if (input.partnerCode) {
    const partner = await getPartnerByCode(input.partnerCode);

    if (!partner) {
      throw new ApiError(404, `Partner ${input.partnerCode} was not found.`);
    }

    carrierPartnerId = partner.id;
  }

  await db
    .update(shipments)
    .set({
      carrierPartnerId,
      senderName: input.senderName ?? shipment.senderName,
      senderCity: input.senderCity ?? shipment.senderCity,
      receiverName: input.receiverName ?? shipment.receiverName,
      receiverCity: input.receiverCity ?? shipment.receiverCity,
      slaHours: input.slaHours ?? shipment.slaHours,
      packageCount: input.packageCount ?? shipment.packageCount,
      packageWeightKg: input.packageWeightKg ?? shipment.packageWeightKg,
      priority: input.priority ?? shipment.priority,
      metadata: input.metadata ?? shipment.metadata,
      updatedAt: new Date(),
    })
    .where(eq(shipments.id, shipmentId));

  return getShipmentDetail(shipmentId);
}

export async function applyShipmentTransition(
  input: TransitionInput,
  database: typeof db = db,
) {
  const [shipment] = await database
    .select()
    .from(shipments)
    .where(eq(shipments.id, input.shipmentId))
    .limit(1);

  if (!shipment) {
    throw new ApiError(404, "Shipment not found.");
  }

  if (shipment.currentStatus === input.nextStatus) {
    return getShipmentDetail(input.shipmentId);
  }

  assertTransitionAllowed({
    fromStatus: shipment.currentStatus,
    toStatus: input.nextStatus,
    sourceType: input.sourceType,
  });

  await database
    .update(shipments)
    .set({
      currentStatus: input.nextStatus,
      updatedAt: new Date(),
    })
    .where(eq(shipments.id, input.shipmentId));

  await database.insert(shipmentStatusHistory).values({
    shipmentId: input.shipmentId,
    fromStatus: shipment.currentStatus,
    toStatus: input.nextStatus,
    sourceType: input.sourceType,
    reason: input.reason,
    actedByUserId: input.actorUserId ?? null,
    webhookEventId: input.webhookEventId ?? null,
    jobRunId: input.jobRunId ?? null,
    metadata: input.metadata ?? {},
  });

  return getShipmentDetail(input.shipmentId);
}

export async function getShipmentTimelineView(shipmentId: string) {
  const shipment = await getShipmentDetail(shipmentId);
  const timeline = await getShipmentTimeline(shipmentId);

  return {
    shipment,
    timeline,
  };
}

export async function getDashboardSummary() {
  const [statusCounts, openExceptions, failedJobs, partnerCount] =
    await Promise.all([
      db
        .select({
          status: shipments.currentStatus,
          total: count(),
        })
        .from(shipments)
        .groupBy(shipments.currentStatus),
      db
        .select({
          total: count(),
        })
        .from(shipmentExceptions)
        .where(eq(shipmentExceptions.status, "open")),
      countCurrentFailedJobRuns(),
      db
        .select({
          total: count(),
        })
        .from(partners),
    ]);

  const shipmentsByStatus = Object.fromEntries(
    statusCounts.map((row) => [row.status, Number(row.total)]),
  );

  const totalShipments = await db
    .select({
      total: count(),
    })
    .from(shipments);

  return {
    totalShipments: Number(totalShipments[0]?.total ?? 0),
    openExceptions: Number(openExceptions[0]?.total ?? 0),
    failedJobs: Number(failedJobs),
    partners: Number(partnerCount[0]?.total ?? 0),
    shipmentsByStatus,
  };
}
