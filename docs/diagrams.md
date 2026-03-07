# Logistics Workflow Engine Diagrams

## Architecture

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

## Shipment Lifecycle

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

## Exception Resolution Paths

```mermaid
flowchart TD
  Failure[Webhook reports delayed or delivery_failed] --> Open[Open shipment exception]
  Open --> Retry[Retry delivery]
  Open --> Reschedule[Reschedule]
  Open --> Cancel[Cancel shipment]
  Retry --> OFD[out_for_delivery]
  Reschedule --> OFD
  Cancel --> Cancelled[cancelled]
  OFD --> FollowUp[Delayed follow-up worker job]
  FollowUp --> Delivered[delivered]
```

## ERD Draft

```mermaid
erDiagram
  roles ||--o{ users : assigns
  roles {
    uuid id PK
    string key
    string name
  }
  users ||--o{ shipments : creates
  users ||--o{ shipment_status_history : acts_on
  users ||--o{ shipment_exceptions : resolves
  users {
    uuid id PK
    uuid role_id FK
    string name
    string email
  }
  partners ||--o{ shipments : carries
  partners ||--o{ webhook_events : emits
  partners {
    uuid id PK
    string code
    string name
  }
  shipments ||--o{ shipment_status_history : records
  shipments ||--o{ shipment_exceptions : opens
  shipments ||--o{ webhook_events : references
  shipments ||--o{ job_runs : relates
  shipments {
    uuid id PK
    string reference
    string current_status
    string priority
    uuid carrier_partner_id FK
    uuid created_by_user_id FK
  }
  shipment_status_history {
    uuid id PK
    uuid shipment_id FK
    string from_status
    string to_status
    string source_type
    string reason
  }
  shipment_exceptions {
    uuid id PK
    uuid shipment_id FK
    string type
    string status
    string resolution_action
  }
  webhook_events {
    uuid id PK
    uuid partner_id FK
    uuid shipment_id FK
    string idempotency_key
    string event_type
    string status
  }
  job_runs {
    uuid id PK
    uuid shipment_id FK
    uuid webhook_event_id FK
    string queue_name
    string job_name
    string status
  }
```
