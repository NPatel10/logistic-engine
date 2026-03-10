import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'

import { getMetadata, getShipments } from '@/lib/api'
import { usePageHeader } from '@/components/layout'
import { statusLabels } from '@/lib/constants'
import { updateUiStore, useUiStore } from '@/store/ui-store'
import { ShipmentTable } from '@/components/ops-ui'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'

export function ShipmentsPage() {
  usePageHeader(
    'Shipments operations queue.',
    'Filter active shipments by status, partner, and exception state, then drill into the workflow detail.',
  )

  const role = useUiStore((state) => state.demoRole)
  const metadataQuery = useQuery({
    queryKey: ['metadata'],
    queryFn: getMetadata,
    staleTime: 60_000,
  })
  const filters = useUiStore((state) => state.shipmentFilters)
  const shipmentsQuery = useQuery({
    queryKey: ['shipments', filters],
    queryFn: () =>
      getShipments({
        status: filters.status === 'all' ? undefined : filters.status,
        partnerCode: filters.partnerCode === 'all' ? undefined : filters.partnerCode,
        openExceptionOnly: filters.openExceptionOnly,
      }),
    refetchInterval: 8_000,
  })

  return (
    <div className="grid gap-6">
      <Card className="border border-white/10 bg-white/90 shadow-xl shadow-black/5">
        <CardHeader>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <CardTitle>Shipments List</CardTitle>
              <CardDescription>
                Filter by workflow state, partner, and operational attention.
              </CardDescription>
            </div>
            {role === 'operations_manager' ? (
              <Button asChild>
                <Link to="/shipments/create">Create shipment</Link>
              </Button>
            ) : (
              <Button disabled>Create shipment</Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="grid gap-4">
          {role !== 'operations_manager' ? (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              Support Coordinator mode is read-only. Switch to Operations Manager to create shipments.
            </div>
          ) : null}
          <div className="grid items-end gap-4 md:grid-cols-[1fr_1fr_auto]">
            <label className="grid gap-2 text-sm">
              <span className="font-medium">Status Filter</span>
              <select
                className="h-10 rounded-xl border border-input bg-background px-3"
                value={filters.status}
                onChange={(event) => {
                  updateUiStore((state) => ({
                    ...state,
                    shipmentFilters: {
                      ...state.shipmentFilters,
                      status: event.target.value as typeof state.shipmentFilters.status,
                    },
                  }))
                }}
              >
                <option value="all">All statuses</option>
                {Object.entries(statusLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-2 text-sm">
              <span className="font-medium">Partner Filter</span>
              <select
                className="h-10 rounded-xl border border-input bg-background px-3"
                value={filters.partnerCode}
                onChange={(event) => {
                  updateUiStore((state) => ({
                    ...state,
                    shipmentFilters: {
                      ...state.shipmentFilters,
                      partnerCode: event.target.value,
                    },
                  }))
                }}
              >
                <option value="all">All partners</option>
                {(metadataQuery.data?.partners ?? []).map((partner) => (
                  <option key={partner.code} value={partner.code}>
                    {partner.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="h-11 flex items-end gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm">
              <input
                type="checkbox"
                checked={filters.openExceptionOnly}
                onChange={(event) => {
                  updateUiStore((state) => ({
                    ...state,
                    shipmentFilters: {
                      ...state.shipmentFilters,
                      openExceptionOnly: event.target.checked,
                    },
                  }))
                }}
              />
              <span>Open exceptions only</span>
            </label>
          </div>

          {shipmentsQuery.isLoading ? (
            <p className="text-sm text-muted-foreground">Loading shipments...</p>
          ) : shipmentsQuery.data && shipmentsQuery.data.length > 0 ? (
            <ShipmentTable shipments={shipmentsQuery.data} />
          ) : (
            <p className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-muted-foreground">
              No shipments match the current filters.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
