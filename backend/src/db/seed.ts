import { sql } from "drizzle-orm";

import { db } from "@/db/client";
import { demoIds } from "@/db/demo-data";
import {
  jobRuns,
  partners,
  roles,
  shipmentExceptions,
  shipments,
  shipmentStatusHistory,
  users,
  webhookEvents,
} from "@/db/schema";
import { logger } from "@/lib/logger";

export async function seedDatabase() {
  await db.execute(sql`
    TRUNCATE TABLE
      simulator_activity_log,
      simulator_events,
      simulator_shipments,
      simulator_state,
      job_runs,
      webhook_events,
      shipment_exceptions,
      shipment_status_history,
      shipments,
      partners,
      users,
      roles
    RESTART IDENTITY CASCADE;
  `);

  await db.insert(roles).values([
    {
      id: demoIds.roles.operationsManager,
      key: "operations_manager",
      name: "Operations Manager",
      description: "Creates shipments and resolves operational exceptions.",
    },
    {
      id: demoIds.roles.supportCoordinator,
      key: "support_coordinator",
      name: "Support Coordinator",
      description: "Monitors exception queues and reviews timelines.",
    },
  ]);

  await db.insert(users).values([
    {
      id: demoIds.users.operationsManager,
      roleId: demoIds.roles.operationsManager,
      name: "Avery Ops",
      email: "ops.manager@demo.local",
    },
    {
      id: demoIds.users.supportCoordinator,
      roleId: demoIds.roles.supportCoordinator,
      name: "Jordan Support",
      email: "support.coordinator@demo.local",
    },
  ]);

  await db.insert(partners).values([
    {
      id: demoIds.partners.acmeExpress,
      code: "acme_express",
      name: "ACME Express",
      webhookSecret: "demo-secret-acme",
    },
    {
      id: demoIds.partners.northstarFreight,
      code: "northstar_freight",
      name: "Northstar Freight",
      webhookSecret: "demo-secret-northstar",
    },
  ]);

  await db.insert(shipments).values([
    {
      id: demoIds.shipments.happyPath,
      reference: "SHP-DEMO-1001",
      carrierPartnerId: demoIds.partners.acmeExpress,
      createdByUserId: demoIds.users.operationsManager,
      currentStatus: "out_for_delivery",
      priority: "express",
      senderName: "Nova Parts",
      senderCity: "Mumbai",
      receiverName: "Blue Tide Retail",
      receiverCity: "Pune",
      slaHours: 36,
      packageCount: 4,
      packageWeightKg: 18,
      metadata: {
        scenario: "happy_path",
        content: "High-priority hardware kits",
      },
    },
    {
      id: demoIds.shipments.exceptionPath,
      reference: "SHP-DEMO-1002",
      carrierPartnerId: demoIds.partners.northstarFreight,
      createdByUserId: demoIds.users.operationsManager,
      currentStatus: "delivery_failed",
      priority: "standard",
      senderName: "Metro Med",
      senderCity: "Delhi",
      receiverName: "Carewell Clinic",
      receiverCity: "Jaipur",
      slaHours: 48,
      packageCount: 2,
      packageWeightKg: 7,
      metadata: {
        scenario: "exception_path",
        content: "Medical supplies",
      },
    },
  ]);

  await db.insert(shipmentStatusHistory).values([
    {
      shipmentId: demoIds.shipments.happyPath,
      fromStatus: null,
      toStatus: "created",
      sourceType: "user",
      reason: "Shipment created from the operations dashboard.",
      actedByUserId: demoIds.users.operationsManager,
      metadata: {},
    },
    {
      shipmentId: demoIds.shipments.happyPath,
      fromStatus: "created",
      toStatus: "pickup_scheduled",
      sourceType: "user",
      reason: "Pickup scheduled with ACME Express.",
      actedByUserId: demoIds.users.operationsManager,
      metadata: {},
    },
    {
      shipmentId: demoIds.shipments.happyPath,
      fromStatus: "pickup_scheduled",
      toStatus: "picked_up",
      sourceType: "partner_webhook",
      reason: "Carrier confirmed pickup.",
      actedByUserId: null,
      metadata: {},
    },
    {
      shipmentId: demoIds.shipments.happyPath,
      fromStatus: "picked_up",
      toStatus: "in_transit",
      sourceType: "partner_webhook",
      reason: "Shipment is now in transit.",
      actedByUserId: null,
      metadata: {},
    },
    {
      shipmentId: demoIds.shipments.happyPath,
      fromStatus: "in_transit",
      toStatus: "out_for_delivery",
      sourceType: "partner_webhook",
      reason: "Final-mile delivery started.",
      actedByUserId: null,
      metadata: {},
    },
    {
      shipmentId: demoIds.shipments.exceptionPath,
      fromStatus: null,
      toStatus: "created",
      sourceType: "user",
      reason: "Shipment created from the operations dashboard.",
      actedByUserId: demoIds.users.operationsManager,
      metadata: {},
    },
    {
      shipmentId: demoIds.shipments.exceptionPath,
      fromStatus: "created",
      toStatus: "pickup_scheduled",
      sourceType: "user",
      reason: "Pickup scheduled with Northstar Freight.",
      actedByUserId: demoIds.users.operationsManager,
      metadata: {},
    },
    {
      shipmentId: demoIds.shipments.exceptionPath,
      fromStatus: "pickup_scheduled",
      toStatus: "picked_up",
      sourceType: "partner_webhook",
      reason: "Carrier confirmed pickup.",
      actedByUserId: null,
      metadata: {},
    },
    {
      shipmentId: demoIds.shipments.exceptionPath,
      fromStatus: "picked_up",
      toStatus: "in_transit",
      sourceType: "partner_webhook",
      reason: "Shipment is now in transit.",
      actedByUserId: null,
      metadata: {},
    },
    {
      shipmentId: demoIds.shipments.exceptionPath,
      fromStatus: "in_transit",
      toStatus: "out_for_delivery",
      sourceType: "partner_webhook",
      reason: "Final-mile delivery started.",
      actedByUserId: null,
      metadata: {},
    },
    {
      shipmentId: demoIds.shipments.exceptionPath,
      fromStatus: "out_for_delivery",
      toStatus: "delivery_failed",
      sourceType: "partner_webhook",
      reason: "Carrier reported failed delivery attempt.",
      actedByUserId: null,
      metadata: {},
    },
  ]);

  await db.insert(shipmentExceptions).values([
    {
      id: demoIds.exceptions.deliveryFailed,
      shipmentId: demoIds.shipments.exceptionPath,
      type: "delivery_failed",
      status: "open",
      title: "Delivery attempt failed",
      description:
        "Carrier reported customer unavailable. Retry or reschedule is required.",
      openedFromStatus: "delivery_failed",
    },
  ]);

  await db.insert(webhookEvents).values([
    {
      id: demoIds.webhooks.deliveryFailed,
      partnerId: demoIds.partners.northstarFreight,
      shipmentId: demoIds.shipments.exceptionPath,
      externalEventId: "carrier_evt_delivery_failed_1002",
      idempotencyKey: "northstar_freight:carrier_evt_delivery_failed_1002",
      eventType: "delivery_failed",
      status: "processed",
      payload: {
        eventId: "carrier_evt_delivery_failed_1002",
        shipmentReference: "SHP-DEMO-1002",
        status: "delivery_failed",
        reason: "Customer was unavailable at the destination address.",
      },
    },
  ]);

  await db.insert(jobRuns).values([
    {
      id: demoIds.jobRuns.failedRetry,
      queueName: "retry-jobs",
      jobName: "requeue_webhook",
      jobId: "seeded-failed-job",
      shipmentId: demoIds.shipments.exceptionPath,
      webhookEventId: demoIds.webhooks.deliveryFailed,
      status: "failed",
      attemptNumber: 3,
      failureReason: "Carrier endpoint kept returning temporary failure.",
      payload: {
        webhookEventId: demoIds.webhooks.deliveryFailed,
      },
      executedAt: new Date(Date.now() - 1000 * 60 * 12),
      finishedAt: new Date(Date.now() - 1000 * 60 * 11),
    },
  ]);

  logger.info("Demo database seed completed.");
}

await seedDatabase();
