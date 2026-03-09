import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import {
  EVENT_SOURCE_TYPES,
  EXCEPTION_STATUSES,
  EXCEPTION_TYPES,
  JOB_RUN_STATUSES,
  RESOLUTION_ACTIONS,
  ROLE_KEYS,
  SIMULATOR_ACTIVITY_SEVERITIES,
  SIMULATOR_BACKOFF_STRATEGIES,
  SIMULATOR_EVENT_STATUSES,
  SIMULATOR_EVENT_TYPES,
  SIMULATOR_LIFECYCLE_STATES,
  SIMULATOR_SHIPMENT_STATES,
  SHIPMENT_PRIORITIES,
  SHIPMENT_STATUSES,
  WEBHOOK_EVENT_STATUSES,
} from "@/domain/constants";
import type {
  SimulatorConfig,
  SimulatorOutcomeProbabilities,
  SimulatorRetryPolicy,
} from "@/domain/simulator";

export const roleKeyEnum = pgEnum("role_key", ROLE_KEYS);
export const shipmentStatusEnum = pgEnum("shipment_status", SHIPMENT_STATUSES);
export const exceptionTypeEnum = pgEnum("exception_type", EXCEPTION_TYPES);
export const exceptionStatusEnum = pgEnum(
  "exception_status",
  EXCEPTION_STATUSES,
);
export const resolutionActionEnum = pgEnum(
  "resolution_action",
  RESOLUTION_ACTIONS,
);
export const eventSourceTypeEnum = pgEnum(
  "event_source_type",
  EVENT_SOURCE_TYPES,
);
export const webhookEventStatusEnum = pgEnum(
  "webhook_event_status",
  WEBHOOK_EVENT_STATUSES,
);
export const jobRunStatusEnum = pgEnum("job_run_status", JOB_RUN_STATUSES);
export const shipmentPriorityEnum = pgEnum(
  "shipment_priority",
  SHIPMENT_PRIORITIES,
);
export const simulatorLifecycleStateEnum = pgEnum(
  "simulator_lifecycle_state",
  SIMULATOR_LIFECYCLE_STATES,
);
export const simulatorShipmentStateEnum = pgEnum(
  "simulator_shipment_state",
  SIMULATOR_SHIPMENT_STATES,
);
export const simulatorEventTypeEnum = pgEnum(
  "simulator_event_type",
  SIMULATOR_EVENT_TYPES,
);
export const simulatorEventStatusEnum = pgEnum(
  "simulator_event_status",
  SIMULATOR_EVENT_STATUSES,
);
export const simulatorBackoffStrategyEnum = pgEnum(
  "simulator_backoff_strategy",
  SIMULATOR_BACKOFF_STRATEGIES,
);
export const simulatorActivitySeverityEnum = pgEnum(
  "simulator_activity_severity",
  SIMULATOR_ACTIVITY_SEVERITIES,
);

export const roles = pgTable(
  "roles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    key: roleKeyEnum("key").notNull().unique(),
    name: text("name").notNull(),
    description: text("description"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [uniqueIndex("roles_key_idx").on(table.key)],
);

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    roleId: uuid("role_id")
      .notNull()
      .references(() => roles.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("users_email_idx").on(table.email),
    index("users_role_id_idx").on(table.roleId),
  ],
);

export const partners = pgTable(
  "partners",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    code: text("code").notNull().unique(),
    name: text("name").notNull(),
    webhookSecret: text("webhook_secret"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [uniqueIndex("partners_code_idx").on(table.code)],
);

export const shipments = pgTable(
  "shipments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    reference: text("reference").notNull().unique(),
    carrierPartnerId: uuid("carrier_partner_id")
      .notNull()
      .references(() => partners.id, { onDelete: "restrict" }),
    createdByUserId: uuid("created_by_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    currentStatus: shipmentStatusEnum("current_status")
      .notNull()
      .default("created"),
    priority: shipmentPriorityEnum("priority").notNull().default("standard"),
    senderName: text("sender_name").notNull(),
    senderCity: text("sender_city").notNull(),
    receiverName: text("receiver_name").notNull(),
    receiverCity: text("receiver_city").notNull(),
    slaHours: integer("sla_hours").notNull(),
    packageCount: integer("package_count").notNull(),
    packageWeightKg: integer("package_weight_kg").notNull(),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("shipments_reference_idx").on(table.reference),
    index("shipments_status_idx").on(table.currentStatus),
    index("shipments_partner_idx").on(table.carrierPartnerId),
    index("shipments_created_at_idx").on(table.createdAt),
  ],
);

export const shipmentStatusHistory = pgTable(
  "shipment_status_history",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    shipmentId: uuid("shipment_id")
      .notNull()
      .references(() => shipments.id, { onDelete: "cascade" }),
    fromStatus: shipmentStatusEnum("from_status"),
    toStatus: shipmentStatusEnum("to_status").notNull(),
    sourceType: eventSourceTypeEnum("source_type").notNull(),
    reason: text("reason").notNull(),
    actedByUserId: uuid("acted_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    webhookEventId: uuid("webhook_event_id"),
    jobRunId: uuid("job_run_id"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("shipment_status_history_shipment_idx").on(table.shipmentId),
    index("shipment_status_history_created_at_idx").on(table.createdAt),
    index("shipment_status_history_webhook_idx").on(table.webhookEventId),
  ],
);

export const shipmentExceptions = pgTable(
  "shipment_exceptions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    shipmentId: uuid("shipment_id")
      .notNull()
      .references(() => shipments.id, { onDelete: "cascade" }),
    type: exceptionTypeEnum("type").notNull(),
    status: exceptionStatusEnum("status").notNull().default("open"),
    title: text("title").notNull(),
    description: text("description").notNull(),
    openedFromStatus: shipmentStatusEnum("opened_from_status").notNull(),
    resolutionAction: resolutionActionEnum("resolution_action"),
    resolutionNotes: text("resolution_notes"),
    resolvedByUserId: uuid("resolved_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("shipment_exceptions_shipment_idx").on(table.shipmentId),
    index("shipment_exceptions_status_idx").on(table.status),
    index("shipment_exceptions_type_idx").on(table.type),
  ],
);

export const webhookEvents = pgTable(
  "webhook_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    partnerId: uuid("partner_id")
      .notNull()
      .references(() => partners.id, { onDelete: "restrict" }),
    shipmentId: uuid("shipment_id").references(() => shipments.id, {
      onDelete: "set null",
    }),
    externalEventId: text("external_event_id").notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    eventType: text("event_type").notNull(),
    status: webhookEventStatusEnum("status").notNull().default("received"),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    isSimulatorEvent: boolean("is_simulator_event").notNull().default(false),
    simulatorContext: jsonb("simulator_context").$type<{
      failureProbability: number;
      virtualOccurredAtMs: number;
      retryPolicy: SimulatorRetryPolicy;
      simulatorEventId?: string | null;
    } | null>(),
    failureReason: text("failure_reason"),
    receivedAt: timestamp("received_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    processedAt: timestamp("processed_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("webhook_events_idempotency_idx").on(table.idempotencyKey),
    index("webhook_events_shipment_idx").on(table.shipmentId),
    index("webhook_events_status_idx").on(table.status),
    index("webhook_events_simulator_idx").on(table.isSimulatorEvent),
    index("webhook_events_partner_event_idx").on(
      table.partnerId,
      table.externalEventId,
    ),
  ],
);

export const jobRuns = pgTable(
  "job_runs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    queueName: text("queue_name").notNull(),
    jobName: text("job_name").notNull(),
    jobId: text("job_id").notNull(),
    shipmentId: uuid("shipment_id").references(() => shipments.id, {
      onDelete: "set null",
    }),
    webhookEventId: uuid("webhook_event_id").references(() => webhookEvents.id, {
      onDelete: "set null",
    }),
    status: jobRunStatusEnum("status").notNull().default("running"),
    attemptNumber: integer("attempt_number").notNull().default(1),
    failureReason: text("failure_reason"),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    executedAt: timestamp("executed_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (table) => [
    index("job_runs_queue_idx").on(table.queueName),
    index("job_runs_status_idx").on(table.status),
    index("job_runs_shipment_idx").on(table.shipmentId),
    index("job_runs_webhook_idx").on(table.webhookEventId),
  ],
);

export const simulatorState = pgTable(
  "simulator_state",
  {
    id: text("id").primaryKey(),
    lifecycleState: simulatorLifecycleStateEnum("lifecycle_state")
      .notNull()
      .default("idle"),
    virtualCurrentTimeMs: bigint("virtual_current_time_ms", { mode: "number" })
      .notNull()
      .default(0),
    lastRealTickAt: timestamp("last_real_tick_at", { withTimezone: true }),
    speedMultiplier: integer("speed_multiplier").notNull().default(30),
    creationIntervalSeconds: integer("creation_interval_seconds")
      .notNull()
      .default(20),
    maxActiveShipments: integer("max_active_shipments").notNull().default(12),
    outcomeProbabilities: jsonb("outcome_probabilities")
      .$type<SimulatorOutcomeProbabilities>()
      .notNull(),
    webhookFailureProbability: integer("webhook_failure_probability")
      .notNull()
      .default(18),
    retryPolicy: jsonb("retry_policy").$type<SimulatorRetryPolicy>().notNull(),
    createdShipmentCount: integer("created_shipment_count").notNull().default(0),
    lastResetAt: timestamp("last_reset_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [index("simulator_state_lifecycle_idx").on(table.lifecycleState)],
);

export const simulatorShipments = pgTable(
  "simulator_shipments",
  {
    shipmentId: uuid("shipment_id")
      .primaryKey()
      .references(() => shipments.id, { onDelete: "cascade" }),
    simulatorStatus: simulatorShipmentStateEnum("simulator_status")
      .notNull()
      .default("active"),
    plannedTerminalStatus: shipmentStatusEnum("planned_terminal_status"),
    completionStatus: shipmentStatusEnum("completion_status"),
    nextEventType: simulatorEventTypeEnum("next_event_type"),
    nextEventAtVirtualMs: bigint("next_event_at_virtual_ms", { mode: "number" }),
    latestFailureReason: text("latest_failure_reason"),
    requiresManualIntervention: boolean("requires_manual_intervention")
      .notNull()
      .default(false),
    latestWebhookEventId: uuid("latest_webhook_event_id"),
    latestFailedJobRunId: uuid("latest_failed_job_run_id"),
    lastExceptionId: uuid("last_exception_id"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("simulator_shipments_status_idx").on(table.simulatorStatus),
    index("simulator_shipments_manual_idx").on(table.requiresManualIntervention),
    index("simulator_shipments_next_event_idx").on(table.nextEventAtVirtualMs),
  ],
);

export const simulatorEvents = pgTable(
  "simulator_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    eventType: simulatorEventTypeEnum("event_type").notNull(),
    shipmentId: uuid("shipment_id").references(() => shipments.id, {
      onDelete: "cascade",
    }),
    scheduledAtVirtualMs: bigint("scheduled_at_virtual_ms", { mode: "number" })
      .notNull(),
    status: simulatorEventStatusEnum("status").notNull().default("pending"),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    configSnapshot: jsonb("config_snapshot").$type<Partial<SimulatorConfig>>().notNull(),
    failureReason: text("failure_reason"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("simulator_events_status_idx").on(table.status),
    index("simulator_events_schedule_idx").on(
      table.status,
      table.scheduledAtVirtualMs,
    ),
    index("simulator_events_shipment_idx").on(table.shipmentId),
  ],
);

export const simulatorActivityLog = pgTable(
  "simulator_activity_log",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    severity: simulatorActivitySeverityEnum("severity").notNull().default("info"),
    eventType: text("event_type").notNull(),
    shipmentId: uuid("shipment_id").references(() => shipments.id, {
      onDelete: "set null",
    }),
    shipmentReference: text("shipment_reference"),
    description: text("description").notNull(),
    virtualTimestampMs: bigint("virtual_timestamp_ms", { mode: "number" }),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("simulator_activity_created_at_idx").on(table.createdAt),
    index("simulator_activity_shipment_idx").on(table.shipmentId),
  ],
);
