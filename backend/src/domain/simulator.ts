import type {
  SimulatorBackoffStrategy,
  ShipmentStatus,
} from "@/domain/constants";

export const SIMULATOR_SINGLETON_ID = "default";
export const SIMULATOR_REAL_TICK_MS = 1_000;

export const SIMULATOR_ACTIVE_STATUSES = [
  "created",
  "pickup_scheduled",
  "picked_up",
  "in_transit",
  "out_for_delivery",
  "delayed",
  "delivery_failed",
] as const satisfies ShipmentStatus[];

export const SIMULATOR_TERMINAL_OUTCOMES = [
  "delivered",
  "delayed",
  "delivery_failed",
  "returned",
] as const;
export type SimulatorTerminalOutcome =
  (typeof SIMULATOR_TERMINAL_OUTCOMES)[number];

export type SimulatorOutcomeProbabilities = Record<
  SimulatorTerminalOutcome,
  number
>;

export type SimulatorRetryPolicy = {
  attempts: number;
  baseDelayMs: number;
  backoffStrategy: SimulatorBackoffStrategy;
};

export type SimulatorConfig = {
  speedMultiplier: number;
  creationIntervalSeconds: number;
  maxActiveShipments: number;
  outcomeProbabilities: SimulatorOutcomeProbabilities;
  webhookFailureProbability: number;
  retryPolicy: SimulatorRetryPolicy;
};

export const DEFAULT_SIMULATOR_CONFIG: SimulatorConfig = {
  speedMultiplier: 30,
  creationIntervalSeconds: 20,
  maxActiveShipments: 12,
  outcomeProbabilities: {
    delivered: 55,
    delayed: 20,
    delivery_failed: 15,
    returned: 10,
  },
  webhookFailureProbability: 18,
  retryPolicy: {
    attempts: 4,
    baseDelayMs: 2_500,
    backoffStrategy: "exponential",
  },
};

export const SIMULATOR_DELAYS_MS = {
  pickupScheduled: 6_000,
  pickedUp: 10_000,
  inTransit: 16_000,
  outForDelivery: 12_000,
  terminalOutcome: 18_000,
  recoveredDelivery: 10_000,
} as const;
