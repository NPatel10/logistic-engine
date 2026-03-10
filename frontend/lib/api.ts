import type { QueryClient } from '@tanstack/react-query'

import {
  demoEmailsByRole,
  type ResolutionAction,
  type RoleKey,
  type ShipmentPriority,
  type ShipmentStatus,
} from '@/lib/constants'
import { uiStore } from '@/store/ui-store'

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? '/api'

type RequestOptions = RequestInit & {
  roleOverride?: RoleKey
}

async function request<TResponse>(
  path: string,
  options: RequestOptions = {},
): Promise<TResponse> {
  const role = options.roleOverride ?? uiStore.state.demoRole
  const headers = new Headers(options.headers)
  headers.set('x-demo-role', role)
  headers.set('x-demo-user-email', demoEmailsByRole[role])

  if (
    options.body !== undefined &&
    !(options.body instanceof FormData) &&
    !headers.has('content-type')
  ) {
    headers.set('content-type', 'application/json')
  }

  const response = await fetch(`${apiBaseUrl}${path}`, {
    ...options,
    headers,
  })

  if (!response.ok) {
    const errorPayload = (await response.json().catch(() => null)) as
      | { message?: string }
      | null
    throw new Error(errorPayload?.message ?? 'Request failed.')
  }

  if (response.status === 204) {
    return undefined as TResponse
  }

  return (await response.json()) as TResponse
}

export type PartnerRecord = {
  id: string
  code: string
  name: string
}

export type RoleRecord = {
  id: string
  key: RoleKey
  name: string
}

export type UserRecord = {
  id: string
  name: string
  email: string
  roleKey: RoleKey
  roleName: string
}

export type CurrentUserResponse = {
  user: UserRecord
}

export type MetadataResponse = {
  partners: PartnerRecord[]
  roles: RoleRecord[]
  users: UserRecord[]
  shipmentStatuses: ShipmentStatus[]
  exceptionTypes: string[]
  resolutionActions: ResolutionAction[]
  roleKeys: RoleKey[]
}

export type DashboardSummary = {
  totalShipments: number
  openExceptions: number
  failedJobs: number
  partners: number
  shipmentsByStatus: Partial<Record<ShipmentStatus, number>>
}

export type ShipmentExceptionRecord = {
  id: string
  shipmentId: string
  type: string
  status: 'open' | 'resolved'
  title: string
  description: string
  openedFromStatus: ShipmentStatus
  resolutionAction: ResolutionAction | null
  resolutionNotes: string | null
  createdAt: string
  resolvedAt: string | null
}

export type ShipmentListItem = {
  id: string
  reference: string
  currentStatus: ShipmentStatus
  priority: ShipmentPriority
  senderName: string
  senderCity: string
  receiverName: string
  receiverCity: string
  slaHours: number
  packageCount: number
  packageWeightKg: number
  createdAt: string
  updatedAt: string
  partnerCode: string
  partnerName: string
  createdByName: string
  statusLabel: string
  openExceptions: Array<{
    id: string
    type: string
    title: string
  }>
  hasOpenException: boolean
}

export type ShipmentDetail = {
  id: string
  reference: string
  currentStatus: ShipmentStatus
  priority: ShipmentPriority
  senderName: string
  senderCity: string
  receiverName: string
  receiverCity: string
  slaHours: number
  packageCount: number
  packageWeightKg: number
  metadata: Record<string, unknown>
  createdAt: string
  updatedAt: string
  partnerId: string
  partnerCode: string
  partnerName: string
  createdByName: string
  createdByEmail: string
  statusLabel: string
  availableUserTransitions: ShipmentStatus[]
  exceptions: ShipmentExceptionRecord[]
}

export type TimelineItem = {
  id: string
  type: 'status_transition' | 'exception' | 'partner_webhook' | 'job_run'
  timestamp: string
  source: string
  title: string
  description: string
  actor: string
  metadata: Record<string, unknown>
}

export type ShipmentTimelineResponse = {
  shipment: ShipmentDetail
  timeline: TimelineItem[]
}

export type ExceptionListItem = {
  id: string
  shipmentId: string
  type: string
  status: 'open' | 'resolved'
  title: string
  description: string
  openedFromStatus: ShipmentStatus
  resolutionAction: ResolutionAction | null
  resolutionNotes: string | null
  createdAt: string
  resolvedAt: string | null
  shipmentReference: string
  shipmentStatus: ShipmentStatus
  partnerName: string
}

export type FailedJobRun = {
  id: string
  queueName: string
  jobName: string
  jobId: string
  shipmentId: string | null
  webhookEventId: string | null
  status: string
  attemptNumber: number
  failureReason: string | null
  executedAt: string
  finishedAt: string | null
  payload: Record<string, unknown>
}

export type CreateShipmentInput = {
  reference?: string
  partnerCode: string
  senderName: string
  senderCity: string
  receiverName: string
  receiverCity: string
  slaHours: number
  packageCount: number
  packageWeightKg: number
  priority: ShipmentPriority
  metadata?: Record<string, unknown>
}

export type UpdateShipmentInput = Partial<Omit<CreateShipmentInput, 'reference'>>

export type TransitionShipmentInput = {
  nextStatus: ShipmentStatus
  reason: string
}

export type ResolveExceptionInput = {
  action: ResolutionAction
  notes?: string
}

export type WebhookSimulatorInput = {
  eventId: string
  shipmentId?: string
  shipmentReference?: string
  status: ShipmentStatus
  reason?: string
  metadata?: Record<string, unknown>
}

export type SimulatorLifecycleState =
  | 'idle'
  | 'running'
  | 'paused'
  | 'stopped'

export type SimulatorRuntimeState =
  | 'active'
  | 'blocked_exception'
  | 'blocked_failed_job'
  | 'completed'

export type SimulatorEventType =
  | 'create_shipment'
  | 'emit_pickup_scheduled'
  | 'emit_partner_webhook'

export type SimulatorBackoffStrategy = 'fixed' | 'exponential'

export type SimulatorOutcomeProbabilities = {
  delivered: number
  delayed: number
  delivery_failed: number
  returned: number
}

export type SimulatorRetryPolicy = {
  attempts: number
  baseDelayMs: number
  backoffStrategy: SimulatorBackoffStrategy
}

export type SimulatorOverview = {
  state: {
    lifecycleState: SimulatorLifecycleState
    virtualCurrentTimeMs: number
    lastRealTickAt: string | null
    speedMultiplier: number
    creationIntervalSeconds: number
    maxActiveShipments: number
    outcomeProbabilities: SimulatorOutcomeProbabilities
    webhookFailureProbability: number
    retryPolicy: SimulatorRetryPolicy
    createdShipmentCount: number
    lastResetAt: string
  }
  summary: {
    activeByStatus: Partial<Record<ShipmentStatus, number>>
    activeTotal: number
    blockedTotal: number
    openExceptions: number
    failedJobs: number
    manualInterventionRequired: number
    completedTotal: number
    completedByStatus: Partial<Record<ShipmentStatus, number>>
    pendingEvents: number
  }
}

export type SimulatorActiveShipment = {
  shipmentId: string
  reference: string
  currentStatus: ShipmentStatus
  priority: ShipmentPriority
  senderCity: string
  receiverCity: string
  partnerName: string
  updatedAt: string
  runtimeState: SimulatorRuntimeState
  plannedTerminalStatus: ShipmentStatus | null
  nextPlannedAction: SimulatorEventType | null
  nextEventAtVirtualMs: number | null
  latestFailureReason: string | null
  requiresManualIntervention: boolean
  latestWebhookEventId: string | null
  latestFailedJobRunId: string | null
  openExceptions: Array<{
    id: string
    type: string
    title: string
    description: string
  }>
  latestFailedJob: {
    id: string
    queueName: string
    jobName: string
    attemptNumber: number
    failureReason: string | null
    status: string
    executedAt: string
    finishedAt: string | null
    webhookEventId: string | null
  } | null
  latestWebhookEvent: {
    id: string
    eventType: string
    status: string
    failureReason: string | null
    processedAt: string | null
    receivedAt: string
  } | null
}

export type SimulatorActivity = {
  id: string
  severity: 'info' | 'warning' | 'error'
  eventType: string
  shipmentId: string | null
  shipmentReference: string | null
  description: string
  virtualTimestampMs: number | null
  metadata: Record<string, unknown>
  createdAt: string
}

export type SimulatorConfigPatch = Partial<{
  speedMultiplier: number
  creationIntervalSeconds: number
  maxActiveShipments: number
  webhookFailureProbability: number
  outcomeProbabilities: Partial<SimulatorOutcomeProbabilities>
  retryPolicy: Partial<SimulatorRetryPolicy>
}>

export async function getCurrentUser() {
  return request<CurrentUserResponse>('/auth/me')
}

export async function getMetadata() {
  return request<MetadataResponse>('/metadata')
}

export async function getDashboardSummary() {
  return request<DashboardSummary>('/dashboard/summary')
}

export async function getShipments(filters: {
  status?: ShipmentStatus
  partnerCode?: string
  openExceptionOnly?: boolean
}) {
  const params = new URLSearchParams()
  if (filters.status) {
    params.set('status', filters.status)
  }
  if (filters.partnerCode) {
    params.set('partnerCode', filters.partnerCode)
  }
  if (filters.openExceptionOnly) {
    params.set('openExceptionOnly', 'true')
  }
  const query = params.toString()
  return request<ShipmentListItem[]>(`/shipments${query ? `?${query}` : ''}`)
}

export async function createShipmentApi(payload: CreateShipmentInput) {
  return request<ShipmentDetail>('/shipments', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function getShipmentDetailApi(shipmentId: string) {
  return request<ShipmentDetail>(`/shipments/${shipmentId}`)
}

export async function updateShipmentApi(
  shipmentId: string,
  payload: UpdateShipmentInput,
) {
  return request<ShipmentDetail>(`/shipments/${shipmentId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export async function transitionShipmentApi(
  shipmentId: string,
  payload: TransitionShipmentInput,
) {
  return request<ShipmentDetail>(`/shipments/${shipmentId}/transition`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function getShipmentTimelineApi(shipmentId: string) {
  return request<ShipmentTimelineResponse>(`/shipments/${shipmentId}/timeline`)
}

export async function getExceptions(status?: 'open' | 'resolved') {
  const query = status ? `?status=${status}` : ''
  return request<ExceptionListItem[]>(`/exceptions${query}`)
}

export async function resolveExceptionApi(
  exceptionId: string,
  payload: ResolveExceptionInput,
) {
  return request<{ exceptionId: string; followUpScheduled: boolean; shipment: ShipmentDetail }>(
    `/exceptions/${exceptionId}/resolve`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  )
}

export async function simulateWebhookApi(
  partnerCode: string,
  payload: WebhookSimulatorInput,
) {
  return request<{ duplicate: boolean; webhookEventId: string; status: string }>(
    `/webhooks/carriers/${partnerCode}`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  )
}

export async function getFailedJobs() {
  return request<FailedJobRun[]>('/jobs/failed')
}

export async function requeueWebhookApi(webhookEventId: string) {
  return request<{ ok: boolean; webhookEventId: string }>(
    `/jobs/webhooks/${webhookEventId}/requeue`,
    {
      method: 'POST',
    },
  )
}

export async function getSimulatorOverviewApi() {
  return request<SimulatorOverview>('/simulator')
}

export async function getSimulatorShipmentsApi() {
  return request<SimulatorActiveShipment[]>('/simulator/shipments')
}

export async function getSimulatorSummaryApi() {
  return request<SimulatorOverview['summary']>('/simulator/summary')
}

export async function getSimulatorEventsApi(limit = 40) {
  return request<SimulatorActivity[]>(`/simulator/events?limit=${limit}`)
}

async function controlSimulatorApi(
  action: 'start' | 'pause' | 'reset',
) {
  return request<SimulatorOverview>(`/simulator/${action}`, {
    method: 'POST',
  })
}

export async function startSimulatorApi() {
  return controlSimulatorApi('start')
}

export async function pauseSimulatorApi() {
  return controlSimulatorApi('pause')
}

export async function resetSimulatorApi() {
  return controlSimulatorApi('reset')
}

export async function updateSimulatorConfigApi(payload: SimulatorConfigPatch) {
  return request<SimulatorOverview>('/simulator/config', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export async function invalidateOperationalQueries(
  queryClient: QueryClient,
  shipmentId?: string,
) {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ['dashboard', 'summary'] }),
    queryClient.invalidateQueries({ queryKey: ['shipments'] }),
    queryClient.invalidateQueries({ queryKey: ['exceptions'] }),
    queryClient.invalidateQueries({ queryKey: ['jobs', 'failed'] }),
    queryClient.invalidateQueries({ queryKey: ['metadata'] }),
    queryClient.invalidateQueries({ queryKey: ['simulator', 'overview'] }),
    queryClient.invalidateQueries({ queryKey: ['simulator', 'shipments'] }),
    queryClient.invalidateQueries({ queryKey: ['simulator', 'summary'] }),
    queryClient.invalidateQueries({ queryKey: ['simulator', 'events'] }),
    shipmentId
      ? queryClient.invalidateQueries({
          queryKey: ['shipments', 'detail', shipmentId],
        })
      : Promise.resolve(),
    shipmentId
      ? queryClient.invalidateQueries({
          queryKey: ['shipments', 'timeline', shipmentId],
        })
      : Promise.resolve(),
  ])
}
