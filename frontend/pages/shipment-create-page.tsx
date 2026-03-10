import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'

import { getMetadata } from '@/lib/api'
import { usePageHeader } from '@/components/layout'
import { useUiStore } from '@/store/ui-store'
import { ShipmentCreateCard } from '@/components/forms'
import { Button } from '@/components/ui/button'

export function ShipmentCreatePage() {
  usePageHeader(
    'Create shipment.',
    'Register a new shipment with partner, route, and workflow metadata before execution starts.',
  )

  const navigate = useNavigate()
  const role = useUiStore((state) => state.demoRole)
  const metadataQuery = useQuery({
    queryKey: ['metadata'],
    queryFn: getMetadata,
    staleTime: 60_000,
  })

  return (
    <div className="grid gap-6">
      <Button asChild variant="outline" className="w-fit">
        <Link to="/shipments">Back to shipments</Link>
      </Button>

      {role !== 'operations_manager' ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          Support Coordinator mode is read-only. Switch to Operations Manager to create shipments.
        </div>
      ) : null}

      {metadataQuery.data ? (
        <ShipmentCreateCard
          partners={metadataQuery.data.partners}
          disabled={role !== 'operations_manager'}
          onCreated={(shipment) => navigate(`/shipments/${shipment.id}`)}
        />
      ) : (
        <div className="p-6 text-sm text-muted-foreground">Loading shipment form...</div>
      )}
    </div>
  )
}
