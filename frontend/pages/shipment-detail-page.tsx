import { useQuery } from '@tanstack/react-query'
import { Navigate, useParams } from 'react-router-dom'

import { getShipmentDetailApi, getShipmentTimelineApi } from '@/lib/api'
import { formatDateTime } from '@/lib/format'
import { updateUiStore, useUiStore } from '@/store/ui-store'
import {
  ExceptionResolutionCard,
  ShipmentTransitionCard,
  StatusBadge,
} from '@/components/forms'
import { Badge } from '@/components/ui/badge'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'

export function ShipmentDetailPage() {
  const role = useUiStore((state) => state.demoRole)
  const timelineFilter = useUiStore((state) => state.timelineFilter)
  const params = useParams<{ shipmentId: string }>()
  const shipmentId = params.shipmentId

  const detailQuery = useQuery({
    queryKey: ['shipments', 'detail', shipmentId],
    queryFn: () => getShipmentDetailApi(shipmentId!),
    enabled: Boolean(shipmentId),
    refetchInterval: 6_000,
  })

  const timelineQuery = useQuery({
    queryKey: ['shipments', 'timeline', shipmentId],
    queryFn: () => getShipmentTimelineApi(shipmentId!),
    enabled: Boolean(shipmentId),
    refetchInterval: 6_000,
  })

  if (!shipmentId) {
    return <Navigate to="/shipments" replace />
  }

  if (detailQuery.isLoading || timelineQuery.isLoading) {
    return <div className="p-6 text-sm text-muted-foreground">Loading shipment detail...</div>
  }

  const shipment = detailQuery.data
  const timeline = timelineQuery.data?.timeline ?? []

  if (!shipment) {
    return <div className="p-6 text-sm text-destructive">Shipment not found.</div>
  }

  const filteredTimeline =
    timelineFilter === 'all'
      ? timeline
      : timeline.filter((item) => item.type === timelineFilter)

  const openExceptions = shipment.exceptions.filter(
    (exception) => exception.status === 'open',
  )

  return (
    <div className="grid gap-6">
      <Card className="border border-white/10 bg-slate-950 text-slate-50 shadow-2xl shadow-slate-900/20">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardDescription className="text-slate-300">Shipment</CardDescription>
              <CardTitle className="text-3xl">{shipment.reference}</CardTitle>
            </div>
            <div className="flex flex-wrap gap-2">
              <StatusBadge status={shipment.currentStatus} />
              <Badge variant="outline" className="border-white/20 bg-white/10 text-white">
                {shipment.partnerName}
              </Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent className="grid gap-4 lg:grid-cols-4">
          <div>
            <div className="text-xs uppercase tracking-[0.28em] text-slate-400">Route</div>
            <div className="mt-2 text-lg">{shipment.senderCity} to {shipment.receiverCity}</div>
          </div>
          <div>
            <div className="text-xs uppercase tracking-[0.28em] text-slate-400">Priority</div>
            <div className="mt-2 text-lg capitalize">{shipment.priority}</div>
          </div>
          <div>
            <div className="text-xs uppercase tracking-[0.28em] text-slate-400">SLA</div>
            <div className="mt-2 text-lg">{shipment.slaHours} hours</div>
          </div>
          <div>
            <div className="text-xs uppercase tracking-[0.28em] text-slate-400">Packages</div>
            <div className="mt-2 text-lg">
              {shipment.packageCount} / {shipment.packageWeightKg}kg
            </div>
          </div>
        </CardContent>
      </Card>

      <section className="grid gap-6 xl:grid-cols-[0.85fr_1.15fr]">
        <div className="grid gap-6">
          <ShipmentTransitionCard
            key={shipment.currentStatus}
            shipment={shipment}
            disabled={role !== 'operations_manager'}
          />

          <Card className="border border-white/10 bg-white/90 shadow-xl shadow-black/5">
            <CardHeader>
              <CardTitle>Shipment Metadata</CardTitle>
              <CardDescription>
                Created by {shipment.createdByName} on {formatDateTime(shipment.createdAt)}.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 text-sm text-muted-foreground">
              <div>
                <strong className="text-foreground">Sender:</strong> {shipment.senderName}
              </div>
              <div>
                <strong className="text-foreground">Receiver:</strong> {shipment.receiverName}
              </div>
              <div>
                <strong className="text-foreground">Metadata:</strong>{' '}
                {Object.keys(shipment.metadata).length > 0
                  ? JSON.stringify(shipment.metadata)
                  : 'No metadata attached.'}
              </div>
            </CardContent>
          </Card>

          <Card className="border border-white/10 bg-white/90 shadow-xl shadow-black/5">
            <CardHeader>
              <CardTitle>Open Exceptions</CardTitle>
              <CardDescription>
                Workflow exceptions attached to this shipment.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">
              {openExceptions.length === 0 ? (
                <p className="text-sm text-muted-foreground">No open exceptions for this shipment.</p>
              ) : (
                openExceptions.map((exception) => (
                  <ExceptionResolutionCard
                    key={exception.id}
                    exception={exception}
                    shipmentId={shipment.id}
                    disabled={role !== 'operations_manager'}
                  />
                ))
              )}
            </CardContent>
          </Card>
        </div>

        <Card className="border border-white/10 bg-white/90 shadow-xl shadow-black/5">
          <CardHeader>
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <CardTitle>Shipment Timeline</CardTitle>
                <CardDescription>
                  User actions, partner events, and worker activity combined.
                </CardDescription>
              </div>
              <select
                className="h-10 rounded-xl border border-input bg-background px-3 text-sm"
                value={timelineFilter}
                onChange={(event) => {
                  updateUiStore((state) => ({
                    ...state,
                    timelineFilter: event.target.value as typeof state.timelineFilter,
                  }))
                }}
              >
                <option value="all">All events</option>
                <option value="status_transition">Status changes</option>
                <option value="exception">Exceptions</option>
                <option value="partner_webhook">Partner webhooks</option>
                <option value="job_run">Worker jobs</option>
              </select>
            </div>
          </CardHeader>
          <CardContent className="grid gap-4">
            {filteredTimeline.length === 0 ? (
              <p className="text-sm text-muted-foreground">No timeline events match this filter.</p>
            ) : (
              filteredTimeline.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl border border-slate-200 bg-slate-50 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="font-medium">{item.title}</div>
                      <div className="text-sm text-muted-foreground">{item.description}</div>
                    </div>
                    <Badge variant="outline">{item.source.replaceAll('_', ' ')}</Badge>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-3 text-xs uppercase tracking-[0.2em] text-muted-foreground">
                    <span>{item.actor}</span>
                    <span>{formatDateTime(item.timestamp)}</span>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  )
}
