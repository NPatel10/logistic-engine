import type { ChangeEventHandler, Dispatch, InputHTMLAttributes, SetStateAction } from "react"
import { formatVirtualClock, type ConfigDraft, type ControlAction } from "./model"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import type { SimulatorBackoffStrategy, SimulatorOverview } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"
import { Slider } from "@/components/ui/slider"
import { Pause, Play, RotateCcw } from "lucide-react"

const probabilityControls = [
  { kind: "outcome", key: "delivered", label: "Delivered" },
  { kind: "outcome", key: "delayed", label: "Delayed" },
  { kind: "outcome", key: "delivery_failed", label: "Delivery Failed" },
  { kind: "outcome", key: "returned", label: "Returned" },
  { kind: "webhook", key: "webhookFailureProbability", label: "Failure" },
] as const

export function SimulatorConfigCard({
  configDraft,
  setConfigDraft,
  canEdit,
  isPending,
  onApply,
  state,
  controlPending,
  onControlAction,
  displayVirtualTimeMs,
}: {
  configDraft: ConfigDraft
  setConfigDraft: Dispatch<SetStateAction<ConfigDraft | null>>
  canEdit: boolean
  isPending: boolean
  onApply: () => void
  state: SimulatorOverview['state']
  controlPending: boolean
  onControlAction: (action: ControlAction) => void
  displayVirtualTimeMs: number
}) {
  const primaryAction = state.lifecycleState === 'running' ? 'pause' : 'start'
  const primaryLabel =
    state.lifecycleState === 'running'
      ? 'Pause'
      : state.lifecycleState === 'paused'
        ? 'Resume'
        : 'Start'

  return (
    <Card className="absolute right-6 top-6 border border-white/20 bg-linear-to-br from-white/95 via-emerald-50 to-slate-100 shadow-xl backdrop-blur-sm">
      <CardHeader>
        <CardTitle>Logistic Operation Simulation</CardTitle>
        <CardDescription>
          Simulate logistic operation to test system under various conditions.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col items-center justify-between gap-2 pb-6 border-b border-black/10">
        {!canEdit ? (
          <div className="rounded-3xl border border-amber-600 bg-amber-50/10 px-4 py-3 text-amber-600">
            Support Coordinator mode can monitor the simulator but cannot change controls, resolve exceptions, or requeue webhooks.
          </div>
        ) : null}
        <div className="w-full flex items-center justify-between gap-2">
          <div>
            <div className="text-xs uppercase tracking-[0.28em] text-black/80">
              Virtual clock
            </div>
            <div className="text-4xl tracking-tight">
              {formatVirtualClock(displayVirtualTimeMs)}
            </div>
          </div>
          <div className="flex gap-1">
            <Button
              size="icon-lg"
              aria-label={primaryLabel}
              disabled={!canEdit || controlPending}
              onClick={() => onControlAction(primaryAction)}
              title={primaryLabel}
            >
              {primaryAction === 'pause' ? (
                <Pause className="size-5 fill-current" strokeWidth={2.25} />
              ) : (
                <Play className="size-5 fill-current" strokeWidth={2.25} />
              )}
            </Button>
            <Button
              size="icon-lg"
              variant="destructive"
              aria-label="Reset"
              disabled={!canEdit || controlPending}
              onClick={() => onControlAction('reset')}
              title="Reset"
            >
              <RotateCcw className="size-5 text-red-500" strokeWidth={3} />
            </Button>
          </div>
        </div>
      </CardContent>
      <CardContent className="grid gap-5">
        <div className="grid gap-1">
          <h3 className="text-md font-extrabold">Creation Controls</h3>
          <ConfigInput
            labelText="Speed Multiplier"
            minValue={1}
            maxValue={3600}
            value={configDraft.speedMultiplier}
            disabled={!canEdit}
            onChange={(event) =>
              setConfigDraft((current) =>
                current
                  ? {
                      ...current,
                      speedMultiplier: Number(event.target.value),
                    }
                  : current,
                )
              }
            />
          <ConfigInput
            labelText="Creation Interval"
            minValue={1}
            maxValue={3600}
            value={configDraft.creationIntervalSeconds}
            disabled={!canEdit}
            onChange={(event) =>
              setConfigDraft((current) =>
                current
                  ? {
                      ...current,
                      creationIntervalSeconds: Number(event.target.value),
                    }
                  : current,
              )
            }
          />
          <ConfigInput
            labelText="Max Active Shipments"
            minValue={1}
            maxValue={200}
            value={configDraft.maxActiveShipments}
            disabled={!canEdit}
            onChange={(event) =>
              setConfigDraft((current) =>
                current
                  ? {
                      ...current,
                      maxActiveShipments: Number(event.target.value),
                    }
                  : current,
              )
            }
          />
        </div>

        <div className="grid gap-1">
          <h3 className="text-md font-extrabold">Outcome Probabilities</h3>
          {probabilityControls.map((control) => {
            const value =
              control.kind === "webhook"
                ? configDraft.webhookFailureProbability
                : configDraft.outcomeProbabilities[control.key]

            return (
              <ConfigSlider
                key={control.key}
                labelText={control.label}
                minValue={0}
                maxValue={100}
                stepValue={1}
                value={value}
                valueDisplay={Math.round(value) + "%"}
                disable={!canEdit}
                onChange={(nextValue) =>
                  setConfigDraft((current) =>
                    current
                      ? control.kind === "webhook"
                        ? {
                            ...current,
                            webhookFailureProbability: Math.round(nextValue[0]) ?? 0,
                          }
                        : {
                            ...current,
                            outcomeProbabilities: {
                              ...current.outcomeProbabilities,
                              [control.key]: Math.round(nextValue[0]) ?? 0,
                            },
                          }
                      : current,
                  )
                }
              />
            )
          })}
        </div>

        <div className="grid gap-1">
          <h3 className="text-md font-extrabold">Failure Recovery</h3>
          <ConfigInput
            labelText="Retry Attempts"
            minValue={1}
            maxValue={10}
            value={configDraft.retryPolicy.attempts}
            disabled={!canEdit}
            onChange={(event) =>
              setConfigDraft((current) =>
                current
                  ? {
                      ...current,
                      retryPolicy: {
                        ...current.retryPolicy,
                        attempts: Number(event.target.value),
                      },
                    }
                  : current,
              )
            }
          />
          <label className="flex gap-2 text-sm items-center justify-between">
            <span>Backoff</span>
            <NativeSelect
              className="w-30 rounded-xs bg-white"
              selectClassName="h-auto rounded-xs py-0.5! text-xs!"
              value={configDraft.retryPolicy.backoffStrategy}
              disabled={!canEdit}
              onChange={(event) =>
                setConfigDraft((current) =>
                  current
                    ? {
                        ...current,
                        retryPolicy: {
                          ...current.retryPolicy,
                          backoffStrategy: event.target.value as SimulatorBackoffStrategy,
                        },
                      }
                    : current,
                )
              }
            >
              <option value="exponential">Exponential</option>
              <option value="fixed">Fixed</option>
            </NativeSelect>
          </label>
          <ConfigSlider
            labelText="Retry Delay"
            minValue={500}
            maxValue={12000}
            stepValue={500}
            value={configDraft.retryPolicy.baseDelayMs}
            valueDisplay={configDraft.retryPolicy.baseDelayMs + "ms"}
            disable={!canEdit}
            onChange={(value) =>
              setConfigDraft((current) =>
                current
                  ? {
                      ...current,
                      retryPolicy: {
                        ...current.retryPolicy,
                        baseDelayMs: value[0] ?? 500,
                      },
                    }
                  : current,
              )
            }
          />
        </div>

        <Button disabled={!canEdit || isPending} onClick={onApply}>
          {isPending ? 'Applying...' : 'Apply Config'}
        </Button>
      </CardContent>
    </Card>
  )
}

type ConfigInputProps = {
  labelText: string
  type?: InputHTMLAttributes<HTMLInputElement>["type"]
  minValue?: number
  maxValue?: number
  value: string | number
  disabled?: boolean
  onChange: ChangeEventHandler<HTMLInputElement>
}

const ConfigInput = ({
  labelText,
  type,
  minValue,
  maxValue,
  value,
  disabled,
  onChange,
}: ConfigInputProps) => {
  return (
    <label className="flex gap-2 text-sm items-center justify-between">
      <span>{labelText}</span>
      <Input
        className="w-30 h-auto rounded-xs py-0! text-xs! bg-white text-right"
        type={type}
        min={minValue}
        max={maxValue}
        value={value}
        disabled={disabled}
        onChange={onChange}
      />
    </label>
  )
}

type ConfigSliderProps = {
  labelText: string;
  minValue: number;
  maxValue: number;
  stepValue: number;
  value: number;
  valueDisplay: string;
  disable?: boolean;
  onChange?: (value: number[]) => void;
}

const ConfigSlider = ({
  labelText,
  minValue,
  maxValue,
  stepValue,
  value,
  valueDisplay,
  disable,
  onChange,
}: ConfigSliderProps) => {
  return (
    <div className="flex gap-2 text-sm items-center justify-between">
      <span>{labelText}</span>
      <div className="w-40 flex items-center justify-between gap-3">
        <Slider
          aria-label={labelText}
          min={minValue}
          max={maxValue}
          step={stepValue}
          value={[value]}
          disabled={disable}
          onValueChange={onChange}
        />
        <span className="text-xs text-muted-foreground">{valueDisplay}</span>
      </div>
    </div>
  )
}
