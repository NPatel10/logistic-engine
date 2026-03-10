import { useQuery } from '@tanstack/react-query'

import { getMetadata } from '@/lib/api'
import { usePageHeader } from '@/components/layout'
import { WebhookSimulatorCard } from '@/components/forms'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'

export function ManualEventsPage() {
  usePageHeader(
    'Manual event tools.',
    'Inject one-off carrier events and debug webhook flows without mixing them into the live simulator.',
  )

  const metadataQuery = useQuery({
    queryKey: ['metadata'],
    queryFn: getMetadata,
    staleTime: 60_000,
  })

  return (
    <div className="grid gap-6 xl:grid-cols-[0.95fr_1.05fr]">
      {metadataQuery.data ? (
        <WebhookSimulatorCard partners={metadataQuery.data.partners} />
      ) : (
        <div className="p-6 text-sm text-muted-foreground">Loading manual event tools...</div>
      )}
      <Card className="border border-white/10 bg-white/90 shadow-xl shadow-black/5">
        <CardHeader>
          <CardTitle>Advanced Debug Path</CardTitle>
          <CardDescription>
            Manual events stay separate from the live simulator so the control tower remains focused on unattended orchestration.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 text-sm text-muted-foreground">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            Use this tool to inject one-off carrier webhook payloads against any shipment reference.
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            This route preserves the original debugging capability without mixing manual traffic into the simulator operations view.
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            Delivery failures and delays still open operational exceptions through the normal backend workflow path.
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
