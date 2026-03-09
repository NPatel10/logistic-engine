import { Link } from 'react-router-dom'

import type { SimulatorActiveShipment } from '@/lib/api'
import { statusLabels } from '@/lib/constants'
import { ExceptionResolutionCard, StatusBadge } from '@/components/forms'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'

import { formatVirtualOffset } from './model'

export function ShipmentCard({
  shipment,
  virtualCurrentTimeMs,
  canEdit,
  onRequeue,
  isHighlighted,
  isRunning,
}: {
  shipment: SimulatorActiveShipment
  virtualCurrentTimeMs: number
  canEdit: boolean
  onRequeue: (webhookEventId: string) => void
  isHighlighted: boolean
  isRunning: boolean
}) {
  const blocked =
    shipment.runtimeState === 'blocked_exception' ||
    shipment.runtimeState === 'blocked_failed_job'

  return (
    <div
      className={[
        'simulator-shipment-card grid gap-3 rounded-3xl border p-4 shadow-sm transition-transform hover:-translate-y-0.5',
        blocked
          ? 'border-amber-300 bg-amber-50/90 shadow-amber-100'
          : 'border-white/70 bg-white/90 shadow-slate-200/60',
      ].join(' ')}
      data-blocked={blocked || shipment.requiresManualIntervention ? 'true' : 'false'}
      data-highlighted={isHighlighted ? 'true' : 'false'}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <Link
            to={`/shipments/${shipment.shipmentId}`}
            className="text-sm font-semibold tracking-[0.14em] text-slate-900 underline-offset-4 hover:underline"
          >
            {shipment.reference}
          </Link>
          <div className="text-xs uppercase tracking-[0.24em] text-slate-500">
            {shipment.partnerName}
          </div>
        </div>
        <StatusBadge status={shipment.currentStatus} />
      </div>

      <div className="text-sm text-slate-600">
        {shipment.senderCity} to {shipment.receiverCity}
      </div>

      <div className="flex flex-wrap gap-2 text-xs">
        <Badge variant="outline" className="capitalize">
          {shipment.priority}
        </Badge>
        <Badge variant={blocked ? 'destructive' : 'secondary'}>
          {shipment.runtimeState.replaceAll('_', ' ')}
        </Badge>
        {shipment.plannedTerminalStatus ? (
          <Badge variant="outline">
            Target: {statusLabels[shipment.plannedTerminalStatus]}
          </Badge>
        ) : null}
      </div>

      <div className="rounded-2xl bg-slate-950 px-3 py-2 text-xs text-slate-200">
        <span className="inline-flex items-center gap-2">
          <span>Next: {shipment.nextPlannedAction?.replaceAll('_', ' ') ?? 'waiting'}</span>
          <span className="simulator-beacon" data-running={isRunning ? 'true' : 'false'} />
        </span>
        <span className="ml-2 text-slate-400">
          {formatVirtualOffset(shipment.nextEventAtVirtualMs, virtualCurrentTimeMs)}
        </span>
      </div>

      {shipment.latestFailureReason ? (
        <div className="rounded-2xl border border-amber-200 bg-white/80 px-3 py-2 text-xs text-amber-950">
          {shipment.latestFailureReason}
        </div>
      ) : null}

      {shipment.latestFailedJob?.webhookEventId ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-3 py-3 text-xs text-rose-950">
          <div className="font-medium">Failed webhook job</div>
          <div className="mt-1">{shipment.latestFailedJob.failureReason ?? 'Worker failure.'}</div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <span>
              Attempt {shipment.latestFailedJob.attemptNumber} on {shipment.latestFailedJob.queueName}
            </span>
            <Button
              size="sm"
              variant="destructive"
              disabled={!canEdit}
              onClick={() => onRequeue(shipment.latestFailedJob!.webhookEventId!)}
            >
              Requeue
            </Button>
          </div>
        </div>
      ) : null}

      {shipment.openExceptions.length > 0 ? (
        <div className="grid gap-3">
          {shipment.openExceptions.map((exception) => (
            <details
              key={exception.id}
              className="rounded-2xl border border-amber-200 bg-white/90 p-3"
            >
              <summary className="cursor-pointer list-none text-sm font-medium text-amber-950">
                Resolve {exception.title}
              </summary>
              <div className="mt-3">
                <ExceptionResolutionCard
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
              </div>
            </details>
          ))}
        </div>
      ) : null}
    </div>
  )
}
