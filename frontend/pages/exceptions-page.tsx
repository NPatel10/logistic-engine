import { useQuery } from '@tanstack/react-query'

import { getExceptions, getFailedJobs } from '@/lib/api'
import { usePageHeader } from '@/components/layout'
import { useUiStore } from '@/store/ui-store'
import { ExceptionQueue, FailedJobsPanel } from '@/components/ops-ui'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'

export function ExceptionsPage() {
  usePageHeader(
    'Exceptions and failed jobs.',
    'Resolve operational interruptions and requeue failed workflow jobs from the same recovery surface.',
  )

  const role = useUiStore((state) => state.demoRole)
  const exceptionsQuery = useQuery({
    queryKey: ['exceptions', 'open'],
    queryFn: () => getExceptions('open'),
    refetchInterval: 8_000,
  })
  const jobsQuery = useQuery({
    queryKey: ['jobs', 'failed'],
    queryFn: getFailedJobs,
    refetchInterval: 8_000,
  })

  return (
    <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
      <Card className="border border-white/10 bg-white/90 shadow-xl shadow-black/5">
        <CardHeader>
          <CardTitle>Open Exceptions</CardTitle>
          <CardDescription>
            Operational issues that need recovery action from the UI.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {exceptionsQuery.isLoading ? (
            <p className="text-sm text-muted-foreground">Loading exceptions...</p>
          ) : exceptionsQuery.data ? (
            <ExceptionQueue exceptions={exceptionsQuery.data} currentRole={role} />
          ) : null}
        </CardContent>
      </Card>
      <FailedJobsPanel jobs={jobsQuery.data ?? []} />
    </div>
  )
}
