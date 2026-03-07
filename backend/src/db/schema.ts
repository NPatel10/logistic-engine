import {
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
  SHIPMENT_PRIORITIES,
  SHIPMENT_STATUSES,
  WEBHOOK_EVENT_STATUSES,
} from "@/domain/constants";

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
  (table) => ({
    keyIndex: uniqueIndex("roles_key_idx").on(table.key),
  }),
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
  (table) => ({
    emailIndex: uniqueIndex("users_email_idx").on(table.email),
    roleIndex: index("users_role_id_idx").on(table.roleId),
  }),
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
  (table) => ({
    codeIndex: uniqueIndex("partners_code_idx").on(table.code),
  }),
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
  (table) => ({
    referenceIndex: uniqueIndex("shipments_reference_idx").on(table.reference),
    statusIndex: index("shipments_status_idx").on(table.currentStatus),
    partnerIndex: index("shipments_partner_idx").on(table.carrierPartnerId),
    createdAtIndex: index("shipments_created_at_idx").on(table.createdAt),
  }),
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
  (table) => ({
    shipmentIndex: index("shipment_status_history_shipment_idx").on(
      table.shipmentId,
    ),
    createdAtIndex: index("shipment_status_history_created_at_idx").on(
      table.createdAt,
    ),
    webhookIndex: index("shipment_status_history_webhook_idx").on(
      table.webhookEventId,
    ),
  }),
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
  (table) => ({
    shipmentIndex: index("shipment_exceptions_shipment_idx").on(table.shipmentId),
    statusIndex: index("shipment_exceptions_status_idx").on(table.status),
    typeIndex: index("shipment_exceptions_type_idx").on(table.type),
  }),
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
    failureReason: text("failure_reason"),
    receivedAt: timestamp("received_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    processedAt: timestamp("processed_at", { withTimezone: true }),
  },
  (table) => ({
    idempotencyIndex: uniqueIndex("webhook_events_idempotency_idx").on(
      table.idempotencyKey,
    ),
    shipmentIndex: index("webhook_events_shipment_idx").on(table.shipmentId),
    statusIndex: index("webhook_events_status_idx").on(table.status),
    partnerEventIndex: index("webhook_events_partner_event_idx").on(
      table.partnerId,
      table.externalEventId,
    ),
  }),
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
  (table) => ({
    queueIndex: index("job_runs_queue_idx").on(table.queueName),
    statusIndex: index("job_runs_status_idx").on(table.status),
    shipmentIndex: index("job_runs_shipment_idx").on(table.shipmentId),
    webhookIndex: index("job_runs_webhook_idx").on(table.webhookEventId),
  }),
);
