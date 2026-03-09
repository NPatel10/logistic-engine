export const ROLE_KEYS = ["operations_manager", "support_coordinator"] as const;
export type RoleKey = (typeof ROLE_KEYS)[number];

export const SHIPMENT_STATUSES = [
  "created",
  "pickup_scheduled",
  "picked_up",
  "in_transit",
  "out_for_delivery",
  "delivered",
  "delayed",
  "delivery_failed",
  "returned",
  "cancelled",
] as const;
export type ShipmentStatus = (typeof SHIPMENT_STATUSES)[number];

export const EXCEPTION_TYPES = [
  "delayed",
  "delivery_failed",
  "address_issue",
] as const;
export type ExceptionType = (typeof EXCEPTION_TYPES)[number];

export const EXCEPTION_STATUSES = ["open", "resolved"] as const;
export type ExceptionStatus = (typeof EXCEPTION_STATUSES)[number];

export const RESOLUTION_ACTIONS = [
  "reschedule",
  "retry_delivery",
  "cancel_shipment",
] as const;
export type ResolutionAction = (typeof RESOLUTION_ACTIONS)[number];

export const EVENT_SOURCE_TYPES = [
  "user",
  "system",
  "partner_webhook",
  "background_worker",
] as const;
export type EventSourceType = (typeof EVENT_SOURCE_TYPES)[number];

export const WEBHOOK_EVENT_STATUSES = [
  "received",
  "processed",
  "failed",
  "duplicate",
] as const;
export type WebhookEventStatus = (typeof WEBHOOK_EVENT_STATUSES)[number];

export const JOB_RUN_STATUSES = [
  "running",
  "completed",
  "failed",
  "requeued",
] as const;
export type JobRunStatus = (typeof JOB_RUN_STATUSES)[number];

export const SHIPMENT_PRIORITIES = ["standard", "express"] as const;
export type ShipmentPriority = (typeof SHIPMENT_PRIORITIES)[number];

export const SIMULATOR_LIFECYCLE_STATES = [
  "idle",
  "running",
  "paused",
  "stopped",
] as const;
export type SimulatorLifecycleState =
  (typeof SIMULATOR_LIFECYCLE_STATES)[number];

export const SIMULATOR_SHIPMENT_STATES = [
  "active",
  "blocked_exception",
  "blocked_failed_job",
  "completed",
] as const;
export type SimulatorShipmentState =
  (typeof SIMULATOR_SHIPMENT_STATES)[number];

export const SIMULATOR_EVENT_TYPES = [
  "create_shipment",
  "emit_pickup_scheduled",
  "emit_partner_webhook",
] as const;
export type SimulatorEventType = (typeof SIMULATOR_EVENT_TYPES)[number];

export const SIMULATOR_EVENT_STATUSES = [
  "pending",
  "processing",
  "completed",
  "cancelled",
  "failed",
] as const;
export type SimulatorEventStatus = (typeof SIMULATOR_EVENT_STATUSES)[number];

export const SIMULATOR_BACKOFF_STRATEGIES = [
  "fixed",
  "exponential",
] as const;
export type SimulatorBackoffStrategy =
  (typeof SIMULATOR_BACKOFF_STRATEGIES)[number];

export const SIMULATOR_ACTIVITY_SEVERITIES = [
  "info",
  "warning",
  "error",
] as const;
export type SimulatorActivitySeverity =
  (typeof SIMULATOR_ACTIVITY_SEVERITIES)[number];

export const TERMINAL_SHIPMENT_STATUSES = [
  "delivered",
  "returned",
  "cancelled",
] as const;
export type TerminalShipmentStatus =
  (typeof TERMINAL_SHIPMENT_STATUSES)[number];

export const SHIPMENT_STATUS_LABELS: Record<ShipmentStatus, string> = {
  created: "Created",
  pickup_scheduled: "Pickup Scheduled",
  picked_up: "Picked Up",
  in_transit: "In Transit",
  out_for_delivery: "Out for Delivery",
  delivered: "Delivered",
  delayed: "Delayed",
  delivery_failed: "Delivery Failed",
  returned: "Returned",
  cancelled: "Cancelled",
};

export const EXCEPTION_TYPE_LABELS: Record<ExceptionType, string> = {
  delayed: "Delay",
  delivery_failed: "Delivery Failure",
  address_issue: "Address Issue",
};

export const RESOLUTION_ACTION_LABELS: Record<ResolutionAction, string> = {
  reschedule: "Reschedule",
  retry_delivery: "Retry Delivery",
  cancel_shipment: "Cancel Shipment",
};

export const ROLE_LABELS: Record<RoleKey, string> = {
  operations_manager: "Operations Manager",
  support_coordinator: "Support Coordinator",
};

export const PARTNER_CODES = ["acme_express", "northstar_freight"] as const;
export type PartnerCode = (typeof PARTNER_CODES)[number];
