import { useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'

import type { ExceptionListItem, FailedJobRun, ShipmentListItem } from '@/lib/api'
import { invalidateOperationalQueries, requeueWebhookApi } from '@/lib/api'
import { statusLabels, type RoleKey } from '@/lib/constants'
import { formatDateTime } from '@/lib/format'
import { useUiStore } from '@/store/ui-store'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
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
import { ExceptionResolutionCard, StatusBadge } from '@/components/forms'
import { cn } from "@/lib/utils"

export function MetricCard({
  label,
  value,
  description,
  className,
  valueClassName,
  labelClassName,
}: {
  label: string
  value: string | number
  description: string
  className?: string
  valueClassName?: string
  labelClassName?: string
}) {
  return (
    <Card className={cn("border border-white/10 bg-white/90 shadow-xl shadow-black/5", className)}>
      <CardHeader>
        <CardDescription className={cn("font-bold text-primary", labelClassName)}>
          {label}
        </CardDescription>
        <CardTitle className={cn("text-5xl tracking-tight", valueClassName)}>
          {value}
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-0 text-sm text-muted-foreground">
        {description}
      </CardContent>
    </Card>
  )
}

export function ShipmentTable({
  shipments,
}: {
  shipments: ShipmentListItem[]
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Reference</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Route</TableHead>
          <TableHead>Partner</TableHead>
          <TableHead>SLA</TableHead>
          {/* <TableHead>Exceptions</TableHead> */}
        </TableRow>
      </TableHeader>
      <TableBody>
        {shipments.map((shipment) => (
          <TableRow key={shipment.id}>
            <TableCell className="font-medium">
              <Link
                to={`/shipments/${shipment.id}`}
                className="underline-offset-4 hover:underline"
              >
                {shipment.reference}
              </Link>
            </TableCell>
            <TableCell>
              <StatusBadge status={shipment.currentStatus} />
            </TableCell>
            <TableCell>
              {shipment.senderCity} to {shipment.receiverCity}
            </TableCell>
            <TableCell>{shipment.partnerName}</TableCell>
            <TableCell>{shipment.slaHours}h</TableCell>
            {/* <TableCell>
              {shipment.openExceptions.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {shipment.openExceptions.map((exception) => (
                    <Badge key={exception.id} variant="destructive" className="capitalize">
                      {exception.type.replaceAll('_', ' ')}
                    </Badge>
                  ))}
                </div>
              ) : (
                <span className="text-sm text-muted-foreground"></span>
              )}
            </TableCell> */}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

export function ExceptionQueue({
  exceptions,
  currentRole,
}: {
  exceptions: ExceptionListItem[]
  currentRole: RoleKey
}) {
  return (
    <div className="grid gap-4">
      {exceptions.map((exception) => (
        <Card key={exception.id} className="border border-white/10 bg-white/90 shadow-xl shadow-black/5">
          <CardHeader>
            <div className="flex flex-wrap items-center gap-3">
              <Badge variant={exception.status === 'open' ? 'destructive' : 'outline'}>
                {exception.status}
              </Badge>
              <CardTitle className="text-lg">{exception.title}</CardTitle>
              <Link
                to={`/shipments/${exception.shipmentId}`}
                className="text-sm text-sky-700 underline-offset-4 hover:underline"
              >
                {exception.shipmentReference}
              </Link>
            </div>
            <CardDescription>
              {exception.partnerName} reported this on {formatDateTime(exception.createdAt)}.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <p className="text-sm text-muted-foreground">{exception.description}</p>
            <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <span>Shipment status: {statusLabels[exception.shipmentStatus]}</span>
              {exception.resolutionAction ? (
                <Badge variant="outline">
                  {exception.resolutionAction.replaceAll('_', ' ')}
                </Badge>
              ) : null}
            </div>
            {exception.status === 'open' ? (
              <ExceptionResolutionCard
                exception={exception}
                shipmentId={exception.shipmentId}
                disabled={currentRole !== 'operations_manager'}
              />
            ) : (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-muted-foreground">
                {exception.resolutionNotes ?? 'Resolved in the workflow.'}
              </div>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  )
}

export function FailedJobsPanel({ jobs }: { jobs: FailedJobRun[] }) {
  const queryClient = useQueryClient()
  const role = useUiStore((state) => state.demoRole)

  return (
    <Card className="border border-white/10 bg-white/90 shadow-xl shadow-black/5">
      <CardHeader>
        <CardTitle>Failed Jobs</CardTitle>
        <CardDescription>
          Current failed jobs that still need attention or manual requeue.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        {jobs.length === 0 ? (
          <p className="text-sm text-muted-foreground">No unresolved failed jobs right now.</p>
        ) : (
          jobs.map((job) => (
            <div
              key={job.id}
              className="grid gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-medium">{job.jobName}</div>
                  <div className="text-sm text-muted-foreground">
                    Queue {job.queueName}, attempt {job.attemptNumber}
                  </div>
                </div>
                {job.webhookEventId ? (
                  <Button
                    disabled={role !== 'operations_manager'}
                    onClick={async () => {
                      await requeueWebhookApi(job.webhookEventId!)
                      await invalidateOperationalQueries(queryClient, job.shipmentId ?? undefined)
                    }}
                  >
                    Requeue
                  </Button>
                ) : null}
              </div>
              <p className="text-sm text-muted-foreground">
                {job.failureReason ?? 'Unknown worker failure.'}
              </p>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  )
}
