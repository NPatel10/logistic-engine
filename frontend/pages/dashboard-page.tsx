import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { getDashboardSummary, getExceptions, getFailedJobs, getMetadata, getShipments } from '@/lib/api'
import { usePageHeader } from '@/components/layout'
import { useUiStore } from '@/store/ui-store'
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
  usePageHeader(
    'Operation visibility logistics.',
    'Track shipment state changes, exceptions queues, and retries jobs from one control surface.',
  )

  const role = useUiStore((state) => state.demoRole)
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
    <div className="flex flex-col gap-4">
      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Partners"
          value={summary.partners}
          description="Carrier systems available for webhook."
          className="border-sky-200/70 bg-[linear-gradient(180deg,rgba(240,249,255,0.98),rgba(255,255,255,0.92))] shadow-sky-200/40"
          labelClassName="text-sky-700"
          valueClassName="text-sky-600 drop-shadow-[0_8px_18px_rgba(2,132,199,0.18)]"
        />
        <MetricCard
          label="Shipments"
          value={summary.totalShipments}
          description="Total tracked shipments across all records."
          className="border-indigo-200/70 bg-[linear-gradient(180deg,rgba(238,242,255,0.98),rgba(255,255,255,0.92))] shadow-indigo-200/40"
          labelClassName="text-indigo-700"
          valueClassName="text-indigo-600 drop-shadow-[0_8px_18px_rgba(79,70,229,0.18)]"
        />
        <MetricCard
          label="Open Exceptions"
          value={summary.openExceptions}
          description="Operational recovery queue requiring a decision."
          className="border-amber-200/70 bg-[linear-gradient(180deg,rgba(255,251,235,0.98),rgba(255,255,255,0.92))] shadow-amber-200/40"
          labelClassName="text-amber-700"
          valueClassName="text-amber-600 drop-shadow-[0_8px_18px_rgba(217,119,6,0.18)]"
        />
        <MetricCard
          label="Failed Jobs"
          value={summary.failedJobs}
          description="Currently unresolved background jobs that still need attention."
          className="border-red-200/70 bg-[linear-gradient(180deg,rgba(254,242,242,0.98),rgba(255,255,255,0.92))] shadow-red-200/40"
          labelClassName="text-red-700"
          valueClassName="text-red-600 drop-shadow-[0_8px_18px_rgba(220,38,38,0.18)]"
        />
      </section>

      <section className="min-h-103 grid gap-4 xl:grid-cols-4">
        <Card className="border border-white/10 bg-white/90 shadow-xl shadow-black/5 col-span-2">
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
            <CardDescription className="flex flex-col gap-2">
              Open issues surfaced by workflow rules.
              {role !== 'operations_manager' ? (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                  Support Coordinator mode is read-only. Switch to Operations Manager to create shipments or resolve exceptions.
                </div>
              ) : null}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid p-0">
            {exceptions.length === 0 ? (
              <p className="text-sm text-muted-foreground">No open exceptions right now.</p>
            ) : (
              exceptions.slice(0, 4).map((exception) => (
                <Link
                  key={exception.id}
                  to={`/shipments/${exception.shipmentId}`}
                  className="block px-4 py-2 transition-colors odd:bg-gray-200 even:bg-white hover:bg-slate-100 group"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-medium group-hover:underline">{exception.shipmentReference}</div>
                    <Badge variant="destructive" className="capitalize">{exception.type.replaceAll('_', ' ')}</Badge>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {exception.partnerName}
                  </p>
                </Link>
              ))
            )}
          </CardContent>
        </Card>
        <FailedJobsPanel jobs={failedJobs} />
      </section>

    </div>
  )
}
