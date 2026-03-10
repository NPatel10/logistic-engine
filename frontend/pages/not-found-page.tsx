import { Link } from 'react-router-dom'

import { usePageHeader } from '@/components/layout'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'

export function NotFoundPage() {
  usePageHeader(
    'Route not found.',
    'The requested page does not exist in this demo shell.',
  )

  return (
    <Card className="border border-white/10 bg-white/90 shadow-xl shadow-black/5">
      <CardHeader>
        <CardTitle>Route not found</CardTitle>
        <CardDescription>
          The requested page does not exist in this demo shell.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Link to="/" className="text-sky-700 underline-offset-4 hover:underline">
          Return to dashboard
        </Link>
      </CardContent>
    </Card>
  )
}
