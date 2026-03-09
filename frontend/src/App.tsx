import { Route, Routes } from 'react-router-dom'

import { AppLayout } from '@/components/layout'
import { DashboardPage } from '@/pages/dashboard-page'
import { ExceptionsPage } from '@/pages/exceptions-page'
import { ManualEventsPage } from '@/pages/manual-events-page'
import { NotFoundPage } from '@/pages/not-found-page'
import { ShipmentCreatePage } from '@/pages/shipment-create-page'
import { ShipmentDetailPage } from '@/pages/shipment-detail-page'
import { ShipmentsPage } from '@/pages/shipments-page'
import { SimulatorPage } from '@/pages/simulator-page'

export default function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<DashboardPage />} />
        <Route path="/shipments" element={<ShipmentsPage />} />
        <Route path="/shipments/create" element={<ShipmentCreatePage />} />
        <Route path="/shipments/:shipmentId" element={<ShipmentDetailPage />} />
        <Route path="/exceptions" element={<ExceptionsPage />} />
        <Route path="/simulator" element={<SimulatorPage />} />
        <Route path="/manual-events" element={<ManualEventsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
