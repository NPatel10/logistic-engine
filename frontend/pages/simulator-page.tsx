import { useQuery } from '@tanstack/react-query'

import { getMetadata } from '@/lib/api'
import { WebhookSimulatorCard } from '@/components/forms'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'

export function SimulatorPage() {
  const metadataQuery = useQuery({
    queryKey: ['metadata'],
    queryFn: getMetadata,
    staleTime: 60_000,
  })

  return (
    <div className="grid gap-6 xl:grid-cols-[0.9fr_1.1fr]">
      {metadataQuery.data ? (
        <WebhookSimulatorCard partners={metadataQuery.data.partners} />
      ) : (
        <div className="p-6 text-sm text-muted-foreground">Loading simulator...</div>
      )}
      <Card className="border border-white/10 bg-white/90 shadow-xl shadow-black/5">
        <CardHeader>
          <CardTitle>Recommended Demo Flow</CardTitle>
          <CardDescription>
            Use the simulator to show controlled failure handling in the backend.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 text-sm text-muted-foreground">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            1. Open `SHP-DEMO-1002` and review its delivery failure path.
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            2. Send a `delayed` or `delivery_failed` webhook to create another operational exception.
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            3. Switch to the Exceptions page and resolve the issue with retry or reschedule.
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            4. Return to the shipment timeline to show every user, webhook, and worker action in order.
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
