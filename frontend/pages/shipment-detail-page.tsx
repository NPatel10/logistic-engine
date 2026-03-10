import { useQuery } from '@tanstack/react-query'
import { Navigate, useParams } from 'react-router-dom'

import { getMetadata, getShipmentDetailApi, getShipmentTimelineApi } from '@/lib/api'
import { usePageHeader } from '@/components/layout'
import { formatDateTime } from '@/lib/format'
import { updateUiStore, useUiStore } from '@/store/ui-store'
import {
  ExceptionResolutionCard,
  ShipmentEditCard,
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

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
  const metadataQuery = useQuery({
    queryKey: ['metadata'],
    queryFn: getMetadata,
    staleTime: 60_000,
  })
  const shipment = detailQuery.data

  usePageHeader(
    'Shipment detail.',
    shipment
      ? 'With live timeline, exception handling, and workflow controls.'
      : 'Inspect one shipment, follow its timeline, and handle transitions or exceptions from a single page.',
  )

  if (!shipmentId) {
    return <Navigate to="/shipments" replace />
  }

  if (detailQuery.isLoading || timelineQuery.isLoading) {
    return <div className="p-6 text-sm text-muted-foreground">Loading shipment detail...</div>
  }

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
    <div className="grid gap-6 -mt-4">
      <Card className="bg-primary text-slate-50 shadow-2xl shadow-slate-900/20">
        <CardHeader>
          <div className="flex flex-col items-baseline">
            <CardDescription className="text-slate-300">Shipment</CardDescription>
            <div className="flex gap-4 items-center">
              <CardTitle className="text-3xl">{shipment.reference}</CardTitle>
              <StatusBadge
                status={shipment.currentStatus}
                surface="inverse"
                className="text-lg p-4"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent className="flex gap-4 flex-col lg:flex-row justify-between">
          <div>
            <div className="text-xs uppercase tracking-[0.28em] text-slate-400">Route</div>
            <div className="mt-2 text-lg">{shipment.senderCity} to {shipment.receiverCity}</div>
          </div>
          <div>
            <div className="text-xs uppercase tracking-[0.28em] text-slate-400">Partner</div>
            <div className="mt-2 text-lg">{shipment.partnerName}</div>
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

      <section className="grid gap-6 xl:grid-cols-[1.35fr_0.65fr]">
        {metadataQuery.data ? (
          <ShipmentEditCard
            shipment={shipment}
            partners={metadataQuery.data.partners}
            disabled={role !== 'operations_manager'}
          />
        ) : (
          <Card className="border border-white/10 bg-white/90 shadow-xl shadow-black/5">
            <CardHeader>
              <CardTitle>Shipment Details</CardTitle>
              <CardDescription>
                {metadataQuery.isError
                  ? 'Unable to load editable shipment fields right now.'
                  : 'Loading editable shipment fields and metadata...'}
              </CardDescription>
            </CardHeader>
          </Card>
        )}
        <div className="grid gap-6">
          <ShipmentTransitionCard
            key={shipment.currentStatus}
            shipment={shipment}
            disabled={role !== 'operations_manager'}
          />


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

        <Card className="col-span-2 border border-white/10 bg-white/90 shadow-xl shadow-black/5">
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
              <div className="overflow-hidden rounded-[1.25rem] border border-slate-200 bg-slate-50/70">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-slate-100/80 hover:bg-slate-100/80">
                      <TableHead className="px-4">Event</TableHead>
                      <TableHead>Source</TableHead>
                      <TableHead>Actor</TableHead>
                      <TableHead className="px-4 text-right">Timestamp</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredTimeline.map((item, index) => (
                      <TableRow
                        key={item.id}
                        className={
                          index % 2 === 0
                            ? 'align-top bg-white hover:bg-slate-50'
                            : 'align-top bg-slate-50/80 hover:bg-slate-100/80'
                        }
                      >
                        <TableCell className="px-4 py-3 whitespace-normal">
                          <div className="grid gap-1">
                            <div className="font-medium text-slate-950">{item.title}</div>
                            <div className="text-sm text-muted-foreground">
                              {item.description}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="py-3 whitespace-normal">
                          <Badge variant="outline" className="capitalize">{item.source.replaceAll('_', ' ')}</Badge>
                        </TableCell>
                        <TableCell className="py-3 whitespace-normal text-sm text-slate-700">
                          {item.actor}
                        </TableCell>
                        <TableCell className="px-4 py-3 whitespace-normal text-right text-sm text-slate-700">
                          {formatDateTime(item.timestamp)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  )
}
