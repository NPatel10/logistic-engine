# Logistics Workflow Engine Plan

## Planning Assumptions
- This is a portfolio-grade project, not a full logistics platform.
- The main stack is React, Node.js, Express, PostgreSQL, and Railway.
- The frontend uses TanStack Query, TanStack Form, and TanStack Store.
- The backend remains workflow-heavy, with the frontend focused on operations visibility and control.
- A basic project setup will be provided, so this plan starts from that baseline rather than from zero.
- Redis + BullMQ are included because background jobs and retries are core to the project story.
- Preferred deploy shape on Railway:
  - Web service for the React app
  - API service for the Express backend
  - Worker service for async jobs
  - PostgreSQL service
  - Redis service

## MVP Outcome
The MVP is complete when you can:
- Create a shipment from the dashboard
- Move it through valid workflow states
- Simulate a carrier webhook event
- Open an exception automatically when the webhook reports failure or delay
- Resolve the exception from the ops UI
- View a full shipment timeline with user actions, system actions, and partner events
- Deploy the full stack on Railway with a usable public demo

## Phase 1: Scope, Architecture, and Demo Design
- [ ] Freeze the MVP scope based on `foundry/project_basic.md`
- [ ] Confirm the final service boundaries: web, API, worker, database, Redis
- [ ] Decide whether the repo structure is monorepo or split apps with shared packages
- [ ] Finalize the shipment lifecycle states and allowed transitions
- [ ] Finalize the exception types and resolution paths
- [ ] Define the exact demo story for:
  - a happy-path shipment
  - an exception-path shipment
- [ ] Define the minimal user roles for the demo:
  - operations manager
  - support/coordinator
- [ ] Decide how auth will work for the demo:
  - seeded demo users
  - simple login
  - no-auth internal dashboard mode
- [ ] Produce a workflow/state diagram
- [ ] Produce a high-level architecture diagram
- [ ] Produce an ERD draft before implementation starts

## Phase 2: Project Foundation
- [ ] Review the provided starter setup and map it to the planned architecture
- [ ] Standardize environment variable handling for web, API, and worker
- [ ] Configure linting, formatting, and TypeScript rules if not already present
- [ ] Add shared constants/types for statuses, exception types, and event sources
- [ ] Set up local development services for PostgreSQL and Redis
- [ ] Add a consistent script set for running:
  - web
  - API
  - worker
  - database migrations
  - tests
- [ ] Add a root README section for local setup and project structure

## Phase 3: Data Modeling and Database Work
- [ ] Design the PostgreSQL schema for:
  - `shipments`
  - `shipment_status_history`
  - `shipment_exceptions`
  - `partners`
  - `webhook_events`
  - `job_runs`
  - `users`
  - `roles`
- [ ] Decide which fields should use enums vs lookup tables
- [ ] Define status transition storage strategy
- [ ] Define audit/event source fields so every change is explainable
- [ ] Add database migrations for all core tables
- [ ] Add indexes for shipment lookup, timeline queries, exception queues, and idempotent webhook processing
- [ ] Add seed data for:
  - demo users
  - demo partners/carriers
  - sample shipments
- [ ] Add a reset/reseed workflow for fast demo preparation

## Phase 4: Backend Core Domain and API
- [ ] Set up the Express API structure by domain/module
- [ ] Add request validation for all write endpoints
- [ ] Implement shipment creation
- [ ] Implement shipment listing with basic filtering
- [ ] Implement shipment detail retrieval
- [ ] Implement the transition endpoint
- [ ] Build a transition validation service so invalid state changes are blocked centrally
- [ ] Ensure each valid state change writes to both current shipment state and status history
- [ ] Implement timeline retrieval that combines user actions, system jobs, and partner events
- [ ] Implement exception creation logic
- [ ] Implement exception listing with status filters
- [ ] Implement exception resolution actions
- [ ] Implement partner/carrier webhook ingestion endpoints
- [ ] Add webhook payload validation and partner identification
- [ ] Add idempotency handling so duplicate partner events do not corrupt state
- [ ] Add OpenAPI or Swagger documentation for the main API surface

## Phase 5: Workflow Engine and Business Rules
- [ ] Centralize shipment workflow rules in a dedicated service/module
- [ ] Encode allowed transitions explicitly instead of scattering rules across controllers
- [ ] Define which transitions are:
  - manual
  - webhook-driven
  - system-triggered
- [ ] Add guards for invalid jumps such as `created -> delivered`
- [ ] Define automatic exception triggers for:
  - `delivery_failed`
  - `delayed`
  - other selected failure states
- [ ] Define resolution actions such as:
  - reschedule
  - retry delivery
  - cancel shipment
- [ ] Ensure every rule execution writes an audit event with source and reason

## Phase 6: Background Jobs, Retries, and Reliability
- [ ] Set up BullMQ with Redis
- [ ] Create a separate worker process/service
- [ ] Define queues for:
  - webhook processing
  - retry jobs
  - delayed follow-up jobs
- [ ] Move non-blocking webhook work into background jobs where appropriate
- [ ] Implement retry with backoff for failed jobs
- [ ] Persist job execution results in `job_runs`
- [ ] Add failure reason capture for debugging
- [ ] Add dead-letter or failed-job visibility for the ops dashboard
- [ ] Ensure job handlers are idempotent
- [ ] Add manual retry/requeue capability for demo-friendly recovery

## Phase 7: Auth, Roles, and Operational Access
- [ ] Implement the chosen demo auth approach
- [ ] Seed at least two roles:
  - operations manager
  - support/coordinator
- [ ] Protect mutation routes based on role or internal access rules
- [ ] Ensure timeline entries capture the acting user when applicable
- [ ] Add a simple demo login or role-switch flow if needed for the UI

## Phase 8: React Frontend and Ops Dashboard
- [ ] Finalize the frontend information architecture
- [ ] Create the main routes/views:
  - dashboard
  - shipments list
  - shipment detail
  - exceptions queue
  - webhook simulator/test panel
- [ ] Set up TanStack Query for API reads, cache invalidation, and mutations
- [ ] Set up TanStack Form for:
  - shipment creation
  - transition actions
  - exception resolution
- [ ] Set up TanStack Store for local UI state such as:
  - selected filters
  - table controls
  - active timeline panels
  - simulator state
- [ ] Build a shipment creation flow
- [ ] Build a shipment table with status, partner, SLA, and exception indicators
- [ ] Build a shipment detail page with current state and key metadata
- [ ] Build a timeline view that clearly shows:
  - what happened
  - when it happened
  - who or what caused it
- [ ] Build an exception queue view for operational recovery
- [ ] Build exception resolution actions from the UI
- [ ] Build a simple webhook simulator so demo scenarios can be triggered reliably
- [ ] Add loading, empty, and error states across the dashboard
- [ ] Add a polished but lightweight visual layer suitable for a portfolio demo

## Phase 9: Observability, Logging, and Auditability
- [ ] Add structured server logs for API requests, workflow actions, webhook ingestion, and job execution
- [ ] Add correlation IDs or request IDs where practical
- [ ] Ensure webhook events are stored raw enough for later inspection
- [ ] Ensure audit events distinguish source types:
  - user
  - system
  - partner webhook
  - background worker
- [ ] Add a basic operational view or filters for failed jobs and open exceptions
- [ ] Add health endpoints for Railway service monitoring

## Phase 10: Testing and Quality Gates
- [ ] Add unit tests for workflow transition rules
- [ ] Add unit tests for exception trigger logic
- [ ] Add integration tests for shipment creation and transition endpoints
- [ ] Add integration tests for webhook idempotency
- [ ] Add integration tests for exception resolution flows
- [ ] Add worker tests for retry and backoff behavior
- [ ] Add frontend tests for key forms and mutation flows
- [ ] Add at least one end-to-end test or scripted manual flow for the full demo scenario
- [ ] Verify that timeline data remains correct across user, system, and webhook actions

## Phase 11: Railway Deployment
- [ ] Decide the final deployment packaging for each service
- [ ] Prepare deployable builds for:
  - React web app
  - Express API
  - worker service
- [ ] Add production environment variable validation
- [ ] Provision Railway services for:
  - web
  - API
  - worker
  - PostgreSQL
  - Redis
- [ ] Configure service-to-service environment variables and secrets
- [ ] Configure database connection strings and Redis connection strings
- [ ] Add migration execution to the deploy/release workflow
- [ ] Seed or import demo-safe production data
- [ ] Configure public domains or Railway-generated URLs
- [ ] Verify webhook endpoints are reachable publicly
- [ ] Verify background jobs run correctly in Railway worker processes
- [ ] Add health checks and startup checks for all services
- [ ] Test the deployed demo flow end to end on Railway

## Phase 12: Portfolio and Demo Preparation
- [ ] Create a final ERD diagram
- [ ] Create a final shipment lifecycle diagram
- [ ] Create a simple architecture diagram for the portfolio and video
- [ ] Prepare API examples for the strongest endpoints
- [ ] Prepare a demo dataset with both happy-path and failure-path shipments
- [ ] Prepare a short operator script for the live demo flow
- [ ] Capture screenshots or recordings of:
  - dashboard overview
  - shipment detail
  - timeline
  - exception recovery
  - webhook simulation
- [ ] Refine `foundry/video_script.md` after the implementation plan is stable

## Suggested Build Order
1. Scope and diagrams
2. Database schema and migrations
3. Workflow engine and transition rules
4. Shipment and exception APIs
5. Webhook ingestion
6. Background jobs and retries
7. Timeline and audit model
8. React ops dashboard
9. Auth and role constraints
10. Testing pass
11. Railway deployment
12. Portfolio/demo polish

## Nice-to-Have Tasks After MVP
- [ ] Add SLA breach warnings
- [ ] Add timeline search/filtering
- [ ] Add partner signature verification for stronger webhook realism
- [ ] Add dashboard metrics for exception volume and delivery performance
- [ ] Add CSV export for shipments or exceptions
- [ ] Add a dead-letter queue viewer
- [ ] Add a more advanced rule engine configuration model if needed later
