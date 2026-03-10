import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'

import {
  getSimulatorEventsApi,
  getSimulatorOverviewApi,
  getSimulatorShipmentsApi,
  invalidateOperationalQueries,
  pauseSimulatorApi,
  requeueWebhookApi,
  resetSimulatorApi,
  startSimulatorApi,
  updateSimulatorConfigApi,
} from '@/lib/api'
import { usePageHeader } from '@/components/layout'
import { useUiStore } from '@/store/ui-store'

import {
  buildShipmentsByStatus,
  buildStatusCountRecord,
  createDraftFromState,
  type ConfigDraft,
  type ControlAction,
} from './simulator-page/model'
import {
  SimulatorLiveFeedCard,
} from './simulator-page/sections'
import { SimulatorStateGraph } from '@/components/simulator-state-graph'
import { SimulatorConfigCard } from './simulator-page/simulator-config-card'
import { useSimulatorVisualState } from './simulator-page/use-simulator-visual-state'
import { SimulatorFlowListCard } from './simulator-page/simulator-flow-list-card'

export function SimulatorPage() {
  usePageHeader(
    'Simulator control tower.',
    'Tune simulator behavior, watch workflow state movement, and inspect live operational pressure in real time.',
  )

  const queryClient = useQueryClient()
  const role = useUiStore((state) => state.demoRole)
  const canEdit = role === 'operations_manager'
  const [configDraft, setConfigDraft] = useState<ConfigDraft | null>(null)

  const overviewQuery = useQuery({
    queryKey: ['simulator', 'overview'],
    queryFn: getSimulatorOverviewApi,
    refetchInterval: 2_000,
  })
  const shipmentsQuery = useQuery({
    queryKey: ['simulator', 'shipments'],
    queryFn: getSimulatorShipmentsApi,
    refetchInterval: 2_000,
  })
  const eventsQuery = useQuery({
    queryKey: ['simulator', 'events'],
    queryFn: () => getSimulatorEventsApi(24),
    refetchInterval: 2_000,
  })

  useEffect(() => {
    if (overviewQuery.data && !configDraft) {
      setConfigDraft(createDraftFromState(overviewQuery.data.state))
    }
  }, [configDraft, overviewQuery.data])

  const overview = overviewQuery.data
  const shipments = shipmentsQuery.data ?? []
  const events = eventsQuery.data ?? []
  const simulatorState = overview?.state
  const simulatorSummary = overview?.summary

  const {
    displayVirtualTimeMs,
    freshEventIds,
    graphTransitions,
    highlightedShipmentIds,
  } = useSimulatorVisualState({
    simulatorState,
    simulatorSummary,
    shipments,
    events,
  })

  const controlMutation = useMutation({
    mutationFn: async (action: ControlAction) => {
      if (action === 'start') return startSimulatorApi()
      if (action === 'pause') return pauseSimulatorApi()
      return resetSimulatorApi()
    },
    onSuccess: async (data, action) => {
      setConfigDraft(createDraftFromState(data.state))
      await invalidateOperationalQueries(queryClient)
      if (action === 'start') {
        toast.success('Simulator running.')
        return
      }
      if (action === 'pause') {
        toast.success('Simulator paused.')
        return
      }
      toast.success('Simulator reset.')
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  const configMutation = useMutation({
    mutationFn: updateSimulatorConfigApi,
    onSuccess: async (data) => {
      setConfigDraft(createDraftFromState(data.state))
      await invalidateOperationalQueries(queryClient)
      toast.success('Simulator configuration updated.')
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  const requeueMutation = useMutation({
    mutationFn: requeueWebhookApi,
    onSuccess: async () => {
      await invalidateOperationalQueries(queryClient)
      toast.success('Webhook job requeued.')
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  if (overviewQuery.isLoading || shipmentsQuery.isLoading || eventsQuery.isLoading) {
    return <div className="p-6 text-sm text-muted-foreground">Loading simulator control tower...</div>
  }

  if (!overview || !configDraft || !simulatorState || !simulatorSummary) {
    return <div className="p-6 text-sm text-destructive">Simulator data is unavailable.</div>
  }

  const state = simulatorState
  const summary = simulatorSummary
  const graphActiveCounts = buildStatusCountRecord(summary.activeByStatus)
  const graphCompletedCounts = buildStatusCountRecord(summary.completedByStatus)
  const shipmentsByStatus = buildShipmentsByStatus(shipments)

  return (
    <div className="grid gap-6 -mt-30">
      <section className="relative">
        <SimulatorStateGraph
          activeCounts={graphActiveCounts}
          completedCounts={graphCompletedCounts}
          failedJobCount={summary.failedJobs}
          transitions={graphTransitions}
        />
        <SimulatorConfigCard
          configDraft={configDraft}
          setConfigDraft={setConfigDraft}
          canEdit={canEdit}
          isPending={configMutation.isPending}
          onApply={() =>
            configMutation.mutate({
              speedMultiplier: configDraft.speedMultiplier,
              creationIntervalSeconds: configDraft.creationIntervalSeconds,
              maxActiveShipments: configDraft.maxActiveShipments,
              webhookFailureProbability: configDraft.webhookFailureProbability,
              outcomeProbabilities: configDraft.outcomeProbabilities,
              retryPolicy: configDraft.retryPolicy,
            })
          }
          state={state}
          controlPending={controlMutation.isPending}
          onControlAction={(action) => controlMutation.mutate(action)}
          displayVirtualTimeMs={displayVirtualTimeMs}
        />
      </section>

      <section className="grid gap-6 2xl:grid-cols-[1.55fr_0.85fr]">
        <SimulatorFlowListCard
          summary={summary}
          shipmentsByStatus={shipmentsByStatus}
          displayVirtualTimeMs={displayVirtualTimeMs}
          canEdit={canEdit}
          highlightedShipmentIds={highlightedShipmentIds}
          isRunning={state.lifecycleState === 'running'}
          onRequeue={(webhookEventId) => requeueMutation.mutate(webhookEventId)}
        />

        <div className="grid gap-6">
          <SimulatorLiveFeedCard events={events} freshEventIds={freshEventIds} />
          {/* <SimulatorRunSnapshotCard state={state} summary={summary} /> */}
        </div>
      </section>
    </div>
  )
}
