import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'

import { getDashboardSummary, getExceptions, getFailedJobs, getMetadata, getShipments } from '@/lib/api'
import { useUiStore } from '@/store/ui-store'
import {
  ShipmentCreateCard,
  WebhookSimulatorCard,
} from '@/components/forms'
import { FailedJobsPanel, MetricCard, ShipmentTable } from '@/components/ops-ui'
import { Badge } from '@/components/ui/badge'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'

export function DashboardPage() {
  const role = useUiStore((state) => state.demoRole)
  const navigate = useNavigate()
  const metadataQuery = useQuery({
    queryKey: ['metadata'],
    queryFn: getMetadata,
    staleTime: 60_000,
  })
  const summaryQuery = useQuery({
    queryKey: ['dashboard', 'summary'],
    queryFn: getDashboardSummary,
    refetchInterval: 8_000,
  })
  const shipmentsQuery = useQuery({
    queryKey: ['shipments', 'dashboard'],
    queryFn: () => getShipments({}),
    refetchInterval: 8_000,
  })
  const exceptionsQuery = useQuery({
    queryKey: ['exceptions', 'open'],
    queryFn: () => getExceptions('open'),
    refetchInterval: 8_000,
  })
  const failedJobsQuery = useQuery({
    queryKey: ['jobs', 'failed'],
    queryFn: getFailedJobs,
    refetchInterval: 8_000,
  })

  if (summaryQuery.isLoading || metadataQuery.isLoading) {
    return <div className="p-6 text-sm text-muted-foreground">Loading dashboard...</div>
  }

  const summary = summaryQuery.data
  const shipments = shipmentsQuery.data ?? []
  const exceptions = exceptionsQuery.data ?? []
  const failedJobs = failedJobsQuery.data ?? []

  if (!summary || !metadataQuery.data) {
    return <div className="p-6 text-sm text-destructive">Dashboard data is unavailable.</div>
  }

  return (
    <div className="grid gap-6">
      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Shipments"
          value={summary.totalShipments}
          description="Total tracked shipments across seeded and newly created records."
        />
        <MetricCard
          label="Open Exceptions"
          value={summary.openExceptions}
          description="Operational recovery queue requiring a decision."
        />
        <MetricCard
          label="Failed Jobs"
          value={summary.failedJobs}
          description="Background jobs that need attention or manual requeue."
        />
        <MetricCard
          label="Partners"
          value={summary.partners}
          description="Seeded carrier systems available for webhook simulation."
        />
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
        <ShipmentCreateCard
          partners={metadataQuery.data.partners}
          onCreated={(shipment) => navigate(`/shipments/${shipment.id}`)}
        />
        <WebhookSimulatorCard partners={metadataQuery.data.partners} />
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.4fr_0.6fr]">
        <Card className="border border-white/10 bg-white/90 shadow-xl shadow-black/5">
          <CardHeader>
            <CardTitle>Recent Shipments</CardTitle>
            <CardDescription>
              Status, partner, SLA, and exception visibility from the main list view.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ShipmentTable shipments={shipments.slice(0, 6)} />
          </CardContent>
        </Card>

        <Card className="border border-white/10 bg-white/90 shadow-xl shadow-black/5">
          <CardHeader>
            <CardTitle>Exceptions Queue</CardTitle>
            <CardDescription>
              Open issues surfaced by webhooks and workflow rules.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            {exceptions.length === 0 ? (
              <p className="text-sm text-muted-foreground">No open exceptions right now.</p>
            ) : (
              exceptions.slice(0, 4).map((exception) => (
                <div
                  key={exception.id}
                  className="rounded-2xl border border-slate-200 bg-slate-50 p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-medium">{exception.title}</div>
                    <Badge variant="destructive">{exception.type.replaceAll('_', ' ')}</Badge>
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {exception.shipmentReference} on {exception.partnerName}
                  </p>
                </div>
              ))
            )}
            {role !== 'operations_manager' ? (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                Support Coordinator mode is read-only. Switch to Operations Manager to create shipments or resolve exceptions.
              </div>
            ) : null}
          </CardContent>
        </Card>
      </section>

      <FailedJobsPanel jobs={failedJobs} />
    </div>
  )
}
