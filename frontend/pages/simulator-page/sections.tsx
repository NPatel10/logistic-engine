import type {
  SimulatorActivity,
  // SimulatorOverview,
} from '@/lib/api'
import { formatDateTime } from '@/lib/format'
import { Badge } from '@/components/ui/badge'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'

import {
  eventTone,
  formatVirtualClock,
  // type SummaryMetricKey,
} from './model'

// type SummaryMetric = {
//   key: SummaryMetricKey
//   label: string
//   description: string
//   value: number
// }

// export function SimulatorSummaryMetricsSection({
//   summaryMetrics,
//   bumpedMetricKeys,
// }: {
//   summaryMetrics: SummaryMetric[]
//   bumpedMetricKeys: Partial<Record<SummaryMetricKey, boolean>>
// }) {
//   return (
//     <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-6">
//       {summaryMetrics.map((metric) => (
//         <Card key={metric.label} className="border border-white/10 bg-white/90 shadow-xl shadow-black/5">
//           <CardHeader className="gap-2">
//             <CardDescription className="font-semibold text-sky-700">{metric.label}</CardDescription>
//             <CardTitle
//               className="simulator-metric-value text-4xl"
//               data-bumped={bumpedMetricKeys[metric.key] ? 'true' : 'false'}
//             >
//               {metric.value}
//             </CardTitle>
//           </CardHeader>
//           <CardContent className="pt-0 text-sm text-muted-foreground">
//             {metric.description}
//           </CardContent>
//         </Card>
//       ))}
//     </section>
//   )
// }

export function SimulatorLiveFeedCard({
  events,
  freshEventIds,
}: {
  events: SimulatorActivity[]
  freshEventIds: Record<string, boolean>
}) {
  return (
    <Card className="border border-white/10 bg-white/90 shadow-xl shadow-black/5">
      <CardHeader>
        <CardTitle>Live Feed</CardTitle>
        <CardDescription>
          Recent simulator activity, webhook outcomes, and intervention events.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        {events.length === 0 ? (
          <p className="text-sm text-muted-foreground">No simulator activity recorded yet.</p>
        ) : (
          events.map((event) => (
            <div
              key={event.id}
              className={`simulator-feed-item grid gap-2 rounded-3xl border px-4 py-3 text-sm ${eventTone(event.severity)}`}
              data-fresh={freshEventIds[event.id] ? 'true' : 'false'}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="font-medium">{event.description}</div>
                <Badge variant="outline">{event.severity}</Badge>
              </div>
              <div className="flex flex-wrap gap-3 text-xs">
                <span>{event.shipmentReference ?? 'System'}</span>
                <span>Virtual {formatVirtualClock(event.virtualTimestampMs ?? 0)}</span>
                <span>{formatDateTime(event.createdAt)}</span>
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  )
}

// export function SimulatorRunSnapshotCard({
//   state,
//   summary,
// }: {
//   state: SimulatorOverview['state']
//   summary: SimulatorOverview['summary']
// }) {
//   return (
//     <Card className="border border-white/10 bg-white/90 shadow-xl shadow-black/5">
//       <CardHeader>
//         <CardTitle>Run Snapshot</CardTitle>
//         <CardDescription>
//           Completion totals and queue posture for the current simulator run.
//         </CardDescription>
//       </CardHeader>
//       <CardContent className="grid gap-3 text-sm text-slate-700">
//         <div className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3">
//           <span>Created shipments</span>
//           <span className="font-semibold">{state.createdShipmentCount}</span>
//         </div>
//         <div className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3">
//           <span>Pending simulation events</span>
//           <span className="font-semibold">{summary.pendingEvents}</span>
//         </div>
//         <div className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3">
//           <span>Delivered total</span>
//           <span className="font-semibold">{Number(summary.completedByStatus.delivered ?? 0)}</span>
//         </div>
//         <div className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3">
//           <span>Returned total</span>
//           <span className="font-semibold">{Number(summary.completedByStatus.returned ?? 0)}</span>
//         </div>
//         <div className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3">
//           <span>Cancelled total</span>
//           <span className="font-semibold">{Number(summary.completedByStatus.cancelled ?? 0)}</span>
//         </div>
//         <div className="rounded-3xl border border-slate-200 bg-slate-50 px-4 py-4 text-xs text-muted-foreground">
//           Last reset: {formatDateTime(state.lastResetAt)}
//         </div>
//       </CardContent>
//     </Card>
//   )
// }
