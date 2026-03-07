import {
  EXCEPTION_TYPE_LABELS,
  type EventSourceType,
  type ExceptionType,
  type ResolutionAction,
  type ShipmentStatus,
} from "@/domain/constants";
import { ApiError } from "@/lib/errors";

type TransitionRule = {
  to: ShipmentStatus;
  sourceTypes: EventSourceType[];
};

const transitionRules: Record<ShipmentStatus, TransitionRule[]> = {
  created: [
    {
      to: "pickup_scheduled",
      sourceTypes: ["user", "system", "background_worker"],
    },
    { to: "cancelled", sourceTypes: ["user", "system", "background_worker"] },
  ],
  pickup_scheduled: [
    {
      to: "picked_up",
      sourceTypes: ["user", "partner_webhook", "system", "background_worker"],
    },
    { to: "cancelled", sourceTypes: ["user", "system", "background_worker"] },
  ],
  picked_up: [
    {
      to: "in_transit",
      sourceTypes: ["user", "partner_webhook", "system", "background_worker"],
    },
    {
      to: "delayed",
      sourceTypes: ["user", "partner_webhook", "system", "background_worker"],
    },
    {
      to: "returned",
      sourceTypes: ["user", "partner_webhook", "system", "background_worker"],
    },
  ],
  in_transit: [
    {
      to: "out_for_delivery",
      sourceTypes: ["user", "partner_webhook", "system", "background_worker"],
    },
    {
      to: "delayed",
      sourceTypes: ["user", "partner_webhook", "system", "background_worker"],
    },
    {
      to: "returned",
      sourceTypes: ["user", "partner_webhook", "system", "background_worker"],
    },
  ],
  out_for_delivery: [
    {
      to: "delivered",
      sourceTypes: ["user", "partner_webhook", "system", "background_worker"],
    },
    {
      to: "delayed",
      sourceTypes: ["user", "partner_webhook", "system", "background_worker"],
    },
    {
      to: "delivery_failed",
      sourceTypes: ["user", "partner_webhook", "system", "background_worker"],
    },
    {
      to: "returned",
      sourceTypes: ["user", "partner_webhook", "system", "background_worker"],
    },
  ],
  delivered: [],
  delayed: [
    { to: "in_transit", sourceTypes: ["user", "system", "background_worker"] },
    {
      to: "out_for_delivery",
      sourceTypes: ["user", "partner_webhook", "system", "background_worker"],
    },
    {
      to: "delivery_failed",
      sourceTypes: ["user", "partner_webhook", "system", "background_worker"],
    },
    { to: "cancelled", sourceTypes: ["user", "system", "background_worker"] },
  ],
  delivery_failed: [
    {
      to: "out_for_delivery",
      sourceTypes: ["user", "system", "background_worker"],
    },
    {
      to: "returned",
      sourceTypes: ["user", "partner_webhook", "system", "background_worker"],
    },
    { to: "cancelled", sourceTypes: ["user", "system", "background_worker"] },
  ],
  returned: [],
  cancelled: [],
};

export function getAllowedTransitions(
  fromStatus: ShipmentStatus,
  sourceType?: EventSourceType,
) {
  const rules = transitionRules[fromStatus] ?? [];

  if (!sourceType) {
    return rules.map((rule) => rule.to);
  }

  return rules
    .filter((rule) => rule.sourceTypes.includes(sourceType))
    .map((rule) => rule.to);
}

export function assertTransitionAllowed(params: {
  fromStatus: ShipmentStatus;
  toStatus: ShipmentStatus;
  sourceType: EventSourceType;
}) {
  const allowedTransitions = getAllowedTransitions(
    params.fromStatus,
    params.sourceType,
  );

  if (!allowedTransitions.includes(params.toStatus)) {
    throw new ApiError(
      409,
      `Invalid transition from ${params.fromStatus} to ${params.toStatus} for ${params.sourceType}.`,
    );
  }
}

export function getAutomaticExceptionForStatus(
  status: ShipmentStatus,
): null | {
  type: ExceptionType;
  title: string;
  description: string;
} {
  if (status === "delayed") {
    return {
      type: "delayed",
      title: "Shipment delayed in workflow",
      description:
        "The carrier reported a delay and the shipment requires operational follow-up.",
    };
  }

  if (status === "delivery_failed") {
    return {
      type: "delivery_failed",
      title: "Delivery attempt failed",
      description:
        "The carrier failed to complete delivery and the shipment needs recovery action.",
    };
  }

  return null;
}

export function getResolutionTargetStatus(params: {
  currentStatus: ShipmentStatus;
  action: ResolutionAction;
}): ShipmentStatus {
  if (params.action === "cancel_shipment") {
    return "cancelled";
  }

  if (params.action === "retry_delivery") {
    return "out_for_delivery";
  }

  if (
    params.currentStatus === "created" ||
    params.currentStatus === "pickup_scheduled"
  ) {
    return "pickup_scheduled";
  }

  return "out_for_delivery";
}

export function isAttentionStatus(status: ShipmentStatus) {
  return status === "delayed" || status === "delivery_failed";
}

export function getExceptionSummary(type: ExceptionType) {
  return EXCEPTION_TYPE_LABELS[type];
}
