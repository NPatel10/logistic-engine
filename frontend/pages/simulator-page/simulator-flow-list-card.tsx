import { Fragment, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import type { SimulatorActiveShipment, SimulatorOverview } from '@/lib/api'
import { statusLabels } from '@/lib/constants'
import { ExceptionResolutionCard, StatusBadge } from '@/components/forms'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { NativeSelect } from '@/components/ui/native-select'
import { Switch } from '@/components/ui/switch'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { cn } from '@/lib/utils'

import { formatVirtualOffset, simulatorBoardStatuses } from './model'

type BoardStatus = (typeof simulatorBoardStatuses)[number]
type StatusFilter = 'all' | BoardStatus

const terminalStatuses: readonly BoardStatus[] = ['delivered', 'returned', 'cancelled']
const inProgressStatuses: readonly BoardStatus[] = [
  'created',
  'pickup_scheduled',
  'picked_up',
  'in_transit',
  'out_for_delivery',
]
const inProgressStatusSet = new Set<BoardStatus>(inProgressStatuses)

function getStatusTone(status: BoardStatus) {
  if (status === 'delayed' || status === 'delivery_failed') {
    return 'border-amber-200 bg-amber-50 text-amber-950'
  }

  if (terminalStatuses.includes(status)) {
    return 'border-emerald-200 bg-emerald-50 text-emerald-900'
  }

  return 'border-sky-200 bg-sky-50 text-sky-950'
}

function formatActionLabel(action: SimulatorActiveShipment['nextPlannedAction']) {
  return action?.replaceAll('_', ' ') ?? 'Waiting'
}

function isBlockedShipment(shipment: SimulatorActiveShipment) {
  return (
    shipment.runtimeState === 'blocked_exception' ||
    shipment.runtimeState === 'blocked_failed_job'
  )
}

export function SimulatorFlowListCard({
  summary,
  shipmentsByStatus,
  displayVirtualTimeMs,
  canEdit,
  highlightedShipmentIds,
  isRunning,
  onRequeue,
}: {
  summary: SimulatorOverview['summary']
  shipmentsByStatus: Record<BoardStatus, SimulatorActiveShipment[]>
  displayVirtualTimeMs: number
  canEdit: boolean
  highlightedShipmentIds: Record<string, boolean>
  isRunning: boolean
  onRequeue: (webhookEventId: string) => void
}) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [showInProgressOnly, setShowInProgressOnly] = useState(false)

  useEffect(() => {
    if (
      showInProgressOnly &&
      statusFilter !== 'all' &&
      !inProgressStatusSet.has(statusFilter)
    ) {
      setStatusFilter('all')
    }
  }, [showInProgressOnly, statusFilter])

  const visibleStatuses = simulatorBoardStatuses.filter((status) => {
    if (showInProgressOnly && !inProgressStatusSet.has(status)) {
      return false
    }

    if (statusFilter !== 'all' && status !== statusFilter) {
      return false
    }

    return true
  })

  const filteredShipments = visibleStatuses.flatMap((status) => shipmentsByStatus[status])
  const totalLiveShipments = simulatorBoardStatuses.reduce(
    (count, status) => count + shipmentsByStatus[status].length,
    0,
  )

  return (
    <Card className="border border-white/10 bg-white/90 shadow-xl shadow-black/5">
      <CardHeader className="gap-4">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
          <div className="space-y-2">
            <CardTitle>Flow List</CardTitle>
            <CardDescription className="max-w-2xl">
              Live shipments are ordered into a single operational list. Filter by status or
              focus on in-progress work without leaving completed totals behind.
            </CardDescription>
          </div>

          <div className="grid gap-3 rounded-[1.75rem] border border-slate-200 bg-slate-50/90 p-4 xl:min-w-[360px]">
            <label className="grid gap-1 text-sm">
              <span className="font-medium text-slate-900">Status filter</span>
              <NativeSelect
                className="w-full"
                selectClassName="w-full rounded-2xl border-slate-300 bg-white/90"
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}
              >
                <option value="all">All live statuses</option>
                {simulatorBoardStatuses.map((status) => (
                  <option
                    key={status}
                    value={status}
                    disabled={showInProgressOnly && !inProgressStatusSet.has(status)}
                  >
                    {statusLabels[status]}
                  </option>
                ))}
              </NativeSelect>
            </label>

            <label className="flex items-center justify-between gap-4 rounded-2xl border border-white/80 bg-white/90 px-3 py-3">
              <div className="grid gap-0.5">
                <span className="text-sm font-medium text-slate-900">In progress only</span>
                <span className="text-xs text-muted-foreground">
                  Hide delayed, failed, and terminal states from the list.
                </span>
              </div>
              <Switch checked={showInProgressOnly} onCheckedChange={setShowInProgressOnly} />
            </label>
          </div>
        </div>
      </CardHeader>

      <CardContent className="grid gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">{filteredShipments.length} matching live</Badge>
          <Badge variant="outline">{totalLiveShipments} total live</Badge>
          <Badge variant="outline">
            {statusFilter === 'all' ? 'All statuses' : statusLabels[statusFilter]}
          </Badge>
          {showInProgressOnly ? <Badge variant="outline">In-progress only</Badge> : null}
        </div>

        <div className="grid gap-3 rounded-[1.75rem] border border-slate-200 bg-slate-50/70 p-4">
          <div className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">
            Live Status Counts
          </div>
          <div className="flex flex-wrap gap-2">
            {simulatorBoardStatuses.map((status) => (
              <Badge
                key={status}
                variant="outline"
                className={getStatusTone(status)}
              >
                {statusLabels[status]}: {shipmentsByStatus[status].length}
              </Badge>
            ))}
          </div>
        </div>

        <div className="grid gap-3 rounded-[1.75rem] border border-emerald-200 bg-emerald-50/70 p-4">
          <div className="text-xs font-semibold uppercase tracking-[0.24em] text-emerald-800/80">
            Completed Totals
          </div>
          <div className="flex flex-wrap gap-2">
            {terminalStatuses.map((status) => (
              <Badge
                key={status}
                variant="outline"
                className="border-emerald-200 bg-white/70 text-emerald-900"
              >
                {statusLabels[status]}: {Number(summary.completedByStatus[status] ?? 0)}
              </Badge>
            ))}
          </div>
        </div>

        {filteredShipments.length > 0 ? (
          <div className="overflow-hidden rounded-[1.75rem] border border-slate-200 bg-white/80">
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-50/80 hover:bg-slate-50/80">
                  <TableHead className="px-4">Shipment</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Route</TableHead>
                  <TableHead>Next event</TableHead>
                  <TableHead>Attention</TableHead>
                  <TableHead className="px-4 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredShipments.map((shipment) => {
                  const blocked = isBlockedShipment(shipment)
                  const isHighlighted = Boolean(highlightedShipmentIds[shipment.shipmentId])
                  const failedWebhookEventId = shipment.latestFailedJob?.webhookEventId
                  const hasDetailRow =
                    Boolean(shipment.latestFailureReason) ||
                    Boolean(shipment.latestFailedJob) ||
                    shipment.openExceptions.length > 0

                  return (
                    <Fragment key={shipment.shipmentId}>
                      <TableRow
                        className={cn(
                          'align-top',
                          blocked && 'bg-amber-50/55 hover:bg-amber-50/70',
                          isHighlighted && 'bg-sky-50/70 hover:bg-sky-50/80',
                        )}
                      >
                        <TableCell className="px-4 py-3 whitespace-normal">
                          <div className="grid gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <Link
                                to={`/shipments/${shipment.shipmentId}`}
                                className="font-semibold tracking-[0.12em] text-slate-900 underline-offset-4 hover:underline"
                              >
                                {shipment.reference}
                              </Link>
                              <Badge variant="outline" className="capitalize">
                                {shipment.priority}
                              </Badge>
                              {shipment.plannedTerminalStatus ? (
                                <Badge variant="outline">
                                  Target: {statusLabels[shipment.plannedTerminalStatus]}
                                </Badge>
                              ) : null}
                            </div>
                            <div className="text-xs uppercase tracking-[0.2em] text-slate-500">
                              {shipment.partnerName}
                            </div>
                          </div>
                        </TableCell>

                        <TableCell className="py-3 whitespace-normal">
                          <div className="grid gap-2">
                            <StatusBadge status={shipment.currentStatus} />
                            <Badge variant={blocked ? 'destructive' : 'secondary'}>
                              {shipment.runtimeState.replaceAll('_', ' ')}
                            </Badge>
                          </div>
                        </TableCell>

                        <TableCell className="py-3 whitespace-normal">
                          <div className="grid gap-1 text-sm text-slate-700">
                            <span>
                              {shipment.senderCity} to {shipment.receiverCity}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              Live shipment in simulator queue
                            </span>
                          </div>
                        </TableCell>

                        <TableCell className="py-3 whitespace-normal">
                          <div className="grid gap-1 text-sm text-slate-700">
                            <span className="inline-flex items-center gap-2 font-medium capitalize">
                              <span>{formatActionLabel(shipment.nextPlannedAction)}</span>
                              <span
                                className="simulator-beacon"
                                data-running={isRunning ? 'true' : 'false'}
                              />
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {formatVirtualOffset(
                                shipment.nextEventAtVirtualMs,
                                displayVirtualTimeMs,
                              )}
                            </span>
                          </div>
                        </TableCell>

                        <TableCell className="py-3 whitespace-normal">
                          <div className="grid gap-2">
                            <div className="flex flex-wrap gap-2">
                              {shipment.requiresManualIntervention ? (
                                <Badge variant="destructive">Manual action</Badge>
                              ) : null}
                              {shipment.openExceptions.length > 0 ? (
                                <Badge variant="destructive">
                                  {shipment.openExceptions.length} open exception
                                  {shipment.openExceptions.length > 1 ? 's' : ''}
                                </Badge>
                              ) : null}
                              {shipment.latestFailedJob ? (
                                <Badge variant="destructive">Failed webhook job</Badge>
                              ) : null}
                              {!shipment.requiresManualIntervention &&
                              shipment.openExceptions.length === 0 &&
                              !shipment.latestFailedJob ? (
                                <Badge variant="outline">Nominal</Badge>
                              ) : null}
                            </div>
                            {shipment.latestFailureReason ? (
                              <div className="text-xs text-amber-950">
                                {shipment.latestFailureReason}
                              </div>
                            ) : null}
                          </div>
                        </TableCell>

                        <TableCell className="px-4 py-3 whitespace-normal">
                          <div className="flex flex-wrap justify-end gap-2">
                            {failedWebhookEventId ? (
                              <Button
                                size="sm"
                                variant="destructive"
                                disabled={!canEdit}
                                onClick={() => onRequeue(failedWebhookEventId)}
                              >
                                Requeue
                              </Button>
                            ) : null}
                            <Button asChild size="sm" variant="outline">
                              <Link to={`/shipments/${shipment.shipmentId}`}>Open</Link>
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>

                      {hasDetailRow ? (
                        <TableRow className="bg-slate-50/60 hover:bg-slate-50/60">
                          <TableCell colSpan={6} className="px-4 py-4 whitespace-normal">
                            <div className="grid gap-4 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
                              <div className="grid gap-3">
                                {shipment.latestFailedJob ? (
                                  <div className="rounded-3xl border border-rose-200 bg-rose-50 px-4 py-4 text-sm text-rose-950">
                                    <div className="font-medium">Failed webhook job</div>
                                    <div className="mt-1">
                                      {shipment.latestFailedJob.failureReason ?? 'Worker failure.'}
                                    </div>
                                    <div className="mt-2 text-xs">
                                      Attempt {shipment.latestFailedJob.attemptNumber} on{' '}
                                      {shipment.latestFailedJob.queueName}
                                    </div>
                                  </div>
                                ) : null}

                                {shipment.latestFailureReason && !shipment.latestFailedJob ? (
                                  <div className="rounded-3xl border border-amber-200 bg-amber-50 px-4 py-4 text-sm text-amber-950">
                                    <div className="font-medium">Latest failure reason</div>
                                    <div className="mt-1">{shipment.latestFailureReason}</div>
                                  </div>
                                ) : null}
                              </div>

                              {shipment.openExceptions.length > 0 ? (
                                <div className="grid gap-3">
                                  {shipment.openExceptions.map((exception) => (
                                    <ExceptionResolutionCard
                                      key={exception.id}
                                      exception={{
                                        id: exception.id,
                                        shipmentId: shipment.shipmentId,
                                        type: exception.type,
                                        status: 'open',
                                        title: exception.title,
                                        description: exception.description,
                                        openedFromStatus: shipment.currentStatus,
                                        resolutionAction: null,
                                        resolutionNotes: null,
                                        createdAt: shipment.updatedAt,
                                        resolvedAt: null,
                                      }}
                                      shipmentId={shipment.shipmentId}
                                      disabled={!canEdit}
                                    />
                                  ))}
                                </div>
                              ) : null}
                            </div>
                          </TableCell>
                        </TableRow>
                      ) : null}
                    </Fragment>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        ) : (
          <div className="rounded-[1.75rem] border border-dashed border-slate-300 bg-slate-50/70 px-4 py-10 text-center text-sm text-muted-foreground">
            No live shipments match the current filters.
          </div>
        )}
      </CardContent>
    </Card>
  )
}
