# Logistics Workflow Engine

Backend-first logistics workflow demo with a React ops dashboard, Express API, PostgreSQL persistence, BullMQ workers, and a shipment timeline that explains every state change.

## Architecture

- `frontend`: React + Vite dashboard for operations visibility and control
- `backend`: Express API, Drizzle schema/migrations, queue producers, and worker handlers
- `docker-compose.yml`: local PostgreSQL and Redis services
- `ai-context`: project brief and implementation plan

## Local Setup

1. Install Bun and Docker.
2. Start infrastructure with `bun run docker:up`.
3. Copy `backend/.env.example` to `backend/.env`.
4. Copy `frontend/.env.example` to `frontend/.env`.
5. Install root tooling with `bun install`.
6. Install backend dependencies with `cd backend && bun install`.
7. Install frontend dependencies with `cd frontend && bun install`.
8. Run database migrations with `bun run db:migrate`.
9. Seed demo data with `bun run db:seed`.
10. Start everything with `bun run dev`.

## Useful Scripts

- `bun run dev`: frontend, API, and worker together
- `bun run dev:web`: frontend only
- `bun run dev:api`: API only
- `bun run dev:worker`: worker only
- `bun run db:generate`: generate SQL migrations from the Drizzle schema
- `bun run db:migrate`: apply migrations
- `bun run db:seed`: seed demo roles, users, partners, and shipments
- `bun run db:reset`: reset and reseed the database
- `bun run build`: build frontend and backend artifacts
- `bun run lint`: lint both apps
- `bun run typecheck`: typecheck both apps

## Demo Roles

- `Operations Manager`: creates shipments, triggers transitions, resolves exceptions
- `Support Coordinator`: read-only operational view with timeline and queue visibility

## MVP Story

1. Create a shipment from the dashboard.
2. Move it through valid workflow states.
3. Simulate a carrier webhook for delay or delivery failure.
4. Let the worker process the webhook and open an exception automatically.
5. Resolve the exception from the dashboard.
6. Review the full shipment timeline across user, webhook, and worker actions.
