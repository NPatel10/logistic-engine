import { Store } from '@tanstack/store'
import { useStore } from '@tanstack/react-store'

import type {
  ResolutionAction,
  RoleKey,
  ShipmentStatus,
  TimelineKindFilter,
} from '@/lib/constants'

type UiState = {
  demoRole: RoleKey
  shipmentFilters: {
    status: ShipmentStatus | 'all'
    partnerCode: string
    openExceptionOnly: boolean
  }
  timelineFilter: TimelineKindFilter
  simulatorDefaults: {
    partnerCode: string
    status: ShipmentStatus
    reason: string
  }
  exceptionAction: ResolutionAction
}

export const uiStore = new Store<UiState>({
  demoRole: 'operations_manager',
  shipmentFilters: {
    status: 'all',
    partnerCode: 'all',
    openExceptionOnly: false,
  },
  timelineFilter: 'all',
  simulatorDefaults: {
    partnerCode: 'northstar_freight',
    status: 'delivery_failed',
    reason: 'Customer was unavailable at the destination address.',
  },
  exceptionAction: 'retry_delivery',
})

export function useUiStore<TSelected>(
  selector: (state: UiState) => TSelected,
) {
  return useStore(uiStore, selector)
}

export function updateUiStore(updater: (state: UiState) => UiState) {
  uiStore.setState(updater)
}
