import { useEffect, type ReactNode } from 'react'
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
  updateShipmentApi,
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
import { formatDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'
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
    <label className="flex flex-col items-star gap-2 text-sm">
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

type StatusBadgeSurface = 'default' | 'inverse'

function getStatusBadgeClassName(status: ShipmentStatus, surface: StatusBadgeSurface) {
  if (surface === 'inverse') {
    if (status === 'delivery_failed' || status === 'delayed') {
      return 'border-amber-300/45 bg-amber-300/18 text-amber-100'
    }

    if (status === 'cancelled' || status === 'returned') {
      return 'border-white/25 bg-white/10 text-white'
    }

    if (status === 'delivered') {
      return 'border-emerald-300/45 bg-emerald-300/18 text-emerald-50'
    }

    return 'border-sky-300/40 bg-sky-300/18 text-sky-50'
  }

  if (status === 'delivery_failed' || status === 'delayed') {
    return 'border-amber-300 bg-amber-100 text-amber-950'
  }

  if (status === 'cancelled' || status === 'returned') {
    return 'border-slate-300 bg-slate-100 text-slate-800'
  }

  if (status === 'delivered') {
    return 'border-emerald-300 bg-emerald-100 text-emerald-900'
  }

  return 'border-sky-300 bg-sky-100 text-sky-900'
}

export function StatusBadge({
  status,
  surface = 'default',
  className,
}: {
  status: ShipmentStatus
  surface?: StatusBadgeSurface
  className?: string
}) {
  
  return (
    <Badge
      variant="outline"
      className={cn(
        'capitalize border font-medium shadow-sm',
        getStatusBadgeClassName(status, surface),
        className,
      )}
    >
      {statusLabels[status]}
    </Badge>
  )
}

type ShipmentEditorValues = {
  partnerCode: string
  senderName: string
  senderCity: string
  receiverName: string
  receiverCity: string
  slaHours: number
  packageCount: number
  packageWeightKg: number
  priority: 'standard' | 'express'
  notes: string
}

function getShipmentNotes(metadata: Record<string, unknown>) {
  return typeof metadata.notes === 'string' ? metadata.notes : ''
}

function getShipmentEditorValues(shipment: ShipmentDetail): ShipmentEditorValues {
  return {
    partnerCode: shipment.partnerCode,
    senderName: shipment.senderName,
    senderCity: shipment.senderCity,
    receiverName: shipment.receiverName,
    receiverCity: shipment.receiverCity,
    slaHours: shipment.slaHours,
    packageCount: shipment.packageCount,
    packageWeightKg: shipment.packageWeightKg,
    priority: shipment.priority,
    notes: getShipmentNotes(shipment.metadata),
  }
}

function buildShipmentMetadata(
  currentMetadata: Record<string, unknown>,
  notes: string,
) {
  const nextMetadata = { ...currentMetadata }
  const trimmedNotes = notes.trim()

  if (trimmedNotes) {
    nextMetadata.notes = trimmedNotes
    return nextMetadata
  }

  if (typeof currentMetadata.notes === 'string') {
    delete nextMetadata.notes
  }

  return nextMetadata
}

function getAdditionalShipmentMetadata(metadata: Record<string, unknown>) {
  if (typeof metadata.notes === 'string' || metadata.notes === undefined) {
    const nextMetadata = { ...metadata }
    delete nextMetadata.notes
    return nextMetadata
  }

  return metadata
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
        metadata: buildShipmentMetadata({}, value.notes),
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

export function ShipmentEditCard({
  shipment,
  partners,
  disabled,
}: {
  shipment: ShipmentDetail
  partners: PartnerRecord[]
  disabled?: boolean
}) {
  const queryClient = useQueryClient()
  const mutation = useMutation({
    mutationFn: ({
      shipmentId,
      payload,
    }: {
      shipmentId: string
      payload: Parameters<typeof updateShipmentApi>[1]
    }) => updateShipmentApi(shipmentId, payload),
    onSuccess: async (updatedShipment) => {
      toast.success(`Shipment ${updatedShipment.reference} updated.`)
      form.reset(getShipmentEditorValues(updatedShipment))
      await invalidateOperationalQueries(queryClient, updatedShipment.id)
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  const form = useForm({
    defaultValues: getShipmentEditorValues(shipment),
    onSubmit: async ({ value }) => {
      await mutation.mutateAsync({
        shipmentId: shipment.id,
        payload: {
          partnerCode: value.partnerCode,
          senderName: value.senderName,
          senderCity: value.senderCity,
          receiverName: value.receiverName,
          receiverCity: value.receiverCity,
          slaHours: Number(value.slaHours),
          packageCount: Number(value.packageCount),
          packageWeightKg: Number(value.packageWeightKg),
          priority: value.priority,
          metadata: buildShipmentMetadata(shipment.metadata, value.notes),
        },
      })
    },
  })

  useEffect(() => {
    if (!form.state.isDirty && !mutation.isPending) {
      form.reset(getShipmentEditorValues(shipment))
    }
  }, [form, form.state.isDirty, mutation.isPending, shipment])

  const additionalMetadata = getAdditionalShipmentMetadata(shipment.metadata)

  return (
    <Card className="border border-white/10 bg-white/90 shadow-xl shadow-black/5">
      <CardHeader>
        <CardTitle>Shipment Details</CardTitle>
        <CardDescription>
          Update partner, route, package counts, priority, and operational notes from
          the detail view.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5">
        {disabled ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            Support Coordinator mode is read-only. Switch to Operations Manager to edit
            this shipment.
          </div>
        ) : null}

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

          <div className="grid gap-4 md:grid-cols-2">
            <form.Field
              name="senderName"
              children={(field) => (
                <FieldLabel label="Sender">
                  <Input
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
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

          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="submit"
              disabled={disabled || mutation.isPending || !form.state.isDirty}
            >
              {mutation.isPending ? 'Saving...' : 'Save Changes'}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={mutation.isPending || !form.state.isDirty}
              onClick={() => form.reset(getShipmentEditorValues(shipment))}
            >
              Reset
            </Button>
            {form.state.isDirty ? (
              <span className="text-xs text-muted-foreground">
                Unsaved changes stay local until you save or reset.
              </span>
            ) : null}
          </div>
        </form>

        <div className="grid gap-4 rounded-2xl border border-slate-200 bg-slate-50/80 p-4">
          <div className="grid gap-2 text-sm text-muted-foreground">
            <div>
              <strong className="text-foreground">Reference:</strong> {shipment.reference}
            </div>
            <div>
              <strong className="text-foreground">Created by:</strong>{' '}
              {shipment.createdByName} ({shipment.createdByEmail})
            </div>
            <div>
              <strong className="text-foreground">Created at:</strong>{' '}
              {formatDateTime(shipment.createdAt)}
            </div>
            <div>
              <strong className="text-foreground">Last updated:</strong>{' '}
              {formatDateTime(shipment.updatedAt)}
            </div>
          </div>

          <div className="grid gap-2">
            <div className="text-xs uppercase tracking-[0.24em] text-muted-foreground">
              Additional Metadata
            </div>
            {Object.keys(additionalMetadata).length === 0 ? (
              <p className="text-sm text-muted-foreground">No additional metadata attached.</p>
            ) : (
              <pre className="max-h-48 overflow-auto rounded-2xl bg-background p-3 text-xs text-foreground">
                {JSON.stringify(additionalMetadata, null, 2)}
              </pre>
            )}
          </div>
        </div>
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
