export const openApiDocument = {
  openapi: "3.1.0",
  info: {
    title: "Logistics Workflow Engine API",
    version: "1.0.0",
    description:
      "Express API for shipment workflows, partner webhooks, exceptions, job visibility, and an ops dashboard demo.",
  },
  servers: [
    {
      url: "http://localhost:8080/api",
      description: "Local development server",
    },
  ],
  tags: [
    { name: "Dashboard" },
    { name: "Shipments" },
    { name: "Exceptions" },
    { name: "Webhooks" },
    { name: "Jobs" },
    { name: "Auth" },
  ],
  paths: {
    "/dashboard/summary": {
      get: {
        tags: ["Dashboard"],
        summary: "Get dashboard metrics",
      },
    },
    "/metadata": {
      get: {
        tags: ["Dashboard"],
        summary: "Get partners, roles, demo users, and workflow constants",
      },
    },
    "/auth/me": {
      get: {
        tags: ["Auth"],
        summary: "Resolve the current seeded demo user",
      },
    },
    "/shipments": {
      get: {
        tags: ["Shipments"],
        summary: "List shipments with operational filters",
      },
      post: {
        tags: ["Shipments"],
        summary: "Create a shipment",
      },
    },
    "/shipments/{shipmentId}": {
      get: {
        tags: ["Shipments"],
        summary: "Get shipment details",
      },
    },
    "/shipments/{shipmentId}/transition": {
      post: {
        tags: ["Shipments"],
        summary: "Move a shipment through a valid workflow transition",
      },
    },
    "/shipments/{shipmentId}/timeline": {
      get: {
        tags: ["Shipments"],
        summary: "Get the combined shipment timeline",
      },
    },
    "/exceptions": {
      get: {
        tags: ["Exceptions"],
        summary: "List shipment exceptions",
      },
    },
    "/exceptions/{exceptionId}/resolve": {
      post: {
        tags: ["Exceptions"],
        summary: "Resolve an open shipment exception",
      },
    },
    "/webhooks/carriers/{partnerCode}": {
      post: {
        tags: ["Webhooks"],
        summary: "Ingest a carrier webhook event",
      },
    },
    "/jobs/failed": {
      get: {
        tags: ["Jobs"],
        summary: "List current unresolved failed worker jobs",
      },
    },
    "/jobs/webhooks/{webhookEventId}/requeue": {
      post: {
        tags: ["Jobs"],
        summary: "Requeue a webhook event for background retry",
      },
    },
  },
} as const;
