# Build 3 architecture

These diagrams describe the planned Build 3 structure. The routes, services and repositories shown here are design layers; they do not all exist in the current codebase yet.

## 1. Layered architecture

```mermaid
flowchart TD
    R[Routes / HTTP layer]
    S[Services layer]
    D[Domain rules layer]
    P[Repositories / data-access layer]
    DB[(Data store)]

    R --> S
    S --> D
    S --> P
    P --> DB

    classDef layer fill:#e8f1ff,stroke:#2457a6,stroke-width:1px
    class R,S,D,P layer
```

- **Routes / HTTP:** Receive requests, validate basic request shape, call a service, and turn the result into an HTTP response. They must not contain booking rules or access data directly.
- **Services:** Coordinate a use case, such as booking a ticket. They call domain rules and repositories. They must not contain HTTP response details or database-specific code.
- **Domain rules:** Hold business rules such as valid booking transitions and capacity checks. They must not depend on HTTP routes or repositories.
- **Repositories / data access:** Read and write data through a stable interface. They must not call services or routes, and they must not decide business policy.

## 2. Data model

```mermaid
erDiagram
    USER ||--o{ EVENT : organizes
    USER ||--o{ BOOKING : makes
    EVENT ||--|{ TICKET_TIER : has
    TICKET_TIER ||--o{ BOOKING : receives

    USER {
        string id PK
        string role
    }
    EVENT {
        string id PK
        string organizer_id FK
        string title
        string city
        string venue
        string date
    }
    TICKET_TIER {
        string id PK
        string event_id FK
        string name
        int price_cents
        int capacity
    }
    BOOKING {
        string id PK
        string user_id FK
        string tier_id FK
        int quantity
        string status
    }
```

`USER` represents attendees, organizers and staff through its role. An organizer can create many events. Each event has one or more ticket tiers, and an attendee can make many bookings. Each booking is for one ticket tier.

## 3. Booking lifecycle

```mermaid
stateDiagram-v2
    [*] --> pending
    pending --> paid
    pending --> cancelled
    paid --> checked_in
    paid --> refunded
    paid --> cancelled
    cancelled --> [*]
    refunded --> [*]
    checked_in --> [*]
```

A booking starts as `pending`. It can be paid or cancelled. A paid booking can be checked in, refunded, or cancelled. `cancelled`, `refunded`, and `checked_in` are final states, so no further booking transitions leave them.
