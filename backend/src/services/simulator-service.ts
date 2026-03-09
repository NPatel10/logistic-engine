import {
  and,
  count,
  desc,
  eq,
  inArray,
  ne,
} from "drizzle-orm";

import { db } from "@/db/client";
import { resetOperationalRuntime } from "@/db/runtime-reset";
import {
  jobRuns,
  partners,
  shipmentExceptions,
  shipments,
  simulatorActivityLog,
  simulatorEvents,
  simulatorShipments,
  simulatorState,
  webhookEvents,
} from "@/db/schema";
import type {
  ShipmentStatus,
  SimulatorActivitySeverity,
  SimulatorEventType,
  SimulatorLifecycleState,
} from "@/domain/constants";
import { TERMINAL_SHIPMENT_STATUSES } from "@/domain/constants";
import {
  DEFAULT_SIMULATOR_CONFIG,
  SIMULATOR_DELAYS_MS,
  SIMULATOR_REAL_TICK_MS,
  SIMULATOR_SINGLETON_ID,
  SIMULATOR_TERMINAL_OUTCOMES,
  type SimulatorConfig,
  type SimulatorOutcomeProbabilities,
  type SimulatorRetryPolicy,
  type SimulatorTerminalOutcome,
} from "@/domain/simulator";
import { ApiError } from "@/lib/errors";
import {
  applyShipmentTransition,
  createShipment,
  getOperationsManagerActor,
  getPartnersList,
  getShipmentRecord,
} from "@/services/shipment-service";

type DatabaseLike = typeof db;

type SimulatorStateRow = typeof simulatorState.$inferSelect;
type SimulatorEventRow = typeof simulatorEvents.$inferSelect;

type SimulatorConfigPatch = Partial<{
  speedMultiplier: number;
  creationIntervalSeconds: number;
  maxActiveShipments: number;
  outcomeProbabilities: Partial<SimulatorOutcomeProbabilities>;
  webhookFailureProbability: number;
  retryPolicy: Partial<SimulatorRetryPolicy>;
}>;

const ACTIVE_RUNTIME_STATES = [
  "active",
  "blocked_exception",
  "blocked_failed_job",
] as const;

const locationPairs = [
  {
    senderName: "Nova Parts",
    senderCity: "Mumbai",
    receiverName: "Blue Tide Retail",
    receiverCity: "Pune",
    contents: "Hardware assemblies",
  },
  {
    senderName: "Carewell Labs",
    senderCity: "Delhi",
    receiverName: "MediPoint Clinic",
    receiverCity: "Jaipur",
    contents: "Clinical supply cartons",
  },
  {
    senderName: "Vertex Foods",
    senderCity: "Bengaluru",
    receiverName: "Fresh Basket",
    receiverCity: "Hyderabad",
    contents: "Dry goods pallets",
  },
  {
    senderName: "Solar Grid Works",
    senderCity: "Ahmedabad",
    receiverName: "Helio Contractors",
    receiverCity: "Surat",
    contents: "Electrical components",
  },
  {
    senderName: "Metro Textile",
    senderCity: "Chennai",
    receiverName: "Harbor Apparel",
    receiverCity: "Coimbatore",
    contents: "Retail fabric rolls",
  },
] as const;

function isTerminalStatus(
  status: ShipmentStatus,
): status is (typeof TERMINAL_SHIPMENT_STATUSES)[number] {
  return TERMINAL_SHIPMENT_STATUSES.includes(
    status as (typeof TERMINAL_SHIPMENT_STATUSES)[number],
  );
}

function getSimulatorConfig(state: SimulatorStateRow): SimulatorConfig {
  return {
    speedMultiplier: state.speedMultiplier,
    creationIntervalSeconds: state.creationIntervalSeconds,
    maxActiveShipments: state.maxActiveShipments,
    outcomeProbabilities: state.outcomeProbabilities,
    webhookFailureProbability: state.webhookFailureProbability,
    retryPolicy: state.retryPolicy,
  };
}

function normalizeOutcomeProbabilities(
  value: Partial<SimulatorOutcomeProbabilities>,
): SimulatorOutcomeProbabilities {
  const sanitized = Object.fromEntries(
    SIMULATOR_TERMINAL_OUTCOMES.map((key) => [
      key,
      Math.max(0, Number(value[key] ?? 0)),
    ]),
  ) as SimulatorOutcomeProbabilities;

  const total = Object.values(sanitized).reduce((sum, entry) => sum + entry, 0);
  if (total <= 0) {
    throw new ApiError(
      400,
      "At least one terminal outcome probability must be greater than zero.",
    );
  }

  return Object.fromEntries(
    SIMULATOR_TERMINAL_OUTCOMES.map((key) => [
      key,
      Number(((sanitized[key] / total) * 100).toFixed(2)),
    ]),
  ) as SimulatorOutcomeProbabilities;
}

function normalizeRetryPolicy(
  value: Partial<SimulatorRetryPolicy>,
  fallback: SimulatorRetryPolicy,
): SimulatorRetryPolicy {
  const attempts = Math.round(value.attempts ?? fallback.attempts);
  const baseDelayMs = Math.round(value.baseDelayMs ?? fallback.baseDelayMs);
  const backoffStrategy = value.backoffStrategy ?? fallback.backoffStrategy;

  if (attempts < 1 || attempts > 10) {
    throw new ApiError(400, "Simulator retry attempts must be between 1 and 10.");
  }

  if (baseDelayMs < 500 || baseDelayMs > 120_000) {
    throw new ApiError(
      400,
      "Simulator retry delay must be between 500ms and 120000ms.",
    );
  }

  if (backoffStrategy !== "fixed" && backoffStrategy !== "exponential") {
    throw new ApiError(400, "Unsupported simulator backoff strategy.");
  }

  return {
    attempts,
    baseDelayMs,
    backoffStrategy,
  };
}

function normalizeConfigPatch(
  current: SimulatorStateRow,
  patch: SimulatorConfigPatch,
): SimulatorConfig {
  const speedMultiplier = Math.round(
    patch.speedMultiplier ?? current.speedMultiplier,
  );
  const creationIntervalSeconds = Math.round(
    patch.creationIntervalSeconds ?? current.creationIntervalSeconds,
  );
  const maxActiveShipments = Math.round(
    patch.maxActiveShipments ?? current.maxActiveShipments,
  );
  const webhookFailureProbability = Number(
    patch.webhookFailureProbability ?? current.webhookFailureProbability,
  );

  if (speedMultiplier < 1 || speedMultiplier > 3_600) {
    throw new ApiError(400, "Speed multiplier must be between 1 and 3600.");
  }

  if (creationIntervalSeconds < 1 || creationIntervalSeconds > 3_600) {
    throw new ApiError(
      400,
      "Creation interval must be between 1 and 3600 virtual seconds.",
    );
  }

  if (maxActiveShipments < 1 || maxActiveShipments > 200) {
    throw new ApiError(400, "Max active shipments must be between 1 and 200.");
  }

  if (webhookFailureProbability < 0 || webhookFailureProbability > 100) {
    throw new ApiError(
      400,
      "Webhook failure probability must be between 0 and 100.",
    );
  }

  return {
    speedMultiplier,
    creationIntervalSeconds,
    maxActiveShipments,
    outcomeProbabilities: normalizeOutcomeProbabilities({
      ...current.outcomeProbabilities,
      ...patch.outcomeProbabilities,
    }),
    webhookFailureProbability: Number(webhookFailureProbability.toFixed(2)),
    retryPolicy: normalizeRetryPolicy(patch.retryPolicy ?? {}, current.retryPolicy),
  };
}

async function createInitialSimulatorState(
  database: DatabaseLike = db,
  lifecycleState: SimulatorLifecycleState = "idle",
) {
  const now = new Date();
  const [row] = await database
    .insert(simulatorState)
    .values({
      id: SIMULATOR_SINGLETON_ID,
      lifecycleState,
      virtualCurrentTimeMs: 0,
      lastRealTickAt: null,
      speedMultiplier: DEFAULT_SIMULATOR_CONFIG.speedMultiplier,
      creationIntervalSeconds: DEFAULT_SIMULATOR_CONFIG.creationIntervalSeconds,
      maxActiveShipments: DEFAULT_SIMULATOR_CONFIG.maxActiveShipments,
      outcomeProbabilities: DEFAULT_SIMULATOR_CONFIG.outcomeProbabilities,
      webhookFailureProbability:
        DEFAULT_SIMULATOR_CONFIG.webhookFailureProbability,
      retryPolicy: DEFAULT_SIMULATOR_CONFIG.retryPolicy,
      createdShipmentCount: 0,
      lastResetAt: now,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoNothing()
    .returning();

  if (row) {
    return row;
  }

  const rows = await database
    .select()
    .from(simulatorState)
    .where(eq(simulatorState.id, SIMULATOR_SINGLETON_ID))
    .limit(1);

  const existing = rows[0];
  if (!existing) {
    throw new ApiError(500, "Simulator state could not be initialized.");
  }

  return existing;
}

export async function ensureSimulatorState(database: DatabaseLike = db) {
  const rows = await database
    .select()
    .from(simulatorState)
    .where(eq(simulatorState.id, SIMULATOR_SINGLETON_ID))
    .limit(1);

  return rows[0] ?? createInitialSimulatorState(database);
}

async function countOpenSimulatorShipments(database: DatabaseLike = db) {
  const rows = await database
    .select({
      total: count(),
    })
    .from(simulatorShipments)
    .where(ne(simulatorShipments.simulatorStatus, "completed"));

  return Number(rows[0]?.total ?? 0);
}

async function recordSimulatorActivity(params: {
  eventType: string;
  description: string;
  severity?: SimulatorActivitySeverity;
  shipmentId?: string | null;
  shipmentReference?: string | null;
  virtualTimestampMs?: number | null;
  metadata?: Record<string, unknown>;
  database?: DatabaseLike;
}) {
  const database = params.database ?? db;
  const now = new Date();

  await database.insert(simulatorActivityLog).values({
    eventType: params.eventType,
    severity: params.severity ?? "info",
    shipmentId: params.shipmentId ?? null,
    shipmentReference: params.shipmentReference ?? null,
    description: params.description,
    virtualTimestampMs: params.virtualTimestampMs ?? null,
    metadata: params.metadata ?? {},
    createdAt: now,
  });
}

async function getRuntimeByShipmentId(
  shipmentId: string,
  database: DatabaseLike = db,
) {
  const rows = await database
    .select()
    .from(simulatorShipments)
    .where(eq(simulatorShipments.shipmentId, shipmentId))
    .limit(1);

  return rows[0] ?? null;
}

export async function getSimulatorShipmentRuntime(shipmentId: string) {
  return getRuntimeByShipmentId(shipmentId);
}

export async function isSimulatorShipment(shipmentId: string) {
  const runtime = await getRuntimeByShipmentId(shipmentId);
  return Boolean(runtime);
}

async function cancelPendingEventsForShipment(
  shipmentId: string,
  database: DatabaseLike = db,
) {
  const now = new Date();
  await database
    .update(simulatorEvents)
    .set({
      status: "cancelled",
      updatedAt: now,
    })
    .where(
      and(
        eq(simulatorEvents.shipmentId, shipmentId),
        eq(simulatorEvents.status, "pending"),
      ),
    );

  await database
    .update(simulatorShipments)
    .set({
      nextEventType: null,
      nextEventAtVirtualMs: null,
      updatedAt: now,
    })
    .where(eq(simulatorShipments.shipmentId, shipmentId));
}

async function queueShipmentEvent(params: {
  shipmentId: string;
  eventType: SimulatorEventType;
  scheduledAtVirtualMs: number;
  payload: Record<string, unknown>;
  configSnapshot: Partial<SimulatorConfig>;
  database?: DatabaseLike;
}) {
  const database = params.database ?? db;
  const now = new Date();

  await cancelPendingEventsForShipment(params.shipmentId, database);

  const [event] = await database
    .insert(simulatorEvents)
    .values({
      eventType: params.eventType,
      shipmentId: params.shipmentId,
      scheduledAtVirtualMs: params.scheduledAtVirtualMs,
      status: "pending",
      payload: params.payload,
      configSnapshot: params.configSnapshot,
      createdAt: now,
      updatedAt: now,
    })
    .returning();

  if (!event) {
    throw new ApiError(500, "Simulator event could not be queued.");
  }

  await database
    .update(simulatorShipments)
    .set({
      nextEventType: params.eventType,
      nextEventAtVirtualMs: params.scheduledAtVirtualMs,
      updatedAt: now,
    })
    .where(eq(simulatorShipments.shipmentId, params.shipmentId));

  return event;
}

async function ensurePendingCreateEvent(
  state: SimulatorStateRow,
  database: DatabaseLike = db,
) {
  if (state.lifecycleState !== "running") {
    return null;
  }

  const activeCount = await countOpenSimulatorShipments(database);
  if (activeCount >= state.maxActiveShipments) {
    return null;
  }

  const pendingRows = await database
    .select({
      id: simulatorEvents.id,
    })
    .from(simulatorEvents)
    .where(
      and(
        eq(simulatorEvents.eventType, "create_shipment"),
        eq(simulatorEvents.status, "pending"),
      ),
    )
    .limit(1);

  if (pendingRows[0]) {
    return pendingRows[0];
  }

  const now = new Date();
  const [event] = await database
    .insert(simulatorEvents)
    .values({
      eventType: "create_shipment",
      shipmentId: null,
      scheduledAtVirtualMs: state.virtualCurrentTimeMs,
      status: "pending",
      payload: {},
      configSnapshot: getSimulatorConfig(state),
      createdAt: now,
      updatedAt: now,
    })
    .returning();

  return event ?? null;
}

function chooseRandomTerminalOutcome(
  probabilities: SimulatorOutcomeProbabilities,
): SimulatorTerminalOutcome {
  const total = Object.values(probabilities).reduce((sum, value) => sum + value, 0);
  const target = Math.random() * total;
  let cursor = 0;

  for (const key of SIMULATOR_TERMINAL_OUTCOMES) {
    cursor += probabilities[key];
    if (target <= cursor) {
      return key;
    }
  }

  return "delivered";
}

function buildSyntheticShipmentPayload() {
  const route =
    locationPairs[Math.floor(Math.random() * locationPairs.length)] ??
    locationPairs[0];
  const priority = Math.random() >= 0.55 ? "express" : "standard";

  return {
    senderName: route.senderName,
    senderCity: route.senderCity,
    receiverName: route.receiverName,
    receiverCity: route.receiverCity,
    slaHours: priority === "express" ? 24 : 48,
    packageCount: 1 + Math.floor(Math.random() * 4),
    packageWeightKg: 2 + Math.floor(Math.random() * 18),
    priority,
    metadata: {
      contents: route.contents,
      routeBand: `${route.senderCity}-${route.receiverCity}`,
    },
  } as const;
}

async function scheduleNextStepForShipment(params: {
  shipmentId: string;
  currentStatus: ShipmentStatus;
  baseVirtualTimeMs: number;
  state: SimulatorStateRow;
  database?: DatabaseLike;
}) {
  const database = params.database ?? db;
  const runtime = await getRuntimeByShipmentId(params.shipmentId, database);
  if (!runtime) {
    return;
  }

  const config = getSimulatorConfig(params.state);

  if (isTerminalStatus(params.currentStatus)) {
    await cancelPendingEventsForShipment(params.shipmentId, database);
    await database
      .update(simulatorShipments)
      .set({
        simulatorStatus: "completed",
        completionStatus: params.currentStatus,
        requiresManualIntervention: false,
        latestFailureReason: null,
        updatedAt: new Date(),
      })
      .where(eq(simulatorShipments.shipmentId, params.shipmentId));

    return;
  }

  if (params.currentStatus === "delayed" || params.currentStatus === "delivery_failed") {
    await cancelPendingEventsForShipment(params.shipmentId, database);

    const openExceptionRows = await database
      .select({
        id: shipmentExceptions.id,
      })
      .from(shipmentExceptions)
      .where(
        and(
          eq(shipmentExceptions.shipmentId, params.shipmentId),
          eq(shipmentExceptions.status, "open"),
        ),
      )
      .limit(1);

    await database
      .update(simulatorShipments)
      .set({
        simulatorStatus: "blocked_exception",
        requiresManualIntervention: true,
        lastExceptionId: openExceptionRows[0]?.id ?? null,
        latestFailureReason:
          params.currentStatus === "delayed"
            ? "Shipment delayed and waiting for exception resolution."
            : "Delivery failed and waiting for exception resolution.",
        updatedAt: new Date(),
      })
      .where(eq(simulatorShipments.shipmentId, params.shipmentId));

    return;
  }

  if (params.currentStatus === "pickup_scheduled") {
    await queueShipmentEvent({
      shipmentId: params.shipmentId,
      eventType: "emit_partner_webhook",
      scheduledAtVirtualMs:
        params.baseVirtualTimeMs + SIMULATOR_DELAYS_MS.pickedUp,
      payload: {
        status: "picked_up",
        reason: "Carrier confirmed pickup from the simulator route plan.",
      },
      configSnapshot: config,
      database,
    });
    return;
  }

  if (params.currentStatus === "picked_up") {
    await queueShipmentEvent({
      shipmentId: params.shipmentId,
      eventType: "emit_partner_webhook",
      scheduledAtVirtualMs:
        params.baseVirtualTimeMs + SIMULATOR_DELAYS_MS.inTransit,
      payload: {
        status: "in_transit",
        reason: "Carrier moved the shipment into the linehaul network.",
      },
      configSnapshot: config,
      database,
    });
    return;
  }

  if (params.currentStatus === "in_transit") {
    await queueShipmentEvent({
      shipmentId: params.shipmentId,
      eventType: "emit_partner_webhook",
      scheduledAtVirtualMs:
        params.baseVirtualTimeMs + SIMULATOR_DELAYS_MS.outForDelivery,
      payload: {
        status: "out_for_delivery",
        reason: "Shipment reached the final-mile delivery station.",
      },
      configSnapshot: config,
      database,
    });
    return;
  }

  if (params.currentStatus === "out_for_delivery") {
    const plannedTerminalStatus = (
      runtime.plannedTerminalStatus &&
      SIMULATOR_TERMINAL_OUTCOMES.includes(
        runtime.plannedTerminalStatus as SimulatorTerminalOutcome,
      )
        ? runtime.plannedTerminalStatus
        : chooseRandomTerminalOutcome(config.outcomeProbabilities)
    ) as SimulatorTerminalOutcome;

    await database
      .update(simulatorShipments)
      .set({
        plannedTerminalStatus,
        updatedAt: new Date(),
      })
      .where(eq(simulatorShipments.shipmentId, params.shipmentId));

    await queueShipmentEvent({
      shipmentId: params.shipmentId,
      eventType: "emit_partner_webhook",
      scheduledAtVirtualMs:
        params.baseVirtualTimeMs + SIMULATOR_DELAYS_MS.terminalOutcome,
      payload: {
        status: plannedTerminalStatus,
        reason:
          plannedTerminalStatus === "delivered"
            ? "Carrier completed the delivery successfully."
            : plannedTerminalStatus === "returned"
              ? "Shipment was routed back after a return instruction."
              : plannedTerminalStatus === "delayed"
                ? "Last-mile delivery was delayed and requires follow-up."
                : "Last-mile delivery attempt failed at the destination.",
      },
      configSnapshot: config,
      database,
    });
  }
}

async function createSimulatorShipment(
  state: SimulatorStateRow,
  database: DatabaseLike = db,
) {
  const activeCount = await countOpenSimulatorShipments(database);
  if (activeCount >= state.maxActiveShipments) {
    return null;
  }

  const actor = await getOperationsManagerActor();
  const partnerOptions = await getPartnersList();
  const partner = partnerOptions[Math.floor(Math.random() * partnerOptions.length)];

  if (!partner) {
    throw new ApiError(409, "At least one partner is required for the simulator.");
  }

  const shipmentSeed = buildSyntheticShipmentPayload();
  const shipment = await createShipment(
    {
      partnerCode: partner.code,
      senderName: shipmentSeed.senderName,
      senderCity: shipmentSeed.senderCity,
      receiverName: shipmentSeed.receiverName,
      receiverCity: shipmentSeed.receiverCity,
      slaHours: shipmentSeed.slaHours,
      packageCount: shipmentSeed.packageCount,
      packageWeightKg: shipmentSeed.packageWeightKg,
      priority: shipmentSeed.priority,
      metadata: shipmentSeed.metadata,
    },
    actor,
    {
      sourceType: "system",
      reason: "Shipment created by the background simulator scheduler.",
      metadata: {
        creationMode: "simulator",
      },
    },
  );

  const plannedTerminalStatus = chooseRandomTerminalOutcome(
    state.outcomeProbabilities,
  );

  const now = new Date();
  await database.insert(simulatorShipments).values({
    shipmentId: shipment.id,
    simulatorStatus: "active",
    plannedTerminalStatus,
    completionStatus: null,
    nextEventType: null,
    nextEventAtVirtualMs: null,
    latestFailureReason: null,
    requiresManualIntervention: false,
    latestWebhookEventId: null,
    latestFailedJobRunId: null,
    lastExceptionId: null,
    createdAt: now,
    updatedAt: now,
  });

  await database
    .update(simulatorState)
    .set({
      createdShipmentCount: state.createdShipmentCount + 1,
      updatedAt: now,
    })
    .where(eq(simulatorState.id, SIMULATOR_SINGLETON_ID));

  await recordSimulatorActivity({
    eventType: "shipment_created",
    description: `Shipment ${shipment.reference} entered the simulator.`,
    shipmentId: shipment.id,
    shipmentReference: shipment.reference,
    virtualTimestampMs: state.virtualCurrentTimeMs,
    metadata: {
      partnerName: shipment.partnerName,
      route: `${shipment.senderCity} to ${shipment.receiverCity}`,
    },
    database,
  });

  await queueShipmentEvent({
    shipmentId: shipment.id,
    eventType: "emit_pickup_scheduled",
    scheduledAtVirtualMs:
      state.virtualCurrentTimeMs + SIMULATOR_DELAYS_MS.pickupScheduled,
    payload: {
      status: "pickup_scheduled",
      reason: "Simulator scheduled the pickup slot automatically.",
    },
    configSnapshot: getSimulatorConfig(state),
    database,
  });

  return shipment;
}

async function processCreateShipmentEvent(
  event: SimulatorEventRow,
  state: SimulatorStateRow,
  database: DatabaseLike = db,
) {
  await createSimulatorShipment(state, database);

  const nextScheduledAt =
    event.scheduledAtVirtualMs +
    state.creationIntervalSeconds * SIMULATOR_REAL_TICK_MS;

  await database.insert(simulatorEvents).values({
    eventType: "create_shipment",
    shipmentId: null,
    scheduledAtVirtualMs: nextScheduledAt,
    status: "pending",
    payload: {},
    configSnapshot: getSimulatorConfig(state),
    createdAt: new Date(),
    updatedAt: new Date(),
  });
}

async function processPickupScheduledEvent(
  event: SimulatorEventRow,
  state: SimulatorStateRow,
  database: DatabaseLike = db,
) {
  if (!event.shipmentId) {
    throw new ApiError(400, "Pickup scheduling event is missing a shipment id.");
  }

  const shipment = await getShipmentRecord(event.shipmentId);
  if (!shipment) {
    return;
  }

  await applyShipmentTransition(
    {
      shipmentId: shipment.id,
      nextStatus: "pickup_scheduled",
      sourceType: "system",
      reason:
        typeof event.payload.reason === "string"
          ? event.payload.reason
          : "Simulator scheduled the pickup slot.",
      actorUserId: null,
      metadata: {
        simulatorEventId: event.id,
      },
    },
    database,
  );

  await recordSimulatorActivity({
    eventType: "status_changed",
    description: `${shipment.reference} moved to pickup scheduled.`,
    shipmentId: shipment.id,
    shipmentReference: shipment.reference,
    virtualTimestampMs: state.virtualCurrentTimeMs,
    metadata: {
      status: "pickup_scheduled",
    },
    database,
  });

  await scheduleNextStepForShipment({
    shipmentId: shipment.id,
    currentStatus: "pickup_scheduled",
    baseVirtualTimeMs: state.virtualCurrentTimeMs,
    state,
    database,
  });
}

async function processPartnerWebhookEvent(
  event: SimulatorEventRow,
  state: SimulatorStateRow,
  database: DatabaseLike = db,
) {
  if (!event.shipmentId) {
    throw new ApiError(400, "Partner webhook event is missing a shipment id.");
  }

  const rows = await database
    .select({
      shipmentId: shipments.id,
      reference: shipments.reference,
      partnerCode: partners.code,
    })
    .from(shipments)
    .innerJoin(partners, eq(shipments.carrierPartnerId, partners.id))
    .where(eq(shipments.id, event.shipmentId))
    .limit(1);

  const shipment = rows[0];
  if (!shipment) {
    return;
  }

  const status = event.payload.status;
  if (typeof status !== "string") {
    throw new ApiError(400, "Simulator partner webhook payload is invalid.");
  }

  const { ingestCarrierWebhook } = await import("@/services/webhook-service");
  const result = await ingestCarrierWebhook(
    shipment.partnerCode,
    {
      eventId: crypto.randomUUID(),
      shipmentId: shipment.shipmentId,
      shipmentReference: shipment.reference,
      status: status as ShipmentStatus,
      reason:
        typeof event.payload.reason === "string"
          ? event.payload.reason
          : `Simulator emitted ${status}.`,
      metadata: {
        simulatorEventId: event.id,
      },
    },
    {
      simulator: {
        failureProbability: state.webhookFailureProbability,
        virtualOccurredAtMs: state.virtualCurrentTimeMs,
        retryPolicy: state.retryPolicy,
        simulatorEventId: event.id,
      },
    },
  );

  await database
    .update(simulatorShipments)
    .set({
      simulatorStatus: "active",
      latestWebhookEventId: result.webhookEventId,
      latestFailedJobRunId: null,
      requiresManualIntervention: false,
      latestFailureReason: null,
      nextEventType: null,
      nextEventAtVirtualMs: null,
      updatedAt: new Date(),
    })
    .where(eq(simulatorShipments.shipmentId, shipment.shipmentId));

  await recordSimulatorActivity({
    eventType: "webhook_queued",
    description: `${shipment.reference} queued a simulated ${status} webhook.`,
    shipmentId: shipment.shipmentId,
    shipmentReference: shipment.reference,
    virtualTimestampMs: state.virtualCurrentTimeMs,
    metadata: {
      webhookEventId: result.webhookEventId,
      status,
      duplicate: result.duplicate,
    },
    database,
  });
}

async function processSimulatorEvent(
  event: SimulatorEventRow,
  state: SimulatorStateRow,
  database: DatabaseLike = db,
) {
  if (event.eventType === "create_shipment") {
    await processCreateShipmentEvent(event, state, database);
    return;
  }

  if (event.eventType === "emit_pickup_scheduled") {
    await processPickupScheduledEvent(event, state, database);
    return;
  }

  if (event.eventType === "emit_partner_webhook") {
    await processPartnerWebhookEvent(event, state, database);
    return;
  }

  throw new ApiError(400, `Unsupported simulator event type ${event.eventType}.`);
}

async function dispatchDueEvents(
  state: SimulatorStateRow,
  database: DatabaseLike = db,
) {
  const dueEvents = await database
    .select()
    .from(simulatorEvents)
    .where(eq(simulatorEvents.status, "pending"))
    .orderBy(simulatorEvents.scheduledAtVirtualMs)
    .limit(50);

  for (const event of dueEvents) {
    if (event.scheduledAtVirtualMs > state.virtualCurrentTimeMs) {
      continue;
    }

    const now = new Date();
    await database
      .update(simulatorEvents)
      .set({
        status: "processing",
        updatedAt: now,
      })
      .where(eq(simulatorEvents.id, event.id));

    try {
      await processSimulatorEvent(event, state, database);

      await database
        .update(simulatorEvents)
        .set({
          status: "completed",
          failureReason: null,
          updatedAt: new Date(),
        })
        .where(eq(simulatorEvents.id, event.id));
    } catch (error) {
      await database
        .update(simulatorEvents)
        .set({
          status: "failed",
          failureReason:
            error instanceof Error
              ? error.message
              : "Simulator event processing failed.",
          updatedAt: new Date(),
        })
        .where(eq(simulatorEvents.id, event.id));

      await recordSimulatorActivity({
        eventType: "event_failed",
        description:
          error instanceof Error
            ? error.message
            : "Simulator event processing failed.",
        severity: "error",
        shipmentId: event.shipmentId,
        virtualTimestampMs: state.virtualCurrentTimeMs,
        metadata: {
          simulatorEventId: event.id,
          eventType: event.eventType,
        },
        database,
      });
    }
  }
}

export async function handleSimulatorExceptionResolved(params: {
  shipmentId: string;
  exceptionId?: string | null;
  reason: string;
  state?: SimulatorStateRow;
  database?: DatabaseLike;
}) {
  const database = params.database ?? db;
  const runtime = await getRuntimeByShipmentId(params.shipmentId, database);
  if (!runtime || runtime.simulatorStatus === "completed") {
    return false;
  }

  const shipment = await getShipmentRecord(params.shipmentId);
  if (!shipment) {
    return false;
  }

  const state = params.state ?? (await ensureSimulatorState(database));

  await database
    .update(simulatorShipments)
    .set({
      simulatorStatus: isTerminalStatus(shipment.currentStatus)
        ? "completed"
        : "active",
      completionStatus: isTerminalStatus(shipment.currentStatus)
        ? shipment.currentStatus
        : null,
      requiresManualIntervention: false,
      latestFailureReason: null,
      lastExceptionId: params.exceptionId ?? null,
      plannedTerminalStatus:
        shipment.currentStatus === "out_for_delivery"
          ? "delivered"
          : runtime.plannedTerminalStatus,
      updatedAt: new Date(),
    })
    .where(eq(simulatorShipments.shipmentId, params.shipmentId));

  await recordSimulatorActivity({
    eventType: "exception_resolved",
    description: `${shipment.reference} left the exception block. ${params.reason}`,
    shipmentId: shipment.id,
    shipmentReference: shipment.reference,
    virtualTimestampMs: state.virtualCurrentTimeMs,
    metadata: {
      exceptionId: params.exceptionId ?? null,
      shipmentStatus: shipment.currentStatus,
    },
    database,
  });

  if (isTerminalStatus(shipment.currentStatus)) {
    await cancelPendingEventsForShipment(shipment.id, database);
    return true;
  }

  if (shipment.currentStatus === "out_for_delivery") {
    await database
      .update(simulatorShipments)
      .set({
        plannedTerminalStatus: "delivered",
        updatedAt: new Date(),
      })
      .where(eq(simulatorShipments.shipmentId, shipment.id));
  }

  await scheduleNextStepForShipment({
    shipmentId: shipment.id,
    currentStatus: shipment.currentStatus,
    baseVirtualTimeMs: state.virtualCurrentTimeMs,
    state,
    database,
  });

  return true;
}

async function reconcileResolvedExceptionBlocks(
  state: SimulatorStateRow,
  database: DatabaseLike = db,
) {
  const rows = await database
    .select({
      shipmentId: simulatorShipments.shipmentId,
    })
    .from(simulatorShipments)
    .where(eq(simulatorShipments.simulatorStatus, "blocked_exception"));

  for (const row of rows) {
    const openExceptionRows = await database
      .select({
        id: shipmentExceptions.id,
      })
      .from(shipmentExceptions)
      .where(
        and(
          eq(shipmentExceptions.shipmentId, row.shipmentId),
          eq(shipmentExceptions.status, "open"),
        ),
      )
      .limit(1);

    if (!openExceptionRows[0]) {
      await handleSimulatorExceptionResolved({
        shipmentId: row.shipmentId,
        reason: "Recovered by scheduler reconciliation after exception clearance.",
        state,
        database,
      });
    }
  }
}

export async function runSimulatorSchedulerTick() {
  const state = await ensureSimulatorState();
  if (state.lifecycleState !== "running") {
    return state;
  }

  const now = new Date();
  const lastRealTickMs = state.lastRealTickAt?.getTime() ?? now.getTime();
  const elapsedRealMs = Math.max(
    SIMULATOR_REAL_TICK_MS,
    now.getTime() - lastRealTickMs,
  );
  const advancedVirtualMs = Math.max(
    1,
    Math.floor(elapsedRealMs * state.speedMultiplier),
  );

  const [nextState] = await db
    .update(simulatorState)
    .set({
      virtualCurrentTimeMs: state.virtualCurrentTimeMs + advancedVirtualMs,
      lastRealTickAt: now,
      updatedAt: now,
    })
    .where(eq(simulatorState.id, SIMULATOR_SINGLETON_ID))
    .returning();

  const currentState = nextState ?? state;

  await reconcileResolvedExceptionBlocks(currentState);
  await ensurePendingCreateEvent(currentState);
  await dispatchDueEvents(currentState);

  return currentState;
}

export async function getSimulatorSummary() {
  const [activeStatusCounts, completedCounts, openExceptions, pendingEvents] =
    await Promise.all([
      db
        .select({
          status: shipments.currentStatus,
          total: count(),
        })
        .from(simulatorShipments)
        .innerJoin(shipments, eq(simulatorShipments.shipmentId, shipments.id))
        .where(ne(simulatorShipments.simulatorStatus, "completed"))
        .groupBy(shipments.currentStatus),
      db
        .select({
          status: simulatorShipments.completionStatus,
          total: count(),
        })
        .from(simulatorShipments)
        .where(eq(simulatorShipments.simulatorStatus, "completed"))
        .groupBy(simulatorShipments.completionStatus),
      db
        .select({
          total: count(),
        })
        .from(shipmentExceptions)
        .innerJoin(
          simulatorShipments,
          eq(shipmentExceptions.shipmentId, simulatorShipments.shipmentId),
        )
        .where(
          and(
            eq(shipmentExceptions.status, "open"),
            ne(simulatorShipments.simulatorStatus, "completed"),
          ),
        ),
      db
        .select({
          total: count(),
        })
        .from(simulatorEvents)
        .where(eq(simulatorEvents.status, "pending")),
    ]);

  const [
    manualInterventionRows,
    blockedRows,
    blockedFailedJobRows,
    activeRows,
    completedRows,
  ] =
    await Promise.all([
      db
        .select({
          total: count(),
        })
        .from(simulatorShipments)
        .where(
          and(
            ne(simulatorShipments.simulatorStatus, "completed"),
            eq(simulatorShipments.requiresManualIntervention, true),
          ),
        ),
      db
        .select({
          total: count(),
        })
        .from(simulatorShipments)
        .where(
          inArray(simulatorShipments.simulatorStatus, [
            "blocked_exception",
            "blocked_failed_job",
          ]),
        ),
      db
        .select({
          total: count(),
        })
        .from(simulatorShipments)
        .where(eq(simulatorShipments.simulatorStatus, "blocked_failed_job")),
      db
        .select({
          total: count(),
        })
        .from(simulatorShipments)
        .where(ne(simulatorShipments.simulatorStatus, "completed")),
      db
        .select({
          total: count(),
        })
        .from(simulatorShipments)
        .where(eq(simulatorShipments.simulatorStatus, "completed")),
    ]);

  return {
    activeByStatus: Object.fromEntries(
      activeStatusCounts.map((row) => [row.status, Number(row.total)]),
    ),
    activeTotal: Number(activeRows[0]?.total ?? 0),
    blockedTotal: Number(blockedRows[0]?.total ?? 0),
    openExceptions: Number(openExceptions[0]?.total ?? 0),
    failedJobs: Number(blockedFailedJobRows[0]?.total ?? 0),
    manualInterventionRequired: Number(manualInterventionRows[0]?.total ?? 0),
    completedTotal: Number(completedRows[0]?.total ?? 0),
    completedByStatus: Object.fromEntries(
      completedCounts
        .filter((row) => row.status)
        .map((row) => [row.status, Number(row.total)]),
    ),
    pendingEvents: Number(pendingEvents[0]?.total ?? 0),
  };
}

export async function getSimulatorOverview() {
  const [state, summary] = await Promise.all([
    ensureSimulatorState(),
    getSimulatorSummary(),
  ]);

  return {
    state: {
      lifecycleState: state.lifecycleState,
      virtualCurrentTimeMs: state.virtualCurrentTimeMs,
      lastRealTickAt: state.lastRealTickAt,
      speedMultiplier: state.speedMultiplier,
      creationIntervalSeconds: state.creationIntervalSeconds,
      maxActiveShipments: state.maxActiveShipments,
      outcomeProbabilities: state.outcomeProbabilities,
      webhookFailureProbability: state.webhookFailureProbability,
      retryPolicy: state.retryPolicy,
      createdShipmentCount: state.createdShipmentCount,
      lastResetAt: state.lastResetAt,
    },
    summary,
  };
}

export async function listSimulatorActiveShipments() {
  const baseRows = await db
    .select({
      shipmentId: shipments.id,
      reference: shipments.reference,
      currentStatus: shipments.currentStatus,
      priority: shipments.priority,
      senderCity: shipments.senderCity,
      receiverCity: shipments.receiverCity,
      partnerName: partners.name,
      updatedAt: shipments.updatedAt,
      runtimeState: simulatorShipments.simulatorStatus,
      plannedTerminalStatus: simulatorShipments.plannedTerminalStatus,
      nextPlannedAction: simulatorShipments.nextEventType,
      nextEventAtVirtualMs: simulatorShipments.nextEventAtVirtualMs,
      latestFailureReason: simulatorShipments.latestFailureReason,
      requiresManualIntervention:
        simulatorShipments.requiresManualIntervention,
      latestWebhookEventId: simulatorShipments.latestWebhookEventId,
      latestFailedJobRunId: simulatorShipments.latestFailedJobRunId,
    })
    .from(simulatorShipments)
    .innerJoin(shipments, eq(simulatorShipments.shipmentId, shipments.id))
    .innerJoin(partners, eq(shipments.carrierPartnerId, partners.id))
    .where(
      inArray(simulatorShipments.simulatorStatus, [...ACTIVE_RUNTIME_STATES]),
    )
    .orderBy(desc(shipments.updatedAt));

  const shipmentIds = baseRows.map((row) => row.shipmentId);
  const failedJobIds = baseRows
    .map((row) => row.latestFailedJobRunId)
    .filter((value): value is string => Boolean(value));
  const webhookIds = baseRows
    .map((row) => row.latestWebhookEventId)
    .filter((value): value is string => Boolean(value));

  const [exceptionRows, failedJobsRows, webhookRows] = await Promise.all([
    shipmentIds.length === 0
      ? Promise.resolve([] as Array<{
          id: string;
          shipmentId: string;
          type: string;
          title: string;
          description: string;
        }>)
      : db
          .select({
            id: shipmentExceptions.id,
            shipmentId: shipmentExceptions.shipmentId,
            type: shipmentExceptions.type,
            title: shipmentExceptions.title,
            description: shipmentExceptions.description,
          })
          .from(shipmentExceptions)
          .where(
            and(
              inArray(shipmentExceptions.shipmentId, shipmentIds),
              eq(shipmentExceptions.status, "open"),
            ),
          ),
    failedJobIds.length === 0
      ? Promise.resolve([] as Array<typeof jobRuns.$inferSelect>)
      : db
          .select()
          .from(jobRuns)
          .where(inArray(jobRuns.id, failedJobIds)),
    webhookIds.length === 0
      ? Promise.resolve([] as Array<typeof webhookEvents.$inferSelect>)
      : db
          .select()
          .from(webhookEvents)
          .where(inArray(webhookEvents.id, webhookIds)),
  ]);

  const exceptionsByShipment = new Map<
    string,
    Array<{
      id: string;
      type: string;
      title: string;
      description: string;
    }>
  >();

  for (const row of exceptionRows) {
    const current = exceptionsByShipment.get(row.shipmentId) ?? [];
    current.push({
      id: row.id,
      type: row.type,
      title: row.title,
      description: row.description,
    });
    exceptionsByShipment.set(row.shipmentId, current);
  }

  const failedJobById = new Map(
    failedJobsRows.map((row) => [
      row.id,
      {
        id: row.id,
        queueName: row.queueName,
        jobName: row.jobName,
        attemptNumber: row.attemptNumber,
        failureReason: row.failureReason,
        status: row.status,
        executedAt: row.executedAt,
        finishedAt: row.finishedAt,
        webhookEventId: row.webhookEventId,
      },
    ]),
  );

  const webhookById = new Map(
    webhookRows.map((row) => [
      row.id,
      {
        id: row.id,
        eventType: row.eventType,
        status: row.status,
        failureReason: row.failureReason,
        processedAt: row.processedAt,
        receivedAt: row.receivedAt,
      },
    ]),
  );

  return baseRows.map((row) => ({
    ...row,
    openExceptions: exceptionsByShipment.get(row.shipmentId) ?? [],
    latestFailedJob: row.latestFailedJobRunId
      ? failedJobById.get(row.latestFailedJobRunId) ?? null
      : null,
    latestWebhookEvent: row.latestWebhookEventId
      ? webhookById.get(row.latestWebhookEventId) ?? null
      : null,
  }));
}

export async function listSimulatorEvents(limit = 40) {
  const rows = await db
    .select()
    .from(simulatorActivityLog)
    .orderBy(desc(simulatorActivityLog.createdAt))
    .limit(limit);

  return rows;
}

async function setLifecycleState(
  lifecycleState: SimulatorLifecycleState,
  resetTickReference = false,
) {
  const state = await ensureSimulatorState();
  const now = new Date();
  const [updated] = await db
    .update(simulatorState)
    .set({
      lifecycleState,
      lastRealTickAt:
        lifecycleState === "running"
          ? now
          : resetTickReference
            ? null
            : state.lastRealTickAt,
      updatedAt: now,
    })
    .where(eq(simulatorState.id, SIMULATOR_SINGLETON_ID))
    .returning();

  await recordSimulatorActivity({
    eventType: `simulator_${lifecycleState}`,
    description: `Simulator changed state to ${lifecycleState}.`,
    virtualTimestampMs: state.virtualCurrentTimeMs,
  });

  return updated ?? state;
}

export async function startSimulator() {
  const state = await setLifecycleState("running", true);
  await ensurePendingCreateEvent(state);
  return getSimulatorOverview();
}

export async function pauseSimulator() {
  await setLifecycleState("paused", false);
  return getSimulatorOverview();
}

export async function updateSimulatorConfig(patch: SimulatorConfigPatch) {
  const state = await ensureSimulatorState();
  const normalized = normalizeConfigPatch(state, patch);
  const now = new Date();

  await db
    .update(simulatorState)
    .set({
      speedMultiplier: normalized.speedMultiplier,
      creationIntervalSeconds: normalized.creationIntervalSeconds,
      maxActiveShipments: normalized.maxActiveShipments,
      outcomeProbabilities: normalized.outcomeProbabilities,
      webhookFailureProbability: normalized.webhookFailureProbability,
      retryPolicy: normalized.retryPolicy,
      updatedAt: now,
    })
    .where(eq(simulatorState.id, SIMULATOR_SINGLETON_ID));

  await recordSimulatorActivity({
    eventType: "config_updated",
    description: "Simulator configuration was updated.",
    virtualTimestampMs: state.virtualCurrentTimeMs,
    metadata: normalized as unknown as Record<string, unknown>,
  });

  return getSimulatorOverview();
}

export async function resetSimulator() {
  await resetOperationalRuntime();
  await createInitialSimulatorState(db, "idle");
  await recordSimulatorActivity({
    eventType: "reset",
    description: "Simulator reset the operational runtime back to zero.",
    virtualTimestampMs: 0,
  });
  return getSimulatorOverview();
}

export async function handleSimulatorWebhookProcessed(params: {
  shipmentId: string;
  webhookEventId: string;
  processedStatus: ShipmentStatus;
  exceptionOpened: boolean;
}) {
  const runtime = await getRuntimeByShipmentId(params.shipmentId);
  if (!runtime || runtime.simulatorStatus === "completed") {
    return;
  }

  const state = await ensureSimulatorState();
  const shipment = await getShipmentRecord(params.shipmentId);
  if (!shipment) {
    return;
  }

  await db
    .update(simulatorShipments)
    .set({
      simulatorStatus:
        params.processedStatus === "delayed" ||
        params.processedStatus === "delivery_failed"
          ? "blocked_exception"
          : isTerminalStatus(params.processedStatus)
            ? "completed"
            : "active",
      completionStatus: isTerminalStatus(params.processedStatus)
        ? params.processedStatus
        : null,
      latestWebhookEventId: params.webhookEventId,
      latestFailedJobRunId: null,
      latestFailureReason:
        params.processedStatus === "delayed" ||
        params.processedStatus === "delivery_failed"
          ? "Waiting for an operator to resolve the shipment exception."
          : null,
      requiresManualIntervention:
        params.processedStatus === "delayed" ||
        params.processedStatus === "delivery_failed",
      updatedAt: new Date(),
    })
    .where(eq(simulatorShipments.shipmentId, params.shipmentId));

  await recordSimulatorActivity({
    eventType: "webhook_processed",
    description: `${shipment.reference} processed ${params.processedStatus}.`,
    shipmentId: shipment.id,
    shipmentReference: shipment.reference,
    virtualTimestampMs: state.virtualCurrentTimeMs,
    metadata: {
      status: params.processedStatus,
      webhookEventId: params.webhookEventId,
      exceptionOpened: params.exceptionOpened,
    },
  });

  if (isTerminalStatus(params.processedStatus)) {
    await cancelPendingEventsForShipment(params.shipmentId);
    return;
  }

  await scheduleNextStepForShipment({
    shipmentId: shipment.id,
    currentStatus: params.processedStatus,
    baseVirtualTimeMs: state.virtualCurrentTimeMs,
    state,
  });
}

export async function handleSimulatorWebhookFailure(params: {
  shipmentId: string;
  webhookEventId: string;
  jobRunId: string | null;
  attemptNumber: number;
  maxAttempts: number;
  failureReason: string;
}) {
  const runtime = await getRuntimeByShipmentId(params.shipmentId);
  if (!runtime || runtime.simulatorStatus === "completed") {
    return;
  }

  const shipment = await getShipmentRecord(params.shipmentId);
  const state = await ensureSimulatorState();

  if (params.attemptNumber < params.maxAttempts) {
    await recordSimulatorActivity({
      eventType: "webhook_retry_pending",
      description: shipment
        ? `${shipment.reference} failed webhook attempt ${params.attemptNumber} and will retry.`
        : "A simulator webhook attempt failed and will retry.",
      severity: "warning",
      shipmentId: shipment?.id ?? params.shipmentId,
      shipmentReference: shipment?.reference ?? null,
      virtualTimestampMs: state.virtualCurrentTimeMs,
      metadata: {
        webhookEventId: params.webhookEventId,
        attemptNumber: params.attemptNumber,
        maxAttempts: params.maxAttempts,
      },
    });
    return;
  }

  await cancelPendingEventsForShipment(params.shipmentId);

  await db
    .update(simulatorShipments)
    .set({
      simulatorStatus: "blocked_failed_job",
      latestWebhookEventId: params.webhookEventId,
      latestFailedJobRunId: params.jobRunId,
      latestFailureReason: params.failureReason,
      requiresManualIntervention: true,
      updatedAt: new Date(),
    })
    .where(eq(simulatorShipments.shipmentId, params.shipmentId));

  await recordSimulatorActivity({
    eventType: "webhook_failed",
    description: shipment
      ? `${shipment.reference} exhausted webhook retries and needs requeue.`
      : "A simulator webhook exhausted retries and needs requeue.",
    severity: "error",
    shipmentId: shipment?.id ?? params.shipmentId,
    shipmentReference: shipment?.reference ?? null,
    virtualTimestampMs: state.virtualCurrentTimeMs,
    metadata: {
      webhookEventId: params.webhookEventId,
      jobRunId: params.jobRunId,
      attemptNumber: params.attemptNumber,
      maxAttempts: params.maxAttempts,
      failureReason: params.failureReason,
    },
  });
}

export async function handleSimulatorManualRequeueRequested(webhookEventId: string) {
  const rows = await db
    .select({
      webhookEventId: webhookEvents.id,
      shipmentId: webhookEvents.shipmentId,
      reference: shipments.reference,
    })
    .from(webhookEvents)
    .leftJoin(shipments, eq(webhookEvents.shipmentId, shipments.id))
    .where(
      and(
        eq(webhookEvents.id, webhookEventId),
        eq(webhookEvents.isSimulatorEvent, true),
      ),
    )
    .limit(1);

  const row = rows[0];
  if (!row?.shipmentId) {
    return false;
  }

  const state = await ensureSimulatorState();
  await db
    .update(webhookEvents)
    .set({
      status: "received",
      failureReason: null,
    })
    .where(eq(webhookEvents.id, webhookEventId));

  await db
    .update(simulatorShipments)
    .set({
      simulatorStatus: "active",
      latestWebhookEventId: webhookEventId,
      latestFailedJobRunId: null,
      latestFailureReason: "Manual requeue requested. Waiting for worker retry.",
      requiresManualIntervention: false,
      updatedAt: new Date(),
    })
    .where(eq(simulatorShipments.shipmentId, row.shipmentId));

  await recordSimulatorActivity({
    eventType: "webhook_requeued",
    description: `${row.reference ?? row.shipmentId} was manually requeued for webhook processing.`,
    shipmentId: row.shipmentId,
    shipmentReference: row.reference ?? null,
    virtualTimestampMs: state.virtualCurrentTimeMs,
    metadata: {
      webhookEventId,
    },
  });

  return true;
}
