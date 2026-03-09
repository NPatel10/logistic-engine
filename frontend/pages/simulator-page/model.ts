import type {
  SimulatorActivity,
  SimulatorActiveShipment,
  SimulatorOverview,
  SimulatorRetryPolicy,
} from '@/lib/api'
import { shipmentStatuses, type ShipmentStatus } from '@/lib/constants'

export type ConfigDraft = {
  speedMultiplier: number
  creationIntervalSeconds: number
  maxActiveShipments: number
  webhookFailureProbability: number
  outcomeProbabilities: SimulatorOverview['state']['outcomeProbabilities']
  retryPolicy: SimulatorRetryPolicy
}

export type ControlAction = 'start' | 'pause' | 'reset'

export const simulatorBoardStatuses = [
  'created',
  'pickup_scheduled',
  'picked_up',
  'in_transit',
  'out_for_delivery',
  'delayed',
  'delivery_failed',
  'delivered',
  'returned',
  'cancelled',
] as const

export const summaryMetricDefinitions = [
  {
    key: 'activeTotal',
    label: 'Active now',
    description: 'Live shipments visible in the flow list.',
  },
  {
    key: 'blockedTotal',
    label: 'Blocked',
    description: 'Delayed, failed, or waiting on manual work.',
  },
  {
    key: 'openExceptions',
    label: 'Open exceptions',
    description: 'Simulator exceptions still unresolved.',
  },
  {
    key: 'failedJobs',
    label: 'Failed jobs',
    description: 'Webhook jobs exhausted retry attempts.',
  },
  {
    key: 'manualInterventionRequired',
    label: 'Manual actions',
    description: 'Shipments currently waiting on people.',
  },
  {
    key: 'completedTotal',
    label: 'Completed',
    description: 'Delivered, returned, or cancelled totals.',
  },
] as const

export type SummaryMetricKey = (typeof summaryMetricDefinitions)[number]['key']

export function isShipmentStatus(value: unknown): value is ShipmentStatus {
  return typeof value === 'string' && shipmentStatuses.includes(value as ShipmentStatus)
}

export function getTransitionStatusFromEvent(event: SimulatorActivity) {
  if (event.eventType === 'shipment_created') {
    return 'created' as ShipmentStatus
  }

  if (event.eventType !== 'status_changed' && event.eventType !== 'webhook_processed') {
    return null
  }

  return isShipmentStatus(event.metadata.status) ? event.metadata.status : null
}

export function createDraftFromState(state: SimulatorOverview['state']): ConfigDraft {
  return {
    speedMultiplier: state.speedMultiplier,
    creationIntervalSeconds: state.creationIntervalSeconds,
    maxActiveShipments: state.maxActiveShipments,
    webhookFailureProbability: state.webhookFailureProbability,
    outcomeProbabilities: state.outcomeProbabilities,
    retryPolicy: state.retryPolicy,
  }
}

export function formatVirtualClock(milliseconds: number) {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000))
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  return [hours, minutes, seconds].map((value) => String(value).padStart(2, '0')).join(':')
}

export function formatVirtualOffset(targetMs: number | null, currentMs: number) {
  if (targetMs === null) {
    return 'Awaiting worker update'
  }

  const deltaSeconds = Math.max(0, Math.floor((targetMs - currentMs) / 1000))
  const minutes = Math.floor(deltaSeconds / 60)
  const seconds = deltaSeconds % 60
  return `T+${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

export function lifecycleTone(lifecycleState: SimulatorOverview['state']['lifecycleState']) {
  if (lifecycleState === 'running') {
    return 'bg-emerald-100 text-emerald-900'
  }
  if (lifecycleState === 'paused') {
    return 'bg-amber-100 text-amber-900'
  }
  if (lifecycleState === 'stopped') {
    return 'bg-slate-200 text-slate-800'
  }
  return 'bg-sky-100 text-sky-900'
}

export function eventTone(severity: 'info' | 'warning' | 'error') {
  if (severity === 'error') {
    return 'border-rose-200 bg-rose-50 text-rose-900'
  }
  if (severity === 'warning') {
    return 'border-amber-200 bg-amber-50 text-amber-950'
  }
  return 'border-sky-200 bg-sky-50 text-slate-900'
}

export function buildSummaryMetrics(summary: SimulatorOverview['summary']) {
  return summaryMetricDefinitions.map((definition) => ({
    ...definition,
    value: Number(summary[definition.key]),
  }))
}

export function buildStatusCountRecord(
  counts: Partial<Record<ShipmentStatus, number>>,
): Record<ShipmentStatus, number> {
  return Object.fromEntries(
    shipmentStatuses.map((status) => [status, Number(counts[status] ?? 0)]),
  ) as Record<ShipmentStatus, number>
}

export function buildShipmentsByStatus(shipments: SimulatorActiveShipment[]) {
  return Object.fromEntries(
    simulatorBoardStatuses.map((status) => [
      status,
      shipments.filter((shipment) => shipment.currentStatus === status),
    ]),
  ) as Record<(typeof simulatorBoardStatuses)[number], SimulatorActiveShipment[]>
}
