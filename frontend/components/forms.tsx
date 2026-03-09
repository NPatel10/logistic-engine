import type { ReactNode } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm } from '@tanstack/react-form'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'

import {
  type PartnerRecord,
  type ShipmentDetail,
  type ShipmentExceptionRecord,
  createShipmentApi,
  invalidateOperationalQueries,
  resolveExceptionApi,
  simulateWebhookApi,
  transitionShipmentApi,
} from '@/lib/api'
import {
  resolutionLabels,
  shipmentPriorities,
  statusLabels,
  type ShipmentStatus,
} from '@/lib/constants'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useUiStore } from '@/store/ui-store'

function FieldLabel({
  label,
  description,
  children,
}: {
  label: string
  description?: string
  children: ReactNode
}) {
  return (
    <label className="grid gap-2 text-sm">
      <span className="font-medium text-foreground">{label}</span>
      {children}
      {description ? (
        <span className="text-xs text-muted-foreground">{description}</span>
      ) : null}
    </label>
  )
}

function SelectInput({
  value,
  onChange,
  options,
  disabled,
}: {
  value: string
  onChange: (value: string) => void
  options: Array<{ label: string; value: string }>
  disabled?: boolean
}) {
  return (
    <select
      className="h-8 w-full rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      disabled={disabled}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  )
}

export function StatusBadge({ status }: { status: ShipmentStatus }) {
  const variant =
    status === 'delivery_failed' || status === 'delayed'
      ? 'destructive'
      : status === 'cancelled' || status === 'returned'
        ? 'outline'
        : status === 'delivered'
          ? 'default'
          : 'secondary'

  return (
    <Badge variant={variant} className="capitalize">
      {statusLabels[status]}
    </Badge>
  )
}

export function ShipmentCreateCard({
  partners,
  onCreated,
  disabled,
}: {
  partners: PartnerRecord[]
  onCreated?: (shipment: ShipmentDetail) => void
  disabled?: boolean
}) {
  const queryClient = useQueryClient()
  const mutation = useMutation({
    mutationFn: createShipmentApi,
    onSuccess: async (shipment) => {
      toast.success(`Shipment ${shipment.reference} created.`)
      await invalidateOperationalQueries(queryClient, shipment.id)
      onCreated?.(shipment)
      form.reset()
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  const form = useForm({
    defaultValues: {
      reference: '',
      partnerCode: partners[0]?.code ?? 'acme_express',
      senderName: '',
      senderCity: '',
      receiverName: '',
      receiverCity: '',
      slaHours: 36,
      packageCount: 1,
      packageWeightKg: 5,
      priority: 'express' as 'standard' | 'express',
      notes: 'Portfolio demo shipment',
    },
    onSubmit: async ({ value }) => {
      await mutation.mutateAsync({
        reference: value.reference || undefined,
        partnerCode: value.partnerCode,
        senderName: value.senderName,
        senderCity: value.senderCity,
        receiverName: value.receiverName,
        receiverCity: value.receiverCity,
        slaHours: Number(value.slaHours),
        packageCount: Number(value.packageCount),
        packageWeightKg: Number(value.packageWeightKg),
        priority: value.priority,
        metadata: value.notes ? { notes: value.notes } : undefined,
      })
    },
  })

  return (
    <Card className="border border-white/10 bg-white/90 shadow-xl shadow-black/5 backdrop-blur">
      <CardHeader>
        <CardTitle>Create Shipment</CardTitle>
        <CardDescription>
          TanStack Form-backed creation flow for the demo operator path.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            event.stopPropagation()
            void form.handleSubmit()
          }}
        >
          <div className="grid gap-4 md:grid-cols-2">
            <form.Field
              name="reference"
              children={(field) => (
                <FieldLabel
                  label="Reference"
                  description="Optional. Leave blank to auto-generate."
                >
                  <Input
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                    placeholder="SHP-DEMO-1003"
                    disabled={disabled || mutation.isPending}
                  />
                </FieldLabel>
              )}
            />
            <form.Field
              name="partnerCode"
              children={(field) => (
                <FieldLabel label="Carrier Partner">
                  <SelectInput
                    value={field.state.value}
                    onChange={field.handleChange}
                    disabled={disabled || mutation.isPending}
                    options={partners.map((partner) => ({
                      label: partner.name,
                      value: partner.code,
                    }))}
                  />
                </FieldLabel>
              )}
            />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <form.Field
              name="senderName"
              children={(field) => (
                <FieldLabel label="Sender">
                  <Input
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                    placeholder="Nova Parts"
                    disabled={disabled || mutation.isPending}
                  />
                </FieldLabel>
              )}
            />
            <form.Field
              name="senderCity"
              children={(field) => (
                <FieldLabel label="Sender City">
                  <Input
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                    placeholder="Mumbai"
                    disabled={disabled || mutation.isPending}
                  />
                </FieldLabel>
              )}
            />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <form.Field
              name="receiverName"
              children={(field) => (
                <FieldLabel label="Receiver">
                  <Input
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                    placeholder="Blue Tide Retail"
                    disabled={disabled || mutation.isPending}
                  />
                </FieldLabel>
              )}
            />
            <form.Field
              name="receiverCity"
              children={(field) => (
                <FieldLabel label="Receiver City">
                  <Input
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                    placeholder="Pune"
                    disabled={disabled || mutation.isPending}
                  />
                </FieldLabel>
              )}
            />
          </div>

          <div className="grid gap-4 md:grid-cols-4">
            <form.Field
              name="slaHours"
              children={(field) => (
                <FieldLabel label="SLA Hours">
                  <Input
                    type="number"
                    value={String(field.state.value)}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(Number(event.target.value))}
                    min={1}
                    disabled={disabled || mutation.isPending}
                  />
                </FieldLabel>
              )}
            />
            <form.Field
              name="packageCount"
              children={(field) => (
                <FieldLabel label="Packages">
                  <Input
                    type="number"
                    value={String(field.state.value)}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(Number(event.target.value))}
                    min={1}
                    disabled={disabled || mutation.isPending}
                  />
                </FieldLabel>
              )}
            />
            <form.Field
              name="packageWeightKg"
              children={(field) => (
                <FieldLabel label="Weight (kg)">
                  <Input
                    type="number"
                    value={String(field.state.value)}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(Number(event.target.value))}
                    min={1}
                    disabled={disabled || mutation.isPending}
                  />
                </FieldLabel>
              )}
            />
            <form.Field
              name="priority"
              children={(field) => (
                <FieldLabel label="Priority">
                  <SelectInput
                    value={field.state.value}
                    onChange={(value) => field.handleChange(value as 'standard' | 'express')}
                    disabled={disabled || mutation.isPending}
                    options={shipmentPriorities.map((priority) => ({
                      label: priority === 'express' ? 'Express' : 'Standard',
                      value: priority,
                    }))}
                  />
                </FieldLabel>
              )}
            />
          </div>

          <form.Field
            name="notes"
            children={(field) => (
              <FieldLabel label="Operational Notes">
                <Textarea
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                  placeholder="High-priority components for next-day delivery."
                  disabled={disabled || mutation.isPending}
                />
              </FieldLabel>
            )}
          />

          <Button type="submit" disabled={disabled || mutation.isPending}>
            {mutation.isPending ? 'Creating...' : 'Create Shipment'}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}

export function ShipmentTransitionCard({
  shipment,
  disabled,
}: {
  shipment: ShipmentDetail
  disabled?: boolean
}) {
  const queryClient = useQueryClient()
  const mutation = useMutation({
    mutationFn: (payload: { nextStatus: ShipmentStatus; reason: string }) =>
      transitionShipmentApi(shipment.id, payload),
    onSuccess: async () => {
      toast.success(`Shipment moved to ${statusLabels[form.state.values.nextStatus]}.`)
      await invalidateOperationalQueries(queryClient, shipment.id)
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  const form = useForm({
    defaultValues: {
      nextStatus:
        shipment.availableUserTransitions[0] ?? shipment.currentStatus,
      reason: `Move shipment to the next operational step from ${shipment.currentStatus}.`,
    },
    onSubmit: async ({ value }) => {
      await mutation.mutateAsync(value)
    },
  })

  return (
    <Card className="border border-white/10 bg-white/90 shadow-xl shadow-black/5">
      <CardHeader>
        <CardTitle>Transition Shipment</CardTitle>
        <CardDescription>
          Valid transitions are enforced by the backend workflow engine.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {shipment.availableUserTransitions.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            This shipment is in a terminal state. No manual transition is available.
          </p>
        ) : (
          <form
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              event.stopPropagation()
              void form.handleSubmit()
            }}
          >
            <form.Field
              name="nextStatus"
              children={(field) => (
                <FieldLabel label="Next Status">
                  <SelectInput
                    value={field.state.value}
                    onChange={(value) => field.handleChange(value as ShipmentStatus)}
                    disabled={disabled || mutation.isPending}
                    options={shipment.availableUserTransitions.map((status) => ({
                      label: statusLabels[status],
                      value: status,
                    }))}
                  />
                </FieldLabel>
              )}
            />
            <form.Field
              name="reason"
              children={(field) => (
                <FieldLabel label="Reason">
                  <Textarea
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                    disabled={disabled || mutation.isPending}
                  />
                </FieldLabel>
              )}
            />
            <Button type="submit" disabled={disabled || mutation.isPending}>
              {mutation.isPending ? 'Updating...' : 'Apply Transition'}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  )
}

export function ExceptionResolutionCard({
  exception,
  shipmentId,
  disabled,
}: {
  exception: ShipmentExceptionRecord
  shipmentId: string
  disabled?: boolean
}) {
  const preferredAction = useUiStore((state) => state.exceptionAction)
  const queryClient = useQueryClient()
  const mutation = useMutation({
    mutationFn: (payload: { action: 'reschedule' | 'retry_delivery' | 'cancel_shipment'; notes?: string }) =>
      resolveExceptionApi(exception.id, payload),
    onSuccess: async (response) => {
      toast.success(
        response.followUpScheduled
          ? 'Exception resolved and follow-up delivery job scheduled.'
          : 'Exception resolved.',
      )
      await invalidateOperationalQueries(queryClient, shipmentId)
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  const form = useForm({
    defaultValues: {
      action: preferredAction,
      notes: `Resolve ${exception.title.toLowerCase()} from the operations dashboard.`,
    },
    onSubmit: async ({ value }) => {
      await mutation.mutateAsync(value)
    },
  })

  return (
    <Card size="sm" className="border border-amber-200/50 bg-amber-50/80">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm">
          <Badge variant="destructive">{exception.type.replaceAll('_', ' ')}</Badge>
          {exception.title}
        </CardTitle>
        <CardDescription>{exception.description}</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            event.stopPropagation()
            void form.handleSubmit()
          }}
        >
          <form.Field
            name="action"
            children={(field) => (
              <FieldLabel label="Resolution Action">
                <SelectInput
                  value={field.state.value}
                  onChange={(value) =>
                    field.handleChange(
                      value as 'reschedule' | 'retry_delivery' | 'cancel_shipment',
                    )
                  }
                  disabled={disabled || mutation.isPending}
                  options={Object.entries(resolutionLabels).map(([value, label]) => ({
                    label,
                    value,
                  }))}
                />
              </FieldLabel>
            )}
          />
          <form.Field
            name="notes"
            children={(field) => (
              <FieldLabel label="Resolution Notes">
                <Textarea
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                  disabled={disabled || mutation.isPending}
                />
              </FieldLabel>
            )}
          />
          <Button type="submit" disabled={disabled || mutation.isPending}>
            {mutation.isPending ? 'Resolving...' : 'Resolve Exception'}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}

export function WebhookSimulatorCard({
  partners,
  defaultShipmentReference,
}: {
  partners: PartnerRecord[]
  defaultShipmentReference?: string
}) {
  const simulatorDefaults = useUiStore((state) => state.simulatorDefaults)
  const queryClient = useQueryClient()
  const mutation = useMutation({
    mutationFn: ({
      partnerCode,
      shipmentReference,
      status,
      reason,
    }: {
      partnerCode: string
      shipmentReference: string
      status: ShipmentStatus
      reason: string
    }) =>
      simulateWebhookApi(partnerCode, {
        eventId: crypto.randomUUID(),
        shipmentReference,
        status,
        reason,
      }),
    onSuccess: async (response) => {
      toast.success(
        response.duplicate
          ? 'Webhook was already seen. Existing event retained.'
          : 'Webhook queued for worker processing.',
      )
      await invalidateOperationalQueries(queryClient)
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  const form = useForm({
    defaultValues: {
      partnerCode: partners.find((partner) => partner.code === simulatorDefaults.partnerCode)?.code ?? partners[0]?.code ?? 'northstar_freight',
      shipmentReference: defaultShipmentReference ?? 'SHP-DEMO-1002',
      status: simulatorDefaults.status,
      reason: simulatorDefaults.reason,
    },
    onSubmit: async ({ value }) => {
      await mutation.mutateAsync(value)
    },
  })

  return (
    <Card className="border border-white/10 bg-slate-950 text-slate-50 shadow-2xl shadow-slate-900/25">
      <CardHeader>
        <CardTitle>Manual Event Injector</CardTitle>
        <CardDescription className="text-slate-300">
          Trigger partner updates without leaving the UI. This feeds the BullMQ worker path but stays outside the live simulator board.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            event.stopPropagation()
            void form.handleSubmit()
          }}
        >
          <form.Field
            name="partnerCode"
            children={(field) => (
              <FieldLabel label="Partner">
                <SelectInput
                  value={field.state.value}
                  onChange={field.handleChange}
                  disabled={mutation.isPending}
                  options={partners.map((partner) => ({
                    label: partner.name,
                    value: partner.code,
                  }))}
                />
              </FieldLabel>
            )}
          />
          <form.Field
            name="shipmentReference"
            children={(field) => (
              <FieldLabel label="Shipment Reference">
                <Input
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                  disabled={mutation.isPending}
                  placeholder="SHP-DEMO-1002"
                />
              </FieldLabel>
            )}
          />
          <div className="grid gap-4 md:grid-cols-2">
            <form.Field
              name="status"
              children={(field) => (
                <FieldLabel label="Reported Status">
                  <SelectInput
                    value={field.state.value}
                    onChange={(value) => field.handleChange(value as ShipmentStatus)}
                    disabled={mutation.isPending}
                    options={Object.entries(statusLabels).map(([value, label]) => ({
                      label,
                      value,
                    }))}
                  />
                </FieldLabel>
              )}
            />
            <div className="rounded-xl border border-white/10 bg-white/5 p-3 text-xs text-slate-300">
              Use `delivery_failed` or `delayed` to open an exception automatically after the worker processes the event.
            </div>
          </div>
          <form.Field
            name="reason"
            children={(field) => (
              <FieldLabel label="Reason">
                <Textarea
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                  disabled={mutation.isPending}
                />
              </FieldLabel>
            )}
          />
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? 'Queueing...' : 'Send Webhook Event'}
            </Button>
            <Link
              to="/exceptions"
              className="text-sm text-slate-300 underline-offset-4 hover:text-white hover:underline"
            >
              View exceptions queue
            </Link>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
