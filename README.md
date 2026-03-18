# Logistics Workflow Engine

> A backend-first logistics control system for shipment lifecycle rules, carrier webhooks, exception recovery, retries, and a full operational timeline.

This project is built around a simple constraint: shipment updates should not depend on loose UI behavior or manual status edits.

Instead, the backend owns the workflow. Shipments move through explicit transition rules, partner events are processed asynchronously, failures open exceptions automatically, and every meaningful action becomes part of an audit-friendly history.

## Why This Project Is Interesting

This is not a generic shipment CRUD app. It is an operations-focused workflow engine designed to demonstrate:

- backend-enforced shipment state transitions
- carrier webhook ingestion with idempotent processing
- BullMQ workers and retry behavior for operational reliability
- automatic exception creation for `delayed` and `delivery_failed` scenarios
- manual recovery flows such as exception resolution and job requeue
- a live simulator that creates realistic shipment traffic and failure paths
- a combined shipment timeline that explains what happened, when, and why

## The Problem It Solves

In real logistics systems, shipment updates often come from multiple sources at different times: operators, carrier systems, retries, and internal follow-up jobs. That creates two common failure modes:

- invalid state changes such as jumping directly from `created` to `delivered`
- poor traceability when a team cannot explain why a shipment changed state

This project solves that by pushing workflow control into the backend. The API and workers are responsible for validating transitions, storing inbound partner events, opening exceptions when things go wrong, and preserving a readable operational history.

## How The Workflow Engine Works

At a high level, one shipment moves through the system like this:

1. An operator creates a shipment, and the system stores the initial `created` state plus the first history event.
2. Manual transitions go through backend workflow rules, so only valid next states are allowed.
3. Carrier updates arrive through webhook endpoints and are stored first before background processing begins.
4. A BullMQ worker picks up the webhook job, applies the transition, and records the job result.
5. If the webhook reports `delayed` or `delivery_failed`, the system opens an exception automatically.
6. An operator resolves the exception by rescheduling, retrying delivery, cancelling, or manually requeueing failed processing.
7. The shipment timeline shows the full sequence across user actions, partner events, exceptions, and worker jobs.

The important point is that the frontend does not get to decide the workflow. It only triggers actions and displays the resulting state.

## What The Demo Shows

1. Create a shipment from the ops dashboard.
2. Move it through valid states like `pickup_scheduled`, `picked_up`, and `in_transit`.
3. Receive a partner webhook update.
4. Open an exception automatically when delivery is delayed or fails.
5. Resolve the exception or requeue failed background work.
6. Inspect the full shipment timeline across user, system, partner, and worker actions.

The product currently supports seeded demo roles:

- `Operations Manager`: full control over shipment actions, simulator controls, and recovery flows
- `Support Coordinator`: read-only visibility into operations, timelines, and simulator activity

## Architecture At A Glance

```mermaid
flowchart LR
  User[Operations UI User] --> Web[React Dashboard]
  Carrier[Carrier System] --> Webhook[Webhook Endpoint]
  Web --> API[Express API]
  API --> PG[(PostgreSQL)]
  API --> Redis[(Redis)]
  Webhook --> API
  API --> Queue[BullMQ Queues]
  Queue --> Worker[Worker Service]
  Worker --> PG
  Worker --> Redis
  Worker --> Timeline[Status History + Exceptions + Webhooks + Job Runs]
  API --> Timeline
```

The frontend exists to make the workflow legible. The backend is the real center of gravity.

## Shipment Lifecycle

The workflow is explicit. A shipment can only move to allowed next states.

```mermaid
stateDiagram-v2
  [*] --> created
  created --> pickup_scheduled
  created --> cancelled
  pickup_scheduled --> picked_up
  pickup_scheduled --> cancelled
  picked_up --> in_transit
  picked_up --> delayed
  picked_up --> returned
  in_transit --> out_for_delivery
  in_transit --> delayed
  in_transit --> returned
  out_for_delivery --> delivered
  out_for_delivery --> delayed
  out_for_delivery --> delivery_failed
  out_for_delivery --> returned
  delayed --> in_transit
  delayed --> out_for_delivery
  delayed --> delivery_failed
  delayed --> cancelled
  delivery_failed --> out_for_delivery
  delivery_failed --> returned
  delivery_failed --> cancelled
```

This matters because it turns the system into a real workflow engine instead of a status field editor. Invalid jumps are blocked centrally in the backend, which keeps API behavior, worker behavior, and UI behavior consistent.

## Core Capabilities

- Controlled shipment lifecycle with explicit valid transitions
- Partner webhook ingestion with async processing
- Exception queue for delayed and failed deliveries
- Manual recovery actions like reschedule, retry delivery, and cancel shipment
- Worker job history and failed-job visibility
- Full shipment timeline across multiple event sources
- Simulator control tower with virtual time, probability tuning, and live activity

## Exception And Recovery Model

The recovery path is one of the strongest parts of the project.

- `delayed` and `delivery_failed` events can open operational exceptions automatically
- operators can resolve exceptions with actions like `reschedule`, `retry_delivery`, and `cancel_shipment`
- failed webhook jobs are surfaced instead of disappearing into logs
- manual requeue gives the operator a direct way to recover from failed processing

This means the project models both the happy path and the operational mess that real systems have to survive.

## Why The Simulator Matters

The simulator is not just visual polish. It drives the same backend concepts that matter in production:

- shipment creation on a schedule
- controlled transitions through the lifecycle
- partner-style webhook emissions
- retry behavior and injected processing failures
- blocked shipments that require manual intervention
- live counts and activity history for operators

That makes the project much easier to demo because it creates realistic operational pressure without requiring constant manual test input.

## Data Model Highlights

Some of the most important tables in the system are:

- `shipments`: the current shipment record and latest business state
- `shipment_status_history`: the audit trail for status transitions
- `shipment_exceptions`: open and resolved operational issues
- `webhook_events`: stored carrier events with processing state and idempotency support
- `job_runs`: execution history for worker jobs and retries
- `partners`: carrier definitions and webhook ownership
- `roles` and `users`: seeded demo identities for operations and support views

Together, these tables make the system explainable. The project is built so an operator can answer: what changed, who or what caused it, and what recovery action was taken?

## Tech Stack

- Frontend: React 19, Vite, React Router, TanStack Query, TanStack Form, TanStack Store
- Backend: Bun, Express, TypeScript, Zod, Drizzle ORM
- Data and async: PostgreSQL, Redis, BullMQ
- Tooling: Docker Compose, Swagger/OpenAPI

## Local Setup

1. Install Bun and Docker.
2. Install root tooling with `bun install`.
3. Install backend dependencies with `cd backend && bun install`.
4. Install frontend dependencies with `cd frontend && bun install`.
5. Start PostgreSQL and Redis with `bun run docker:up`.
6. Copy `backend/.env.example` to `backend/.env`.
7. Copy `frontend/.env.example` to `frontend/.env`.
8. Run database migrations with `bun run db:migrate`.
9. Seed demo data with `bun run db:seed`.
10. Start the full stack with `bun run dev`.

## Useful Scripts

- `bun run dev`: start frontend, API, and worker together
- `bun run dev:web`: start the React dashboard
- `bun run dev:api`: start the Express API
- `bun run dev:worker`: start the BullMQ worker
- `bun run build`: build frontend, API, and worker artifacts
- `bun run lint`: run lint/type checks across both apps
- `bun run typecheck`: run TypeScript checks across both apps
- `bun run db:generate`: generate Drizzle migrations
- `bun run db:migrate`: apply migrations
- `bun run db:seed`: seed demo users, roles, partners, and shipments
- `bun run db:reset`: reset runtime data and reseed
- `bun run docker:up`: start local PostgreSQL and Redis
- `bun run docker:down`: stop local infrastructure

## Project Structure

- `frontend`: operations dashboard and simulator UI
- `backend`: API, workflow services, queues, workers, and persistence
- `docs`: project overview and mermaid diagrams
- `ai-context`: product framing, scope, and build plan
- `simulation_update_plan.md`: planned simulator architecture and runtime model

## Good Places To Read Next

- [Project overview](docs/project-overview.md)
- [Architecture and lifecycle diagrams](docs/diagrams.md)
- [Project framing](ai-context/project_basic.md)
- [Implementation plan](ai-context/plan.md)
- [Simulator evolution plan](simulation_update_plan.md)

## Best Short Description

**A logistics workflow engine that controls shipment state changes, handles carrier-driven failures, and keeps a full operational history.**
