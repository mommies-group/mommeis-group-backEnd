# MindBloom Mother Portal — Backend API

Prototype REST API for the Mother Portal MVP, added on top of the existing Specialist Portal backend. Built with Node.js, Express, PostgreSQL and Prisma.

- Base URL: `http://localhost:5000`
- API prefix: `/api/v1`
- Auth: JWT bearer tokens. Mother tokens carry `role: "MOTHER"` and are accepted only by mother routes; specialist tokens are rejected there and vice versa.

## Table of contents

1. [Scope](#scope)
2. [Setup and seeded accounts](#setup-and-seeded-accounts)
3. [Postman](#postman)
4. [Response format](#response-format)
5. [Status enum arrays](#status-enum-arrays)
6. [Error codes](#error-codes)
7. [Data model assumptions](#data-model-assumptions)
8. [Authentication](#1-authentication)
9. [Children](#2-children)
10. [Developmental milestones](#3-developmental-milestones)
11. [Behavior observations](#4-behavior-observations)
12. [Specialist directory](#5-specialist-directory)
13. [Appointments](#6-appointments)
14. [Consent management](#7-consent-management)
15. [Assigned activities](#8-assigned-activities)
16. [Ownership and privacy rules](#ownership-and-privacy-rules)
17. [Endpoint summary](#endpoint-summary)

## Scope

Implemented mother-facing modules:

- Mother registration, login and profile
- Child management
- Developmental milestone catalog and per-child achievement tracking
- Behavior observations
- Specialist directory, filters, profile and available slots
- Appointment booking, upcoming list, detail, cancellation and paginated history
- Consent grant/list/revoke
- Specialist-assigned home activities, view and mark complete

Excluded by design: AI features, community, marketplace, payments, admin tools, video infrastructure and specialist verification workflows.

## Setup and seeded accounts

```bash
cd backend
npm install
# configure .env (see .env.example)
npx prisma migrate deploy
npm run db:seed
npm start
```

Seeded credentials (fictional data only), password `Password123!` for all accounts:

| Role | Email |
| --- | --- |
| Specialist (primary) | `specialist@mindbloom.test` |
| Mother with two children (`parent-1`) | `nora.bennett@example.test` |
| Second mother (`parent-2`) | `elena.carter@example.test` |
| Mother with revoked consent (`parent-3`) | `priya.shah@example.test` |
| Mother with pending-only booking (`parent-4`) | `dana.fielding@example.test` |

Seeded identifiers used throughout the examples:

| Entity | ID |
| --- | --- |
| Mother 1 / child 1 / child 5 | `parent-1` / `child-1` / `child-5` |
| Mother 2 / child 2 | `parent-2` / `child-2` |
| Milestone catalog example | `ms-6` (`Names colors`) |
| Specialist directory | `spec-1` … `spec-4` |
| Active consent | `consent-1` (child-1 + spec-1) |
| Assigned activity example | `assignment-2` (child-1, pending) |
| Appointments | `booking-1` … `booking-10` |

## Postman

Import these two files from `backend/postman/`:

- `MindBloom-Mother.postman_collection.json` — 9 folders, 50 requests
- `MindBloom-Mother.postman_environment.json` — 29 variables

Select the **MindBloom Mother Local** environment, then run **1. Mother Authentication → Login mother**. Its test script saves `data.token` into `{{motherToken}}`; the collection inherits Bearer auth from that variable.

The collection also includes a second-mother token and a specialist token so ownership isolation and consent revocation can be demonstrated without leaving Postman. Run **5. Specialist Directory → Get available slots** before **6. Appointments → Book appointment**, because the slot start is captured into `{{slotStartAt}}`.

## Response format

All endpoints use the same envelope.

Success:

```json
{
  "success": true,
  "data": {},
  "message": "Request completed successfully"
}
```

Error:

```json
{
  "success": false,
  "message": "Request failed",
  "error": {
    "code": "ERROR_CODE"
  }
}
```

Except for registration and login, every mother endpoint requires:

```http
Authorization: Bearer <token>
```

## Status enum arrays

Any response object that contains a `status` field also contains a sibling `statusEnum` array with every value accepted for that field.

| Response object | `statusEnum` values |
| --- | --- |
| Appointment / booking / calendar event / dashboard appointment / meeting info | `PENDING`, `CONFIRMED`, `REJECTED`, `RESCHEDULE_PENDING`, `COMPLETED`, `CANCELLED`, `NO_SHOW` |
| Booking proposal (nested in an appointment) | `PENDING`, `ACCEPTED`, `DECLINED` |
| Assigned activity | `ASSIGNED`, `IN_PROGRESS`, `COMPLETED`, `RETRACTED` |
| Availability slot | `ACTIVE`, `INACTIVE` |

Additional enum companions:

| Field | Sibling array |
| --- | --- |
| `specialist.verificationStatus` | `verificationStatusEnum`: `PENDING`, `VERIFIED`, `REJECTED` |
| `appointment.consultationType` | `consultationTypeEnum`: `ONLINE`, `IN_PERSON` |
| `child.gender` | `genderEnum`: `MALE`, `FEMALE`, `OTHER` |

`child.age` is derived from `dateOfBirth` on every response; age is never stored.

## Error codes

| Code | HTTP | Meaning |
| --- | --- | --- |
| `VALIDATION_ERROR` | 400 | Missing or invalid request field |
| `INVALID_JSON` | 400 | Malformed JSON body |
| `DATE_RANGE_TOO_LARGE` | 400 | Slot range exceeds 62 days |
| `UNAUTHORIZED` | 401 | No token, malformed token header, or unknown mother |
| `INVALID_TOKEN` | 401 | JWT is invalid or expired |
| `INVALID_CREDENTIALS` | 401 | Wrong email or password |
| `FORBIDDEN` | 403 | Token role does not match the portal |
| `CONSENT_REQUIRED` | 403 | Specialist access blocked because consent is missing or revoked |
| `NO_ELIGIBLE_APPOINTMENT` | 403 | Specialist has no confirmed/completed appointment for the child |
| `NOT_FOUND` | 404 | Resource does not exist or is not owned by this mother |
| `EMAIL_IN_USE` | 409 | Mother registration email already exists |
| `CHILD_HAS_DEPENDENCIES` | 409 | Child has bookings, notes, consents or assignments and cannot be deleted |
| `CONSENT_ALREADY_ACTIVE` | 409 | Consent for this child/specialist is already active |
| `BOOKING_CONFLICT` | 409 | The specialist already has an active appointment overlapping this time |
| `CHILD_BOOKING_CONFLICT` | 409 | The child already has an active appointment overlapping this time |
| `SLOT_IN_PAST` | 409 | Appointment start is in the past |
| `OUTSIDE_AVAILABILITY` | 409 | Appointment does not fit an active availability window |
| `INVALID_BOOKING_STATE` | 409 | Appointment cannot be cancelled in its current state |
| `INVALID_ACTIVITY_STATE` | 409 | Activity assignment is retracted |

## Data model assumptions

- A mother account is the existing `Parent` record, extended with an optional `passwordHash`. No parallel `User` table was introduced, so the specialist portal's existing parent/child relations stay intact.
- `Child.dateOfBirth` is the only age source. `age` is computed in JavaScript on read.
- `Milestone` is the global catalog. `ChildMilestone` stores one achievement row per child/milestone pair, with `achieved`, `achievedAt` and `notes`.
- `BehaviorObservation` stores the mother's note (`content`), category and `observedAt`.
- `Activity` is the reusable catalog (title, instructions, category, media, duration). `ActivityAssignment` links an activity to a child and specialist and holds assignment state. Completing an activity updates only the assignment.
- `Consent.isActive` defaults to `false`; sharing is opt-in. Granting sets it to `true`, revoking sets it to `false` and records `revokedAt`. Specialist reads check consent on every request, so revocation blocks access immediately.
- Specialists expose directory fields only. They are not created or verified through the Mother Portal.

---

## 1. Authentication

### POST `/api/v1/auth/mother/register`

Public. Creates a mother account and returns a JWT.

Body:

```json
{
  "fullName": "Nora Bennett",
  "email": "nora.bennett@example.test",
  "password": "Password123!",
  "phone": "555-0201"
}
```

Rules: `fullName` required, valid unique `email`, password minimum 8 characters, `phone` optional.

Response `201`:

```json
{
  "success": true,
  "data": {
    "token": "<jwt>",
    "mother": {
      "id": "parent-1",
      "fullName": "Nora Bennett",
      "email": "nora.bennett@example.test",
      "phone": "555-0201",
      "createdAt": "2026-11-21T09:00:00.000Z",
      "updatedAt": "2026-11-21T09:00:00.000Z"
    }
  },
  "message": "Request completed successfully"
}
```

Errors: `409 EMAIL_IN_USE`.

### POST `/api/v1/auth/mother/login`

Public. Body: `{ "email", "password" }`.

Response `200` has the same `{ token, mother }` shape. Errors: `401 INVALID_CREDENTIALS`.

### GET `/api/v1/auth/mother/me`

Mother JWT required. Returns the authenticated mother profile. `passwordHash` is never returned.

---

## 2. Children

All child endpoints are scoped to `req.mother.id`. A child belonging to another mother returns `404 NOT_FOUND`.

### POST `/api/v1/mother/children`

Body:

```json
{
  "fullName": "Test Child",
  "birthDate": "2022-01-15",
  "gender": "FEMALE",
  "photoUrl": "https://example.test/child.png"
}
```

- `fullName` or `firstName` is required; `lastName` is optional.
- `birthDate` (alias `dateOfBirth`) is required, must not be in the future and must be after 1900.
- `gender` is optional: `MALE`, `FEMALE`, `OTHER`.
- Response `201` includes `fullName`, `birthDate`, `age` and `genderEnum`, plus `parent` and `_count`.

### GET `/api/v1/mother/children`

Returns this mother's children ordered by last name, then first name. Each child includes the computed `age` object (`years`, `months`, `days`, `totalMonths`).

### GET `/api/v1/mother/children/:childId`

Returns one owned child with parent summary and counts for milestones, observations, bookings, consents and activity assignments.

### PATCH `/api/v1/mother/children/:childId`

Partial update of `fullName`/`firstName`/`lastName`, `birthDate`/`dateOfBirth`, `gender`, `photoUrl`. At least one valid field is required.

### DELETE `/api/v1/mother/children/:childId`

Deletes a child that has no bookings, consents, clinical notes or activity assignments. Activity-related child records (milestones, observations, assessment scores, triage records) are removed in the same transaction.

Response: `{ "id": "child-...", "deleted": true }`.

Errors: `409 CHILD_HAS_DEPENDENCIES`.

---

## 3. Developmental milestones

### GET `/api/v1/mother/milestones`

Global active catalog. Query filters:

| Query | Meaning |
| --- | --- |
| `domain` | Case-insensitive exact domain, e.g. `LANGUAGE` |
| `ageMonths` | Only milestones whose optional min/max range contains this age |
| `search` | Case-insensitive match on title or description |

Returns an array of catalog records: `id`, `title`, `description`, `domain`, `minAgeMonths`, `maxAgeMonths`, `isActive`, timestamps.

### GET `/api/v1/mother/children/:childId/milestones`

Returns the catalog joined with this child's achievement state.

Query: `status=achieved|pending`, `domain`, `ageMonths`.

```json
{
  "childId": "child-1",
  "summary": { "total": 15, "achieved": 4, "pending": 11 },
  "milestones": [
    {
      "childMilestoneId": "child-ms-1",
      "milestoneId": "ms-1",
      "title": "First words",
      "description": "Says at least three recognizable words.",
      "domain": "LANGUAGE",
      "minAgeMonths": 10,
      "maxAgeMonths": 18,
      "achieved": true,
      "achievedAt": "2026-05-05T09:00:00.000Z",
      "notes": "Said ten words by 18 months."
    }
  ]
}
```

`childMilestoneId` is `null` until the mother records an achievement.

### PUT or PATCH `/api/v1/mother/children/:childId/milestones/:milestoneId`

Upserts one child/milestone achievement.

```json
{
  "achieved": true,
  "achievedAt": "2026-11-20",
  "notes": "Named red, blue, green and yellow."
}
```

- `achieved` defaults to `true` when omitted.
- `achievedAt` cannot be in the future; it defaults to now for a new achievement.
- Setting `achieved: false` clears `achievedAt`.
- Milestone must exist and be active; otherwise `404 NOT_FOUND`.

---

## 4. Behavior observations

### POST `/api/v1/mother/children/:childId/observations`

```json
{
  "category": "SOCIAL",
  "content": "Shared toys with a friend without prompting.",
  "observedAt": "2026-11-20T10:00:00.000Z"
}
```

- `content` is required (alias `notes` is accepted) and trimmed.
- `category` is uppercased; default `GENERAL`; maximum 50 characters.
- `observedAt` is optional, defaults to now and cannot be in the future.

Response `201`: observation record (`id`, `childId`, `category`, `content`, `observedAt`, timestamps).

### GET `/api/v1/mother/children/:childId/observations`

Query: `category`, `from`, `to` (ISO date or `YYYY-MM-DD`), `page`, `limit` (max 100). Newest `observedAt` first.

```json
{
  "childId": "child-1",
  "items": [],
  "pagination": { "page": 1, "limit": 20, "total": 5, "totalPages": 1 }
}
```

### GET `/api/v1/mother/observations/:observationId`

Returns one observation owned through its child, with a child summary. Cross-mother access returns `404 NOT_FOUND`.

---

## 5. Specialist directory

### GET `/api/v1/mother/specialists`

Returns the public directory only: `id`, `fullName`, `specialty`, `specialties`, `bio`, `profileImageUrl`, `yearsExperience`, `consultationFee`, `verificationStatus` and `verificationStatusEnum`. Email, license number and password hashes are never included.

Query:

| Query | Meaning |
| --- | --- |
| `specialty` | Matches `specialty` substring or an exact `specialties` entry |
| `search` | Matches name or bio |
| `verificationStatus` | `PENDING`, `VERIFIED`, `REJECTED` |
| `page`, `limit` | Pagination, max 100 |

Response:

```json
{
  "items": [
    {
      "id": "spec-1",
      "fullName": "Dr. Amelia Grant",
      "specialty": "Pediatric Psychology",
      "specialties": ["Pediatric Psychology", "Child Development"],
      "bio": "Child development specialist...",
      "profileImageUrl": "https://i.pravatar.cc/150?img=47",
      "yearsExperience": 12,
      "consultationFee": 250,
      "verificationStatus": "VERIFIED",
      "verificationStatusEnum": ["PENDING", "VERIFIED", "REJECTED"]
    }
  ],
  "pagination": { "page": 1, "limit": 20, "total": 4, "totalPages": 1 }
}
```

### GET `/api/v1/mother/specialists/:specialistId`

Directory fields plus the specialist's recurring `availability` windows, each with `statusEnum: ["ACTIVE", "INACTIVE"]`.

### GET `/api/v1/mother/specialists/:specialistId/slots`

Generates bookable slots from active availability windows, minus active appointments.

Query:

| Query | Default | Rules |
| --- | --- | --- |
| `from` | today | `YYYY-MM-DD` |
| `to` | `from + 14 days` | `YYYY-MM-DD`; range max 62 days |
| `durationMinutes` | 30 | One of 15, 20, 30, 45, 60, 90, 120 |

```json
{
  "specialist": { "id": "spec-1", "...": "..." },
  "from": "2026-11-22",
  "to": "2026-12-06",
  "durationMinutes": 30,
  "timezone": "Asia/Riyadh",
  "slots": [
    {
      "id": "2026-11-23T09:00:00.000Z",
      "startAt": "2026-11-23T09:00:00.000Z",
      "endAt": "2026-11-23T09:30:00.000Z",
      "durationMinutes": 30
    }
  ]
}
```

Past slots, slots outside availability, locked windows and overlapping active appointments are excluded.

---

## 6. Appointments

### POST `/api/v1/mother/appointments`

```json
{
  "childId": "child-1",
  "specialistId": "spec-1",
  "scheduledAt": "2026-11-23T09:00:00.000Z",
  "durationMinutes": 30,
  "consultationType": "ONLINE",
  "reason": "Mother portal booking",
  "meetingUrl": null
}
```

Rules:

- The child must belong to the authenticated mother (`404 NOT_FOUND` otherwise).
- `scheduledAt` must be a valid ISO date-time in the future.
- The appointment must fit one active availability window (`OUTSIDE_AVAILABILITY`).
- No overlapping active appointment for the same specialist (`BOOKING_CONFLICT`) or the same child (`CHILD_BOOKING_CONFLICT`).
- Booking creation runs in a serializable transaction with an advisory lock, so two concurrent mothers cannot both book the same slot.
- New appointments start as `PENDING`.
- `consultationType` defaults to `ONLINE`; `meetingUrl` is optional metadata only (no video infrastructure).

Response `201`: appointment with `statusEnum`, `consultationTypeEnum`, nested specialist, child summary and proposals.

### GET `/api/v1/mother/appointments/upcoming`

Returns this mother's appointments in active statuses (`PENDING`, `CONFIRMED`, `RESCHEDULE_PENDING`) with `scheduledAt >= now`, soonest first.

### GET `/api/v1/mother/appointments/history`

Paginated (`page`, `limit`) list of past or finished appointments, newest `scheduledAt` first. Includes `COMPLETED`, `CANCELLED`, `REJECTED`, `NO_SHOW` and any appointment whose time has passed.

```json
{
  "items": [],
  "pagination": { "page": 1, "limit": 10, "total": 3, "totalPages": 1 }
}
```

### GET `/api/v1/mother/appointments/:id`

Returns one appointment owned by this mother, including specialist, child summary and proposal history. Cross-mother access returns `404 NOT_FOUND`.

### POST `/api/v1/mother/appointments/:id/cancel`

Body: `{ "reason": "Schedule changed" }` (optional).

Allowed from `PENDING`, `CONFIRMED` or `RESCHEDULE_PENDING`. Sets `status: CANCELLED`, `cancelledAt` and `cancellationReason`, and declines any pending proposals in the same transaction.

Errors: `409 INVALID_BOOKING_STATE` when the appointment is already cancelled/completed/rejected or a no-show.

---

## 7. Consent management

Consent is per child/specialist pair. Sharing is disabled by default.

### POST `/api/v1/mother/children/:childId/consents`

Body: `{ "specialistId": "spec-4" }`.

- Creates a new consent (`201`) or reactivates a previously revoked one (`200`).
- Sets `isActive: true` and clears `revokedAt`.
- Errors: `404 NOT_FOUND` (child not owned or specialist absent), `409 CONSENT_ALREADY_ACTIVE`.

### GET `/api/v1/mother/children/:childId/consents`

Returns every consent for the child, including inactive/revoked rows, newest first, with a specialist directory summary.

### DELETE `/api/v1/mother/children/:childId/consents/:consentId`

Revokes the consent: `isActive: false`, `revokedAt: now`. Idempotent — revoking an already inactive consent returns `200`.

Revocation is enforced immediately because every specialist read (patient list, detail, clinical record, notes, activities, meeting info) re-checks active consent on each request. A revoked consent produces `403 CONSENT_REQUIRED`.

---

## 8. Assigned activities

Mothers can only read and complete assignments created by specialists. They cannot create catalog activities or reassign them.

### GET `/api/v1/mother/activities`

Aggregated list across all this mother's children. Query: `status`, `category`, `childId`, `page`, `limit`. Retracted assignments are excluded.

Response items flatten the catalog fields while keeping both records separate:

```json
{
  "id": "assignment-2",
  "activityId": "act-2",
  "childId": "child-1",
  "specialistId": "spec-1",
  "frequency": "3 times per week",
  "dueDate": "2026-11-26T18:00:00.000Z",
  "status": "ASSIGNED",
  "statusEnum": ["ASSIGNED", "IN_PROGRESS", "COMPLETED", "RETRACTED"],
  "completed": false,
  "completedAt": null,
  "source": "SPECIALIST",
  "assignedAt": "2026-11-20T12:00:00.000Z",
  "title": "Emotion cards",
  "instructions": "Name the feeling shown on each card...",
  "category": "SOCIAL_EMOTIONAL",
  "mediaReference": null,
  "durationMinutes": 15,
  "activity": { "id": "act-2", "title": "Emotion cards", "...": "..." },
  "child": { "id": "child-1", "firstName": "Liam", "...": "..." },
  "specialist": { "id": "spec-1", "fullName": "Dr. Amelia Grant", "...": "..." }
}
```

### GET `/api/v1/mother/children/:childId/activities`

Same shape, scoped to one owned child. Query: `status`, `category`, `page`, `limit`.

### GET `/api/v1/mother/activities/:id`

Returns one owned assignment with catalog, child and specialist details.

### POST `/api/v1/mother/activities/:id/complete`

Marks the assignment `COMPLETED`, `completed: true`, `completedAt: now`. Does not modify the underlying `Activity` catalog row.

- Repeating completion is idempotent and returns `200`.
- Errors: `404 NOT_FOUND` for another mother's assignment, `409 INVALID_ACTIVITY_STATE` for a retracted assignment.

---

## Ownership and privacy rules

1. Mother routes derive the mother id from the JWT subject; client-supplied mother ids are never trusted.
2. Every child read/write first resolves `Child.parentId = authenticated mother`. A mismatch is reported as `404 NOT_FOUND` to avoid leaking existence.
3. Observations, appointments, consents and activities are reached through the owned child or through `parentId`.
4. Mother tokens cannot call specialist routes (`403 FORBIDDEN`) and specialist tokens cannot call mother routes (`403 FORBIDDEN`).
5. Password hashes are never selected or returned for mother or specialist-facing responses.
6. Consent defaults to inactive; only an explicit mother grant enables specialist access, and revocation blocks the specialist on the next request.

## Endpoint summary

| # | Method | Endpoint | Auth | Purpose |
| ---: | --- | --- | --- | --- |
| 1 | `POST` | `/api/v1/auth/mother/register` | Public | Register a mother |
| 2 | `POST` | `/api/v1/auth/mother/login` | Public | Mother login |
| 3 | `GET` | `/api/v1/auth/mother/me` | Mother | Current mother |
| 4 | `POST` | `/api/v1/mother/children` | Mother | Create child |
| 5 | `GET` | `/api/v1/mother/children` | Mother | List own children |
| 6 | `GET` | `/api/v1/mother/children/:childId` | Mother | Child detail |
| 7 | `PATCH` | `/api/v1/mother/children/:childId` | Mother | Update child |
| 8 | `DELETE` | `/api/v1/mother/children/:childId` | Mother | Delete child when safe |
| 9 | `GET` | `/api/v1/mother/milestones` | Mother | Milestone catalog |
| 10 | `GET` | `/api/v1/mother/children/:childId/milestones` | Mother | Child milestone progress |
| 11 | `PUT` | `/api/v1/mother/children/:childId/milestones/:milestoneId` | Mother | Upsert achievement |
| 12 | `PATCH` | `/api/v1/mother/children/:childId/milestones/:milestoneId` | Mother | Upsert achievement |
| 13 | `POST` | `/api/v1/mother/children/:childId/observations` | Mother | Create observation |
| 14 | `GET` | `/api/v1/mother/children/:childId/observations` | Mother | List observations |
| 15 | `GET` | `/api/v1/mother/observations/:observationId` | Mother | Observation detail |
| 16 | `GET` | `/api/v1/mother/specialists` | Mother | Specialist directory |
| 17 | `GET` | `/api/v1/mother/specialists/:specialistId` | Mother | Specialist detail |
| 18 | `GET` | `/api/v1/mother/specialists/:specialistId/slots` | Mother | Available slots |
| 19 | `POST` | `/api/v1/mother/appointments` | Mother | Book appointment |
| 20 | `GET` | `/api/v1/mother/appointments/upcoming` | Mother | Upcoming appointments |
| 21 | `GET` | `/api/v1/mother/appointments/history` | Mother | Paginated history |
| 22 | `GET` | `/api/v1/mother/appointments/:id` | Mother | Appointment detail |
| 23 | `POST` | `/api/v1/mother/appointments/:id/cancel` | Mother | Cancel appointment |
| 24 | `POST` | `/api/v1/mother/children/:childId/consents` | Mother | Grant or reactivate consent |
| 25 | `GET` | `/api/v1/mother/children/:childId/consents` | Mother | List child consents |
| 26 | `DELETE` | `/api/v1/mother/children/:childId/consents/:consentId` | Mother | Revoke consent |
| 27 | `GET` | `/api/v1/mother/activities` | Mother | All assigned activities |
| 28 | `GET` | `/api/v1/mother/children/:childId/activities` | Mother | Child activities |
| 29 | `GET` | `/api/v1/mother/activities/:id` | Mother | Assignment detail |
| 30 | `POST` | `/api/v1/mother/activities/:id/complete` | Mother | Mark assignment complete |


---

## 9. Treatment Plans & Invoices (Mother Portal)

### Overview
When a specialist completes an assessment and creates a Treatment Plan with scheduled therapy sessions, the mother reviews the plan. The mother controls approval, schedule modification requests, and plan decline.

### GET `/api/v1/mother/treatment-plans`
Lists all treatment plans proposed for the mother's children.

Query parameters:
- `childId`: Filter by child.
- `status`: Filter by status (`DRAFT`, `PENDING_MOTHER_APPROVAL`, `MODIFICATION_REQUESTED`, `APPROVED`, `PENDING_PAYMENT`, `ACTIVE`, `COMPLETED`, `CANCELLED`, `DECLINED`).
- `page`, `limit`: Pagination.

### GET `/api/v1/mother/treatment-plans/:id`
Retrieves treatment plan details, proposed sessions, specialist info, invoice, and progress.

### POST `/api/v1/mother/treatment-plans/:id/approve`
Approves the treatment plan. Automatically generates the financial invoice with price snapshots and transitions the plan to `PENDING_PAYMENT`.

Response `200`:
```json
{
  "success": true,
  "data": {
    "id": "plan-1",
    "status": "PENDING_PAYMENT",
    "approvedAt": "2026-11-21T22:00:00.000Z",
    "invoices": [
      {
        "invoiceNumber": "INV-1763762400000-1234",
        "sessionCount": 4,
        "sessionFee": 250,
        "subtotal": 1000,
        "totalAmount": 1000,
        "currency": "EGP",
        "status": "ISSUED",
        "paymentStatus": "UNPAID"
      }
    ]
  },
  "message": "Request completed successfully"
}
```

### POST `/api/v1/mother/treatment-plans/:id/request-modification`
Requests adjustments to one or more proposed session dates/times. Status changes to `MODIFICATION_REQUESTED`.

Request body:
```json
{
  "reason": "Could we shift sessions to the afternoon to fit school timings?",
  "requestedChanges": "Prefer slots after 14:00 on Tuesdays."
}
```

### POST `/api/v1/mother/treatment-plans/:id/decline`
Declines the treatment plan. Status changes to `DECLINED`.

Request body:
```json
{
  "reason": "Family relocating."
}
```

### GET `/api/v1/mother/treatment-plans/:id/invoice`
Retrieves the financial invoice for the treatment plan.

### POST `/api/v1/mother/treatment-plans/:id/pay`
Development/mock payment confirmation. Records payment, updates invoice to `PAID`, activates the treatment plan (`ACTIVE`), and creates confirmed appointments in the calendar for all planned sessions.

Request body:
```json
{
  "paymentMethod": "MOCK_GATEWAY",
  "transactionReference": "TX-TEST-001"
}
```
