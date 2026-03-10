import { useEffect, useRef, useState } from 'react'

import type { SimulatorActivity, SimulatorActiveShipment, SimulatorOverview } from '@/lib/api'
import type { ShipmentStatus } from '@/lib/constants'
import type { SimulatorGraphTransition } from '@/components/simulator-state-graph'

import {
  getTransitionStatusFromEvent,
  summaryMetricDefinitions,
  type SummaryMetricKey,
} from './model'

export function useSimulatorVisualState({
  simulatorState,
  simulatorSummary,
  shipments,
  events,
}: {
  simulatorState: SimulatorOverview['state'] | undefined
  simulatorSummary: SimulatorOverview['summary'] | undefined
  shipments: SimulatorActiveShipment[]
  events: SimulatorActivity[]
}) {
  const [displayVirtualTimeMs, setDisplayVirtualTimeMs] = useState(0)
  const [highlightedShipmentIds, setHighlightedShipmentIds] = useState<Record<string, boolean>>({})
  const [freshEventIds, setFreshEventIds] = useState<Record<string, boolean>>({})
  const [graphTransitions, setGraphTransitions] = useState<SimulatorGraphTransition[]>([])
  const [bumpedMetricKeys, setBumpedMetricKeys] = useState<
    Partial<Record<SummaryMetricKey, boolean>>
  >({})

  const shipmentSignatureRef = useRef<Record<string, string>>({})
  const knownShipmentStatusesRef = useRef<Record<string, ShipmentStatus>>({})
  const knownEventIdsRef = useRef<Record<string, true>>({})
  const metricValuesRef = useRef<Partial<Record<SummaryMetricKey, number>>>({})
  const graphTransitionTimeoutsRef = useRef<number[]>([])

  useEffect(() => {
    if (!simulatorState) {
      setDisplayVirtualTimeMs(0)
      return
    }

    if (simulatorState.lifecycleState !== 'running') {
      setDisplayVirtualTimeMs(simulatorState.virtualCurrentTimeMs)
      return
    }

    const startedAt = Date.now()
    const startingVirtualMs = simulatorState.virtualCurrentTimeMs
    const updateClock = () => {
      const elapsedMs = Date.now() - startedAt
      setDisplayVirtualTimeMs(startingVirtualMs + elapsedMs * simulatorState.speedMultiplier)
    }

    updateClock()
    const interval = window.setInterval(updateClock, 250)

    return () => window.clearInterval(interval)
  }, [
    simulatorState?.lifecycleState,
    simulatorState?.speedMultiplier,
    simulatorState?.virtualCurrentTimeMs,
  ])

  useEffect(() => {
    return () => {
      for (const timeout of graphTransitionTimeoutsRef.current) {
        window.clearTimeout(timeout)
      }
      graphTransitionTimeoutsRef.current = []
    }
  }, [])

  useEffect(() => {
    if (!simulatorState) {
      return
    }

    for (const timeout of graphTransitionTimeoutsRef.current) {
      window.clearTimeout(timeout)
    }

    graphTransitionTimeoutsRef.current = []
    setGraphTransitions([])
    setHighlightedShipmentIds({})
    setFreshEventIds({})
    setBumpedMetricKeys({})
    shipmentSignatureRef.current = {}
    knownShipmentStatusesRef.current = {}
    knownEventIdsRef.current = {}
    metricValuesRef.current = {}
  }, [simulatorState?.lastResetAt])

  useEffect(() => {
    if (shipments.length === 0) {
      shipmentSignatureRef.current = {}
      setHighlightedShipmentIds({})
      return
    }

    const nextSignatures: Record<string, string> = {}
    const changedIds: string[] = []

    for (const shipment of shipments) {
      const signature = [
        shipment.currentStatus,
        shipment.runtimeState,
        shipment.updatedAt,
        shipment.nextEventAtVirtualMs ?? 'none',
        shipment.latestFailureReason ?? 'none',
        shipment.latestFailedJob?.id ?? 'none',
        shipment.openExceptions.length,
      ].join(':')

      nextSignatures[shipment.shipmentId] = signature

      if (shipmentSignatureRef.current[shipment.shipmentId] !== signature) {
        changedIds.push(shipment.shipmentId)
      }
    }

    shipmentSignatureRef.current = nextSignatures

    if (changedIds.length === 0) {
      return
    }

    setHighlightedShipmentIds((current) => {
      const next = { ...current }
      for (const shipmentId of changedIds) {
        next[shipmentId] = true
      }
      return next
    })

    const timeout = window.setTimeout(() => {
      setHighlightedShipmentIds((current) => {
        const next = { ...current }
        for (const shipmentId of changedIds) {
          delete next[shipmentId]
        }
        return next
      })
    }, 1400)

    return () => window.clearTimeout(timeout)
  }, [shipments])

  useEffect(() => {
    const hadEventsBefore = Object.keys(knownEventIdsRef.current).length > 0
    const nextKnownEventIds: Record<string, true> = {}
    const newEvents: SimulatorActivity[] = []

    for (const event of events) {
      nextKnownEventIds[event.id] = true
      if (!knownEventIdsRef.current[event.id]) {
        newEvents.push(event)
      }
    }

    knownEventIdsRef.current = nextKnownEventIds

    if (!hadEventsBefore || newEvents.length === 0) {
      return
    }

    const newEventIds = newEvents.map((event) => event.id)
    const transitionBatch: SimulatorGraphTransition[] = []

    for (const event of [...newEvents].reverse()) {
      if (!event.shipmentId) {
        continue
      }

      if (event.eventType === 'webhook_failed') {
        const currentStatus = knownShipmentStatusesRef.current[event.shipmentId] ?? null

        if (!currentStatus) {
          continue
        }

        transitionBatch.push({
          id: `${event.id}-failed-job`,
          reference: event.shipmentReference ?? event.shipmentId.slice(0, 8),
          fromStatus: currentStatus,
          toStatus: 'failed_job',
        })
        continue
      }

      if (event.eventType === 'webhook_requeued') {
        const currentStatus = knownShipmentStatusesRef.current[event.shipmentId] ?? null

        if (!currentStatus) {
          continue
        }

        transitionBatch.push({
          id: `${event.id}-requeued`,
          reference: event.shipmentReference ?? event.shipmentId.slice(0, 8),
          fromStatus: 'failed_job',
          toStatus: currentStatus,
        })
        continue
      }

      const targetStatus = getTransitionStatusFromEvent(event)
      if (!targetStatus) {
        continue
      }

      const previousStatus =
        event.eventType === 'shipment_created'
          ? null
          : knownShipmentStatusesRef.current[event.shipmentId] ?? null

      knownShipmentStatusesRef.current[event.shipmentId] = targetStatus

      if (previousStatus === targetStatus) {
        continue
      }

      transitionBatch.push({
        id: `${event.id}-${targetStatus}`,
        reference: event.shipmentReference ?? event.shipmentId.slice(0, 8),
        fromStatus: previousStatus,
        toStatus: targetStatus,
      })
    }

    setFreshEventIds((current) => {
      const next = { ...current }
      for (const eventId of newEventIds) {
        next[eventId] = true
      }
      return next
    })

    const timeout = window.setTimeout(() => {
      setFreshEventIds((current) => {
        const next = { ...current }
        for (const eventId of newEventIds) {
          delete next[eventId]
        }
        return next
      })
    }, 1800)

    if (transitionBatch.length > 0) {
      setGraphTransitions((current) => [...current, ...transitionBatch].slice(-12))

      const transitionIds = new Set(transitionBatch.map((transition) => transition.id))
      const graphTimeout = window.setTimeout(() => {
        graphTransitionTimeoutsRef.current = graphTransitionTimeoutsRef.current.filter(
          (value) => value !== graphTimeout,
        )
        setGraphTransitions((current) =>
          current.filter((transition) => !transitionIds.has(transition.id)),
        )
      }, 1750)
      graphTransitionTimeoutsRef.current.push(graphTimeout)
    }

    return () => window.clearTimeout(timeout)
  }, [events])

  useEffect(() => {
    if (shipments.length === 0) {
      return
    }

    const nextStatuses = { ...knownShipmentStatusesRef.current }
    for (const shipment of shipments) {
      nextStatuses[shipment.shipmentId] = shipment.currentStatus
    }
    knownShipmentStatusesRef.current = nextStatuses
  }, [shipments])

  useEffect(() => {
    if (!simulatorSummary) {
      metricValuesRef.current = {}
      setBumpedMetricKeys({})
      return
    }

    const hadMetricsBefore = Object.keys(metricValuesRef.current).length > 0
    const nextMetricValues: Partial<Record<SummaryMetricKey, number>> = {}
    const changedKeys: SummaryMetricKey[] = []

    for (const definition of summaryMetricDefinitions) {
      const value = Number(simulatorSummary[definition.key])
      nextMetricValues[definition.key] = value

      if (hadMetricsBefore && metricValuesRef.current[definition.key] !== value) {
        changedKeys.push(definition.key)
      }
    }

    metricValuesRef.current = nextMetricValues

    if (changedKeys.length === 0) {
      return
    }

    setBumpedMetricKeys((current) => {
      const next = { ...current }
      for (const key of changedKeys) {
        next[key] = true
      }
      return next
    })

    const timeout = window.setTimeout(() => {
      setBumpedMetricKeys((current) => {
        const next = { ...current }
        for (const key of changedKeys) {
          delete next[key]
        }
        return next
      })
    }, 700)

    return () => window.clearTimeout(timeout)
  }, [
    simulatorSummary?.activeTotal,
    simulatorSummary?.blockedTotal,
    simulatorSummary?.openExceptions,
    simulatorSummary?.failedJobs,
    simulatorSummary?.manualInterventionRequired,
    simulatorSummary?.completedTotal,
  ])

  return {
    bumpedMetricKeys,
    displayVirtualTimeMs,
    freshEventIds,
    graphTransitions,
    highlightedShipmentIds,
  }
}
