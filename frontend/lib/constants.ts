export const shipmentStatuses = [
  'created',
  'pickup_scheduled',
  'picked_up',
  'in_transit',
  'out_for_delivery',
  'delivered',
  'delayed',
  'delivery_failed',
  'returned',
  'cancelled',
] as const

export type ShipmentStatus = (typeof shipmentStatuses)[number]

export const shipmentPriorities = ['standard', 'express'] as const
export type ShipmentPriority = (typeof shipmentPriorities)[number]

export const resolutionActions = [
  'reschedule',
  'retry_delivery',
  'cancel_shipment',
] as const
export type ResolutionAction = (typeof resolutionActions)[number]

export const roleKeys = ['operations_manager', 'support_coordinator'] as const
export type RoleKey = (typeof roleKeys)[number]

export const timelineKinds = [
  'all',
  'status_transition',
  'exception',
  'partner_webhook',
  'job_run',
] as const
export type TimelineKindFilter = (typeof timelineKinds)[number]

export const statusLabels: Record<ShipmentStatus, string> = {
  created: 'Created',
  pickup_scheduled: 'Pickup Scheduled',
  picked_up: 'Picked Up',
  in_transit: 'In Transit',
  out_for_delivery: 'Out for Delivery',
  delivered: 'Delivered',
  delayed: 'Delayed',
  delivery_failed: 'Delivery Failed',
  returned: 'Returned',
  cancelled: 'Cancelled',
}

export const resolutionLabels: Record<ResolutionAction, string> = {
  reschedule: 'Reschedule',
  retry_delivery: 'Retry Delivery',
  cancel_shipment: 'Cancel Shipment',
}

export const roleLabels: Record<RoleKey, string> = {
  operations_manager: 'Operations Manager',
  support_coordinator: 'Support Coordinator',
}

export const demoEmailsByRole: Record<RoleKey, string> = {
  operations_manager: 'ops.manager@demo.local',
  support_coordinator: 'support.coordinator@demo.local',
}
