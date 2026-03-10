import { Fragment, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import type { SimulatorActiveShipment } from '@/lib/api'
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

function formatActionLabel(action: SimulatorActiveShipment['nextPlannedAction']) {
  return action?.replaceAll('_', ' ') ?? 'Waiting'
}

function isBlockedShipment(shipment: SimulatorActiveShipment) {
  return (
    shipment.runtimeState === 'blocked_exception' ||
    shipment.runtimeState === 'blocked_failed_job'
  )
}

function requiresAttention(shipment: SimulatorActiveShipment) {
  return (
    isBlockedShipment(shipment) ||
    shipment.requiresManualIntervention ||
    shipment.openExceptions.length > 0 ||
    Boolean(shipment.latestFailedJob) ||
    Boolean(shipment.latestFailureReason)
  )
}

function hasExpandableDetails(shipment: SimulatorActiveShipment) {
  return (
    Boolean(shipment.latestFailureReason) ||
    Boolean(shipment.latestFailedJob) ||
    shipment.openExceptions.length > 0
  )
}

export function SimulatorFlowListCard({
  shipmentsByStatus,
  displayVirtualTimeMs,
  canEdit,
  highlightedShipmentIds,
  onRequeue,
}: {
  shipmentsByStatus: Record<BoardStatus, SimulatorActiveShipment[]>
  displayVirtualTimeMs: number
  canEdit: boolean
  highlightedShipmentIds: Record<string, boolean>
  onRequeue: (webhookEventId: string) => void
}) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [showAttentionRequiredOnly, setShowAttentionRequiredOnly] = useState(false)
  const [expandedShipmentId, setExpandedShipmentId] = useState<string | null>(null)

  const visibleStatuses = simulatorBoardStatuses.filter(
    (status) => statusFilter === 'all' || status === statusFilter,
  )
  const filteredShipments = visibleStatuses
    .flatMap((status) => shipmentsByStatus[status])
    .filter((shipment) => !showAttentionRequiredOnly || requiresAttention(shipment))

  useEffect(() => {
    if (
      expandedShipmentId &&
      !filteredShipments.some((shipment) => shipment.shipmentId === expandedShipmentId)
    ) {
      setExpandedShipmentId(null)
    }
  }, [expandedShipmentId, filteredShipments])

  return (
    <Card className="border border-white/10 bg-white/90 shadow-xl shadow-black/5">
      <CardHeader className="flex flex-col justify-between gap-4">
        <div className="space-y-2">
          <CardTitle>Shipment List</CardTitle>
          <CardDescription className="max-w-2xl">
            Live shipments are ordered into a single operational list. Filter by status or
            isolate the shipments that need intervention.
          </CardDescription>
        </div>

        <div className="flex justify-end gap-6 xl:min-w-5">
          <label className="flex items-center gap-2 text-sm">
            <div className="font-medium text-slate-900">Status filter</div>
            <NativeSelect
              selectClassName="w-full rounded-2xl border-slate-300 bg-white/90"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}
            >
              <option value="all">All live statuses</option>
              {simulatorBoardStatuses.map((status) => (
                <option key={status} value={status}>
                  {statusLabels[status]}
                </option>
              ))}
            </NativeSelect>
          </label>

          <label className="max-w-80 flex items-center justify-between gap-2">
            <span className="text-sm font-medium text-slate-900">Show Attention required</span>
            <Switch
              checked={showAttentionRequiredOnly}
              onCheckedChange={setShowAttentionRequiredOnly}
            />
            {/* <span className="text-xs text-muted-foreground">
              Show only shipments with open exceptions, failed jobs, or manual intervention.
            </span> */}
          </label>
        </div>
      </CardHeader>

      <CardContent className="grid gap-4">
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
                  const canExpand = hasExpandableDetails(shipment)
                  const isExpanded = expandedShipmentId === shipment.shipmentId
                  const isHighlighted = Boolean(highlightedShipmentIds[shipment.shipmentId])
                  const failedWebhookEventId = shipment.latestFailedJob?.webhookEventId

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
                          </div>
                        </TableCell>

                        <TableCell className="py-3 whitespace-normal">
                          <div className="flex flex-wrap items-center gap-2">
                            <StatusBadge status={shipment.currentStatus} />
                            {blocked ? <Badge variant="destructive">Blocked</Badge> : null}
                          </div>
                        </TableCell>

                        <TableCell className="py-3 whitespace-normal">
                          <div className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
                            <span>
                              {shipment.senderCity} to {shipment.receiverCity}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {shipment.partnerName}
                            </span>
                          </div>
                        </TableCell>

                        <TableCell className="py-3 whitespace-normal">
                          <div className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
                            <span className="inline-flex items-center gap-2 font-medium capitalize">
                              <span>{formatActionLabel(shipment.nextPlannedAction)}</span>
                              {/* <span
                                className="simulator-beacon"
                                data-running={isRunning ? 'true' : 'false'}
                              /> */}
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
                          <div className="flex flex-wrap gap-2">
                            {shipment.openExceptions.length > 0 ? (
                              <Badge variant="destructive">
                                {shipment.openExceptions.length} exception
                                {shipment.openExceptions.length > 1 ? 's' : ''}
                              </Badge>
                            ) : null}
                            {shipment.latestFailedJob ? (
                              <Badge variant="destructive">Failed job</Badge>
                            ) : null}
                            {/* {!needsAttention ? <Badge variant="outline">Nominal</Badge> : null} */}
                          </div>
                        </TableCell>

                        <TableCell className="px-4 py-3 whitespace-normal">
                          <div className="flex justify-end">
                            <Button
                              size="sm"
                              variant={isExpanded ? 'secondary' : 'outline'}
                              disabled={!canExpand}
                              aria-expanded={isExpanded}
                              onClick={() =>
                                setExpandedShipmentId((current) =>
                                  current === shipment.shipmentId
                                    ? null
                                    : shipment.shipmentId,
                                )
                              }
                            >
                              {isExpanded ? 'Close' : 'Open'}
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>

                      {isExpanded && canExpand ? (
                        <TableRow className="bg-slate-50/60 hover:bg-slate-50/60">
                          <TableCell colSpan={6} className="px-4 py-4 whitespace-normal">
                            <div
                              className={cn(
                                'grid gap-4',
                                shipment.openExceptions.length > 0 &&
                                  'xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]',
                              )}
                            >
                              <div className="grid gap-3">
                                {shipment.latestFailedJob ? (
                                  <div className="rounded-3xl border border-rose-200 bg-rose-50 px-4 py-4 text-sm text-rose-950">
                                    <div className="flex flex-wrap items-start justify-between gap-3">
                                      <div>
                                        <div className="font-medium">Failed webhook job</div>
                                        <div className="mt-1">
                                          {shipment.latestFailedJob.failureReason ??
                                            'Worker failure.'}
                                        </div>
                                        <div className="mt-2 text-xs">
                                          Attempt {shipment.latestFailedJob.attemptNumber} on{' '}
                                          {shipment.latestFailedJob.queueName}
                                        </div>
                                      </div>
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
