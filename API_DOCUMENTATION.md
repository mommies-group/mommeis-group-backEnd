# MindBloom Backend API — Specialist Portal

Prototype REST API for the Specialist Portal, with the Mother Portal MVP added on top of the same backend. Built with Node.js, Express, PostgreSQL and Prisma.

> Mother Portal endpoints, credentials and workflows are documented separately in [`MOTHER_API_DOCUMENTATION.md`](./MOTHER_API_DOCUMENTATION.md).

Base URL: `http://localhost:5000`

## Setup

```bash
cd backend
npm install
# configure .env (see .env.example)
npx prisma migrate dev
npm run db:seed
npm start
```

Seeded login (fictional data only):

- Email: `specialist@mindbloom.test`
- Password: `Password123!`

### Postman

Import both files from `backend/postman/`:

- `MindBloom-Specialist.postman_collection.json`
- `MindBloom-Local.postman_environment.json`

Select the **MindBloom Local** environment, then run **1. Authentication → Login** first. Its test script saves `data.token` into the `token` environment variable; all other requests inherit Bearer auth from the collection.

For the Mother Portal, import `MindBloom-Mother.postman_collection.json` with `MindBloom-Mother.postman_environment.json` and run **1. Mother Authentication → Login mother** first; it saves `{{motherToken}}`.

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

### Status enum arrays

Any response object that contains a `status` field also contains a sibling `statusEnum` array with every value accepted for that field. This applies to:

| Response object | `statusEnum` values |
| --- | --- |
| Booking, calendar event, dashboard appointment, meeting info | `PENDING`, `CONFIRMED`, `REJECTED`, `RESCHEDULE_PENDING`, `COMPLETED`, `CANCELLED`, `NO_SHOW` |
| Booking proposal (nested in a booking) | `PENDING`, `ACCEPTED`, `DECLINED` |
| Activity | `ASSIGNED`, `IN_PROGRESS`, `COMPLETED`, `RETRACTED` |
| Availability slot | `ACTIVE`, `INACTIVE` |

Example:

```json
{
  "id": "booking-1",
  "status": "CONFIRMED",
  "statusEnum": ["PENDING", "CONFIRMED", "REJECTED", "RESCHEDULE_PENDING", "COMPLETED", "CANCELLED", "NO_SHOW"]
}
```

Nested statuses are covered too: a clinical note's `booking.statusEnum`, a booking's `proposals[].statusEnum`, and a booking's `slot.statusEnum`.

Common error codes:

| Code | HTTP | Meaning |
| --- | --- | --- |
| `VALIDATION_ERROR` | 400 | Missing or invalid request field |
| `INVALID_JSON` | 400 | Malformed JSON body |
| `UNAUTHORIZED` | 401 | No/invalid credentials or unknown specialist |
| `INVALID_TOKEN` | 401 | JWT is invalid or expired |
| `INVALID_CREDENTIALS` | 401 | Wrong email or password |
| `FORBIDDEN` | 403 | Token role does not match this portal |
| `CONSENT_REQUIRED` | 403 | Parental consent is missing or revoked |
| `NO_ELIGIBLE_APPOINTMENT` | 403 | No CONFIRMED/COMPLETED appointment for this child |
| `NOT_FOUND` | 404 | Resource does not exist or is not owned by this account |
| `EMAIL_IN_USE` | 409 | Mother registration email already exists |
| `CHILD_HAS_DEPENDENCIES` | 409 | Child still has bookings, notes, consents or activities |
| `CONSENT_ALREADY_ACTIVE` | 409 | Consent for this child/specialist is already active |
| `INVALID_BOOKING_STATE` | 409 | Booking transition is not allowed |
| `INVALID_ACTIVITY_STATE` | 409 | Activity is retracted and can no longer be changed |
| `INVALID_BOOKING_REFERENCE` | 409 | Booking parent does not match the child's parent |
| `BOOKING_CONFLICT` | 409 | Another active booking overlaps this specialist/time |
| `CHILD_BOOKING_CONFLICT` | 409 | The same child already has an active booking at this time |
| `SLOT_IN_PAST` | 409 | Appointment start is in the past |
| `OUTSIDE_AVAILABILITY` | 409 | Slot is outside the specialist's configured availability |
| `DATE_RANGE_TOO_LARGE` | 400 | Slot range exceeds 62 days |
| `CONFLICT` | 409 | Unique field or time window already in use |
| `INTERNAL_ERROR` | 500 | Unexpected server error |

Except for the public auth endpoints (`POST /api/v1/auth/login`, `POST /api/v1/auth/mother/register`, `POST /api/v1/auth/mother/login`) and the public health routes, every endpoint requires:

```http
Authorization: Bearer <token>
```

Mother portal requests use the `MOTHER` JWT; specialist portal requests use the `SPECIALIST` JWT. The two roles are not interchangeable.

## Privacy and consent rules

A child is visible to a specialist only when **both** are true:

1. Parental consent for that specialist is active.
2. The specialist has a `CONFIRMED` or `COMPLETED` booking with the child.

These checks are applied to the dashboard's upcoming appointments, patient list, patient detail, clinical record, notes, activity endpoints, and the telehealth meeting endpoint. A revoked consent returns `403 CONSENT_REQUIRED`; a pending-only booking returns `403 NO_ELIGIBLE_APPOINTMENT`. Bookings and calendar endpoints are intentionally not filtered this way so that pending requests can still be reviewed.

---

## 1. Authentication

### POST `/api/v1/auth/login`

Request body:

```json
{
  "email": "specialist@mindbloom.test",
  "password": "Password123!"
}
```

Response `200`:

```json
{
  "success": true,
  "data": {
    "token": "<jwt>",
    "specialist": {
      "id": "spec-1",
      "email": "specialist@mindbloom.test",
      "fullName": "Dr. Amelia Grant",
      "specialty": "Pediatric Psychology"
    }
  },
  "message": "Request completed successfully"
}
```

### GET `/api/v1/auth/me`

Response `200`:

```json
{
  "success": true,
  "data": {
    "id": "spec-1",
    "email": "specialist@mindbloom.test",
    "fullName": "Dr. Amelia Grant",
    "specialty": "Pediatric Psychology",
    "licenseNumber": "PSY-48291",
    "phone": "555-0101",
    "bio": "Child development specialist focused on early assessment and family support.",
    "createdAt": "2026-11-19T14:02:37.119Z",
    "updatedAt": "2026-11-19T14:02:37.119Z"
  },
  "message": "Request completed successfully"
}
```

---

## 2. Dashboard

### GET `/api/v1/specialist/dashboard`

Response `200`:

```json
{
  "success": true,
  "data": {
    "todaySessions": 2,
    "pendingBookingRequests": 1,
    "activePatients": 2,
    "upcomingAppointments": [
      {
        "id": "booking-4",
        "status": "RESCHEDULE_PENDING",
        "scheduledAt": "2026-11-22T13:00:00.000Z",
        "child": { "id": "child-1", "firstName": "Liam", "lastName": "Bennett" }
      }
    ],
    "recentActivities": [
      {
        "id": "activity-2",
        "type": "ACTIVITY",
        "title": "Emotion cards",
        "createdAt": "2026-11-18T10:00:00.000Z"
      },
      {
        "id": "note-1",
        "type": "NOTE",
        "title": "Clinical note - Liam Bennett",
        "createdAt": "2026-11-17T14:00:00.000Z"
      }
    ]
  },
  "message": "Request completed successfully"
}
```

Definitions: `todaySessions` = `CONFIRMED` bookings scheduled today; `activePatients` = authorized children (active consent + eligible appointment); `upcomingAppointments` is restricted to authorized children, so a child with revoked consent is never returned here; `recentActivities` = latest 5 notes and non-retracted activities combined.

---

## 3. Bookings & Schedule

Booking states: `PENDING`, `CONFIRMED`, `REJECTED`, `RESCHEDULE_PENDING`, `COMPLETED`.

### GET `/api/v1/specialist/bookings`

Optional query: `?status=PENDING` (one of the states above).

Response `200` — array of bookings with `child`, `parent` and `proposals`:

```json
{
  "success": true,
  "data": [
    {
      "id": "booking-3",
      "specialistId": "spec-1",
      "childId": "child-4",
      "parentId": "parent-4",
      "status": "PENDING",
      "requestedAt": "2026-11-18T07:00:00.000Z",
      "scheduledAt": "2026-11-21T09:00:00.000Z",
      "reason": "Initial consultation request",
      "rejectionReason": null,
      "createdAt": "2026-11-19T14:02:37.125Z",
      "updatedAt": "2026-11-19T14:02:37.125Z",
      "child": {
        "id": "child-4",
        "firstName": "Ava",
        "lastName": "Fielding",
        "dateOfBirth": "2021-02-14T00:00:00.000Z"
      },
      "parent": {
        "id": "parent-4",
        "fullName": "Dana Fielding",
        "email": "dana.fielding@example.test"
      },
      "proposals": []
    }
  ],
  "message": "Request completed successfully"
}
```

### GET `/api/v1/specialist/bookings/:id`

Response `200` — single booking in the same shape as above. `404 NOT_FOUND` if the booking does not belong to the specialist.

### POST `/api/v1/specialist/bookings/:id/approve`

No request body. Allowed from `PENDING` or `RESCHEDULE_PENDING`; sets status to `CONFIRMED`. When approving a `RESCHEDULE_PENDING` booking, all of its pending proposals are marked `ACCEPTED`.

Approval checks that the booking's parent matches the child's parent and that another `CONFIRMED` booking does not overlap within 30 minutes (`409 BOOKING_CONFLICT`). If the specialist has availability configured for that weekday, the time must fall inside one of the active windows (`409 OUTSIDE_AVAILABILITY`).

Response `200` — updated booking. `409 INVALID_BOOKING_STATE` otherwise.

### POST `/api/v1/specialist/bookings/:id/reject`

Request body (reason is required):

```json
{
  "reason": "Conflict with another session"
}
```

Response `200` — updated booking with `status: "REJECTED"` and the stored `rejectionReason`. Missing/empty reason returns `400 VALIDATION_ERROR`.

### POST `/api/v1/specialist/bookings/:id/propose-time`

Request body:

```json
{
  "proposedAt": "2026-12-05T11:00:00.000Z",
  "note": "Alternative time"
}
```

Response `200` — booking with `status: "RESCHEDULE_PENDING"`, updated `scheduledAt` and the new proposal:

```json
{
  "success": true,
  "data": {
    "id": "booking-3",
    "status": "RESCHEDULE_PENDING",
    "scheduledAt": "2026-12-05T11:00:00.000Z",
    "proposals": [
      {
        "id": "proposal-1",
        "bookingId": "booking-3",
        "proposedAt": "2026-12-05T11:00:00.000Z",
        "note": "Alternative time",
        "status": "PENDING",
        "createdAt": "2026-11-19T14:02:37.130Z"
      }
    ]
  },
  "message": "Request completed successfully"
}
```

Alternative proposals stay `PENDING` until this specialist approves the reschedule (which marks them `ACCEPTED`). Parent-side acceptance is outside this portal's scope. The proposed time is also checked against existing confirmed bookings and configured availability.

### POST `/api/v1/specialist/bookings/:id/complete`

Request body (optional):

```json
{
  "note": "Session completed; continue daily reading practice."
}
```

Allowed only from `CONFIRMED`. Stores `completedAt` (server time) and `completionNote`, and sets status to `COMPLETED`.

Response `200` — updated booking. `409 INVALID_BOOKING_STATE` for any other status.

### POST `/api/v1/specialist/bookings/:id/no-show`

Request body (optional):

```json
{
  "note": "Patient did not attend scheduled consultation."
}
```

Allowed only from `CONFIRMED` or `RESCHEDULE_PENDING`. Sets booking status to `NO_SHOW` (and linked treatment session to `NO_SHOW` if applicable) and records optional note.

Response `200` — updated booking with `status: "NO_SHOW"`. `409 INVALID_BOOKING_STATE` for any other status.

### GET `/api/v1/specialist/bookings/:id/meeting`

Prepares (or returns) the Jitsi meeting room for a `CONFIRMED` booking with active parental consent. The room name is deterministic: `mindbloom-<bookingId>`; it is stored on the booking the first time this endpoint is called.

Response `200`:

```json
{
  "success": true,
  "data": {
    "bookingId": "booking-1",
    "status": "CONFIRMED",
    "domain": "meet.jit.si",
    "roomName": "mindbloom-booking-1",
    "jwt": null,
    "joinUrl": "https://meet.jit.si/mindbloom-booking-1"
  },
  "message": "Request completed successfully"
}
```

`jwt` is `null` unless `JITSI_APP_ID` and `JITSI_APP_SECRET` are configured; when both are set, a one-hour HS256 Jitsi token is returned. Revoked consent returns `403 CONSENT_REQUIRED`; a non-confirmed booking or mismatched parent returns `403 NO_ELIGIBLE_APPOINTMENT`. Starting a new meeting is blocked this way, but an already-open room is not terminated by the backend.

### GET `/api/v1/specialist/calendar`

Optional query: `?from=2026-11-01&to=2026-11-30` (ISO dates or datetimes; defaults to the current month). Rejected bookings are excluded.

Response `200`:

```json
{
  "success": true,
  "data": {
    "from": "2026-11-01T00:00:00.000Z",
    "to": "2026-11-30T23:59:59.999Z",
    "events": [
      {
        "id": "booking-1",
        "status": "CONFIRMED",
        "scheduledAt": "2026-11-19T08:00:00.000Z",
        "child": { "id": "child-1", "firstName": "Liam", "lastName": "Bennett" }
      }
    ]
  },
  "message": "Request completed successfully"
}
```

---

## 4. My Patients

### GET `/api/v1/specialist/patients`

Response `200` — only authorized children:

```json
{
  "success": true,
  "data": [
    {
      "id": "child-1",
      "firstName": "Liam",
      "lastName": "Bennett",
      "dateOfBirth": "2019-04-12T00:00:00.000Z",
      "parentId": "parent-1",
      "parent": {
        "id": "parent-1",
        "fullName": "Nora Bennett",
        "email": "nora.bennett@example.test"
      }
    }
  ],
  "message": "Request completed successfully"
}
```

### GET `/api/v1/specialist/patients/:childId`

Response `200` — child with parent (same fields as a list item). Unauthorized children return `403`.

### GET `/api/v1/specialist/patients/:childId/clinical-record`

Response `200` — basic child information, developmental milestones, mother's observations, assessment game scores, AI triage history and previous clinical notes:

```json
{
  "success": true,
  "data": {
    "child": {
      "id": "child-1",
      "firstName": "Liam",
      "lastName": "Bennett",
      "dateOfBirth": "2019-04-12T00:00:00.000Z"
    },
    "parent": { "id": "parent-1", "fullName": "Nora Bennett", "email": "nora.bennett@example.test" },
    "milestones": [
      {
        "id": "milestone-1",
        "childId": "child-1",
        "title": "First words",
        "description": "Said 10 recognizable words",
        "achievedAt": "2026-05-03T06:00:00.000Z"
      }
    ],
    "observations": [
      {
        "id": "observation-1",
        "childId": "child-1",
        "content": "Liam is more confident starting conversations at preschool.",
        "observedAt": "2026-11-13T14:00:00.000Z"
      }
    ],
    "assessments": [
      {
        "id": "assessment-1",
        "childId": "child-1",
        "gameName": "Memory Match",
        "score": 82,
        "maxScore": 100,
        "playedAt": "2026-11-11T09:00:00.000Z"
      }
    ],
    "triageHistory": [
      {
        "id": "triage-1",
        "childId": "child-1",
        "riskLevel": "LOW",
        "summary": "No immediate concerns; continue routine monitoring.",
        "createdAt": "2026-11-10T08:00:00.000Z"
      }
    ],
    "clinicalNotes": [
      {
        "id": "note-1",
        "childId": "child-1",
        "specialistId": "spec-1",
        "content": "Liam showed steady progress in expressive language.",
        "createdAt": "2026-11-17T14:00:00.000Z",
        "updatedAt": "2026-11-17T14:00:00.000Z"
      }
    ]
  },
  "message": "Request completed successfully"
}
```

---

## 5. Clinical Notes

All Clinical Notes endpoints require a specialist bearer token. Access to a child
also requires active parental consent and an eligible (`CONFIRMED` or
`COMPLETED`) appointment. Notes are soft-deleted: deleted notes are excluded from
all normal listings and return `404 NOT_FOUND` by ID.

### GET `/api/v1/specialist/patients/:childId/notes`

Response `200` — this specialist's non-deleted notes for an authorized child,
newest first. Each note includes its linked appointment and active activity
snapshots.

```json
{
  "success": true,
  "data": [
    {
      "id": "note-1",
      "childId": "child-1",
      "specialistId": "spec-1",
      "bookingId": "booking-1",
      "booking": { "id": "booking-1", "status": "CONFIRMED", "scheduledAt": "2026-11-19T08:00:00.000Z", "completedAt": null },
      "content": "Liam showed steady progress in expressive language.",
      "recommendation": "Continue daily reading practice.",
      "activities": [
        {
          "id": "cn-activity-1",
          "clinicalNoteId": "note-1",
          "activityId": "sys-picture-naming",
          "title": "Picture Naming",
          "description": "Identify and name objects using picture cards.",
          "instructions": "Identify and name objects using picture cards.",
          "category": "COMMUNICATION_LANGUAGE",
          "developmentalArea": "Expressive Language",
          "durationMinutes": 15,
          "difficultyLevel": "EASY",
          "materials": null,
          "mediaReference": null,
          "specialistNotes": "Start with familiar picture cards.",
          "removedAt": null,
          "createdAt": "2026-11-17T14:00:01.000Z"
        }
      ],
      "deletedAt": null,
      "createdAt": "2026-11-17T14:00:00.000Z",
      "updatedAt": "2026-11-17T14:00:00.000Z"
    }
  ],
  "message": "Request completed successfully"
}
```

### GET `/api/v1/clinical-notes/:noteId`

Response `200` — full note, linked appointment and active activity snapshots.
`?includeRemovedActivities=true` also returns snapshots removed from the current
selection, preserving history. Returns `404 NOT_FOUND` for another specialist's
or a soft-deleted note.

### POST `/api/v1/specialist/patients/:childId/notes`

Request body:

```json
{
  "content": "Follow-up: continue daily reading practice.",
  "bookingId": "booking-1",
  "recommendation": "Read together for 10 minutes every evening.",
  "activityIds": ["sys-picture-naming"],
  "specialistNotes": { "sys-picture-naming": "Start with familiar cards." },
  "newActivities": [
    {
      "title": "Custom bead sequencing",
      "description": "Sequence large beads by colour.",
      "category": "FINE_MOTOR",
      "developmentalArea": "Hand Control",
      "durationMinutes": 12,
      "difficultyLevel": "EASY",
      "specialistNotes": "Use at the next session."
    }
  ]
}
```

`content` is required. `bookingId` is optional; when provided it must belong to
this child/specialist and be `CONFIRMED` or `COMPLETED`, otherwise `403
NO_ELIGIBLE_APPOINTMENT`. When omitted, the most recent eligible appointment is
linked automatically. `activityIds` may only reference active global activities
or active custom activities owned by the caller. `newActivities` creates custom
activities in the specialist library from the same workflow; ownership comes
from the JWT. No `ActivityAssignment` is created by either flow.

Response `201` — created note with `activities` snapshots. Creating a note for a
child whose consent is revoked returns `403 CONSENT_REQUIRED`.

### PUT `/api/v1/clinical-notes/:noteId`

Request body — any subset of the editable fields:

```json
{
  "content": "Updated assessment narrative.",
  "recommendation": "Practise twice daily.",
  "bookingId": "booking-1",
  "activityIds": ["sys-bead-threading"],
  "addActivityIds": ["sys-picture-naming"],
  "removeActivityIds": ["sys-picture-naming"],
  "newActivities": [],
  "specialistNotes": { "sys-bead-threading": "Repeat twice a week." }
}
```

- `activityIds` replaces the whole current selection.
- `addActivityIds` / `removeActivityIds` change the selection incrementally.
- `newActivities` creates and links custom activities in the same transaction.
- Removal is soft (`ClinicalNoteActivity.removedAt`); snapshots are never deleted.
- `bookingId` / `treatmentPlanSessionId` are validated with the same appointment rules as creation.

Response `200` — updated note with active snapshots. `400 VALIDATION_ERROR` when
no editable field is supplied; `404 NOT_FOUND` for another specialist's note.

### DELETE `/api/v1/clinical-notes/:noteId`

Owner-only soft delete. Response `200` — note with a non-null `deletedAt`.
Linked activity templates, snapshots and appointment history are preserved.
Repeated deletes return `404 NOT_FOUND`.

---

## 6. Activity Assignments (Legacy — deprecated catalog mutation)

These routes are retained because Mother Portal assignment history and
completion still depend on `ActivityAssignment`. They are **not** the Activity
catalog: use `/api/v1/activities` for the library and `/api/v1/clinical-notes/...`
for note activity selection. Catalog fields passed to these routes may no longer
modify global or another specialist's activities: such an update returns `403
ACTIVITY_NOT_OWNED`, and reusing an inaccessible or inactive catalog row returns
`404 ACTIVITY_NOT_ACCESSIBLE` / `409 INACTIVE_ACTIVITY`.

The reusable content lives in the `Activity` catalog (`title`, `instructions`, `category`, `mediaReference`, `durationMinutes`). Assigning it to a child creates a separate `ActivityAssignment` with `frequency`, optional `dueDate`, `status` (`ASSIGNED` / `IN_PROGRESS` / `COMPLETED` / `RETRACTED`), `completed`, `completedAt` and `source` (default `SPECIALIST`). Specialist responses flatten the catalog fields onto the assignment for convenience; the two records remain separate. Retracted assignments are hidden from the list. Activity responses include `statusEnum`.

### GET `/api/v1/specialist/activities`

Response `200` — non-retracted activities for authorized children only:

```json
{
  "success": true,
  "data": [
    {
      "id": "activity-2",
      "childId": "child-1",
      "specialistId": "spec-1",
      "title": "Emotion cards",
      "instructions": "Name the feeling shown on each card.",
      "mediaReference": null,
      "durationMinutes": 15,
      "frequency": "3 times per week",
      "dueDate": "2026-11-24T16:00:00.000Z",
      "completed": false,
      "retractedAt": null,
      "createdAt": "2026-11-18T10:00:00.000Z",
      "updatedAt": "2026-11-18T10:00:00.000Z",
      "child": { "id": "child-1", "firstName": "Liam", "lastName": "Bennett" }
    }
  ],
  "message": "Request completed successfully"
}
```

### POST `/api/v1/specialist/patients/:childId/activities`

Request body:

```json
{
  "title": "Emotion cards",
  "instructions": "Name the feeling shown on each card.",
  "category": "SOCIAL_EMOTIONAL",
  "mediaReference": "emotion-cards.pdf",
  "durationMinutes": 15,
  "frequency": "3 times per week",
  "dueDate": "2026-12-01T18:00:00.000Z",
  "status": "ASSIGNED",
  "source": "SPECIALIST"
}
```

`mediaReference`, `category`, `source`, `status` and `dueDate` are optional. `completed` defaults to `false`; sending `completed: true` or `status: "COMPLETED"` also sets `completedAt` to the server time. Pass an optional `activityId` to reuse an existing catalog activity instead of creating a new one.

Response `201` — created activity (same shape as list item, without `child`).

### PATCH `/api/v1/specialist/activities/:id`

Request body — any subset of the activity fields:

```json
{
  "completed": true,
  "title": "Emotion cards (week 2)"
}
```

Response `200` — updated activity. `400 VALIDATION_ERROR` when no updatable field is provided; `409 INVALID_ACTIVITY_STATE` if the activity is already retracted.

### POST `/api/v1/specialist/activities/:id/retract`

No request body. Sets `retractedAt` and `status: "RETRACTED"`; retracted activities are hidden from the list and can no longer be updated or retracted again.

Response `200` — updated activity with a non-null `retractedAt`.

---

## 7. Specialist Profile & Availability

### GET `/api/v1/specialist/profile`

Response `200` — same object as `GET /api/v1/auth/me`.

### PATCH `/api/v1/specialist/profile`

Request body — any subset of `fullName`, `specialty`, `licenseNumber`, `phone`, `bio`, `email`:

```json
{
  "phone": "555-0199",
  "bio": "Updated bio."
}
```

Response `200` — updated profile.

### GET `/api/v1/specialist/availability`

Response `200`:

```json
{
  "success": true,
  "data": [
    { "id": "slot-1", "specialistId": "spec-1", "dayOfWeek": 1, "startTime": "09:00", "endTime": "17:00", "status": "ACTIVE", "lockedUntil": null },
    { "id": "slot-1b", "specialistId": "spec-1", "dayOfWeek": 1, "startTime": "17:30", "endTime": "19:00", "status": "ACTIVE", "lockedUntil": null }
  ],
  "message": "Request completed successfully"
}
```

`dayOfWeek`: `0` = Sunday … `6` = Saturday. Times use `HH:mm` (24-hour). Multiple non-overlapping windows per weekday are allowed.

### PUT `/api/v1/specialist/availability`

Replaces all slots. Request body:

```json
{
  "slots": [
    { "dayOfWeek": 1, "startTime": "09:00", "endTime": "17:00" },
    { "dayOfWeek": 1, "startTime": "17:30", "endTime": "19:00" },
    { "dayOfWeek": 2, "startTime": "09:00", "endTime": "15:00" }
  ]
}
```

Rules: at least one slot, `startTime < endTime`, and no two slots on the same weekday may overlap (`409 CONFLICT`).

Response `200` — the new slot list.

### POST `/api/v1/specialist/availability`

Creates one slot. Request body:

```json
{
  "dayOfWeek": 3,
  "startTime": "09:00",
  "endTime": "12:00",
  "status": "ACTIVE",
  "lockedUntil": null
}
```

Response `201` — the created slot. Overlaps an existing window → `409 CONFLICT`.

### PATCH `/api/v1/specialist/availability/:id`

Updates any subset of `dayOfWeek`, `startTime` (or alias `start`), `endTime` (or alias `end`), `status` (`ACTIVE` / `INACTIVE`), `lockedUntil`.

```json
{
  "startTime": "09:00",
  "endTime": "13:00",
  "status": "ACTIVE"
}
```

Aliases `"start"` and `"end"` are also supported:
```json
{
  "start": "09:00",
  "end": "13:00",
  "status": "ACTIVE"
}
```

Response `200` — the updated slot. `404 NOT_FOUND` when the slot is not owned by this specialist; `409 CONFLICT` on overlap.

### DELETE `/api/v1/specialist/availability/:id`

Response `200`: `{ "id": "slot-1", "deleted": true }`.

---

## 8. Telehealth configuration

Telehealth uses an external Jitsi room; no video infrastructure is built in this backend. Configure:

| Variable | Purpose | Default |
| --- | --- | --- |
| `JITSI_DOMAIN` | Domain used in `domain` and `joinUrl` | `meet.jit.si` |
| `JITSI_APP_ID` | Jitsi/JaaS app ID for signed JWTs | empty (no JWT) |
| `JITSI_APP_SECRET` | Secret used to sign the one-hour JWT | empty (no JWT) |

Use `GET /api/v1/specialist/bookings/:id/meeting` to obtain the React-SDK-compatible `domain`, `roomName`, `jwt` and `joinUrl`. With public `meet.jit.si`, `jwt` is `null`; with a self-hosted app, set both app variables to receive a signed token.


---

## 9. Specialist Pricing & Treatment Plan System

### Pricing Settings

#### GET `/api/v1/specialist/pricing`
Returns the specialist's current consultation fee, follow-up session fee, and currency.

Response `200`:
```json
{
  "success": true,
  "data": {
    "consultationFee": 250,
    "sessionFee": 200,
    "currency": "EGP"
  },
  "message": "Request completed successfully"
}
```

#### PATCH `/api/v1/specialist/pricing`
Updates the specialist's pricing settings. Values must be non-negative integers.

Request body:
```json
{
  "consultationFee": 250,
  "sessionFee": 200,
  "currency": "EGP"
}
```

Response `200`:
```json
{
  "success": true,
  "data": {
    "consultationFee": 250,
    "sessionFee": 200,
    "currency": "EGP"
  },
  "message": "Request completed successfully"
}
```

---

### Treatment Plans

A Treatment Plan is created by a specialist after an initial consultation assessment. Doctor manually schedules every session date and time.

Scheduling rule: the specialist may choose any future date/time for plan
sessions, including times outside their own `AvailabilitySlot` windows — those
windows are informational and are never enforced for plan sessions. The only
scheduling rejection is a real conflict: another active booking overlapping the
slot (`409 BOOKING_CONFLICT` / `409 CHILD_BOOKING_CONFLICT`), overlapping sessions
inside the same plan (`409 INTERNAL_SCHEDULE_CONFLICT`), or a past time
(`409 SLOT_IN_PAST`). Mother appointment booking still respects availability
windows.

Every plan is linked to the consultation booking that produced it:

- If `consultationBookingId` is supplied and belongs to the same specialist/child
  pair with status `COMPLETED` or `CONFIRMED`, that ID is used.
- Otherwise the **first `COMPLETED` booking** for that specialist/child pair is
  selected automatically (oldest `completedAt` first). Generated plan-session
  bookings are excluded from this lookup.
- An invalid explicit ID is rejected with `403 NO_ELIGIBLE_CONSULTATION`.
- The response exposes both `consultationBookingId` and a `consultationBooking`
  summary. If no completed consultation exists yet, the plan is created with
  `consultationBookingId: null`.

#### Status Lifecycle:
`DRAFT` → `PENDING_MOTHER_APPROVAL` ⇄ `MODIFICATION_REQUESTED` → `PENDING_PAYMENT` → `ACTIVE` → `COMPLETED`
(Plans may also transition to `CANCELLED` or `DECLINED` where permitted).

#### POST `/api/v1/specialist/treatment-plans`
Creates a new Treatment Plan in `DRAFT` status with doctor-scheduled sessions.

Request body:
```json
{
  "childId": "child-1",
  "title": "Comprehensive Language & Expression Intervention",
  "description": "Multi-week structured development plan targeting expressive sentence structures.",
  "treatmentGoals": "Child will formulate 3-word sentences and respond to open questions.",
  "totalSessions": 2,
  "sessionDurationMinutes": 30,
  "sessionFee": 250,
  "currency": "EGP",
  "discount": 0,
  "sessions": [
    {
      "sessionNumber": 1,
      "scheduledAt": "2026-12-07T10:00:00.000Z",
      "durationMinutes": 30,
      "notes": "Session 1 - Phonemic awareness"
    },
    {
      "sessionNumber": 2,
      "scheduledAt": "2026-12-14T10:00:00.000Z",
      "durationMinutes": 30,
      "notes": "Session 2 - Expressive vocabulary practice"
    }
  ]
}
```

Response `201`:
```json
{
  "success": true,
  "data": {
    "id": "plan-1",
    "title": "Comprehensive Language & Expression Intervention",
    "status": "DRAFT",
    "statusEnum": ["DRAFT", "PENDING_MOTHER_APPROVAL", "MODIFICATION_REQUESTED", "APPROVED", "PENDING_PAYMENT", "ACTIVE", "COMPLETED", "CANCELLED", "DECLINED"],
    "totalSessions": 2,
    "sessionDurationMinutes": 30,
    "sessionFee": 250,
    "subtotal": 500,
    "discount": 0,
    "totalAmount": 500,
    "currency": "EGP",
    "sessions": [
      {
        "id": "plan-1-s1",
        "sessionNumber": 1,
        "scheduledAt": "2026-12-07T10:00:00.000Z",
        "durationMinutes": 30,
        "sessionFee": 250,
        "currency": "EGP",
        "status": "SCHEDULED",
        "statusEnum": ["SCHEDULED", "COMPLETED", "CANCELLED", "RESCHEDULED", "NO_SHOW"]
      }
    ],
    "progress": {
      "totalSessions": 2,
      "completedSessions": 0,
      "upcomingSessions": 2,
      "cancelledSessions": 0,
      "remainingSessions": 2,
      "progressPercentage": 0
    }
  },
  "message": "Request completed successfully"
}
```

#### GET `/api/v1/specialist/treatment-plans`
Lists treatment plans created by the specialist. Supports `status`, `childId`, `page`, `limit` query parameters.

#### GET `/api/v1/specialist/treatment-plans/:id`
Retrieves treatment plan details, sessions, invoices, progress calculation, and revision history.

#### PATCH `/api/v1/specialist/treatment-plans/:id`
Updates a plan in `DRAFT` or `MODIFICATION_REQUESTED` state. Accepts `title`,
`description`, `treatmentGoals` (alias: `goals`), `status`, `totalSessions`,
`sessionFee`, `currency`, `sessionDurationMinutes`, `discount`, and `sessions`.

`description` and `treatmentGoals` may be strings or `null`; both are persisted
on the plan and returned in the response. `status` is validated against
`TREATMENT_PLAN_STATUS_ENUM` (all `TreatmentPlanStatus` values: `DRAFT`,
`PENDING_MOTHER_APPROVAL`, `MODIFICATION_REQUESTED`, `APPROVED`,
`PENDING_PAYMENT`, `ACTIVE`, `COMPLETED`, `CANCELLED`, `DECLINED`). An invalid
value returns `400 VALIDATION_ERROR`. The response always includes the
`statusEnum` array. Changing `status` records `fromStatus`/`toStatus` in the
revision history.

```json
{
  "description": "Revised multi-week intervention description.",
  "treatmentGoals": "Child will formulate 4-word sentences independently.",
  "status": "MODIFICATION_REQUESTED"
}
```

Note: because a draft may be moved to any status directly, the normal
`submit`/`approve`/`pay` transitions should still be used for the standard
workflow.

#### POST `/api/v1/specialist/treatment-plans/:id/submit`
Submits the treatment plan to the mother for approval. All planned sessions must be scheduled. Status transitions to `PENDING_MOTHER_APPROVAL`.

#### POST `/api/v1/specialist/treatment-plans/:id/cancel`
Cancels the treatment plan and uncompleted sessions.

---

### Treatment Plan Sessions

#### GET `/api/v1/specialist/treatment-plans/:id/sessions`
Lists all sessions for the treatment plan.

#### GET `/api/v1/specialist/treatment-plans/:id/sessions/:sessionId`
Gets detailed session information, including linked Booking.

#### POST `/api/v1/specialist/treatment-plans/:id/sessions/:sessionId/complete`
Marks a session as `COMPLETED`. Updates progress, linked `Booking`, and if all sessions in the plan are completed, transitions the plan to `COMPLETED`.

Request body:
```json
{
  "note": "Session completed successfully."
}
```

#### GET `/api/v1/specialist/treatment-plans/:id/invoice`
Gets the financial invoice, price snapshots, and payment status for the plan.

---

## Activity Management System

All activity endpoints require a specialist bearer token. `/api/activities` and
`/api/clinical-notes` are unversioned aliases of `/api/v1/activities` and
`/api/v1/clinical-notes`.

### Catalog rules

- System activities: `isGlobal: true`, `createdBySpecialistId: null`, visible to all specialists, read-only.
- Custom activities: `isGlobal: false`, owner ID taken from the JWT, visible only to the owner.
- Deletion is a soft deactivation (`isActive: false`); historical clinical-note links are preserved.

### `GET /api/v1/activities`

Supports `source=all|global|custom`, `category`, `developmentalArea`, `search`,
`ageMonths`, and `includeInactive=true`.

Example response item:

```json
{
  "id": "sys-picture-naming",
  "title": "Picture Naming",
  "description": "Identify and name objects using picture cards.",
  "instructions": "Identify and name objects using picture cards.",
  "category": "COMMUNICATION_LANGUAGE",
  "developmentalArea": "Expressive Language",
  "minAge": 24,
  "maxAge": 72,
  "durationMinutes": 15,
  "difficultyLevel": "EASY",
  "isGlobal": true,
  "isActive": true,
  "source": "GLOBAL",
  "sourceEnum": ["GLOBAL", "CUSTOM"]
}
```

### `POST /api/v1/activities`

```json
{
  "title": "Custom Bead Sequencing",
  "description": "Sequence large beads by colour before threading them.",
  "instructions": "Ask the child to copy a three-bead colour pattern.",
  "category": "FINE_MOTOR",
  "developmentalArea": "Fine Motor Coordination",
  "minAge": 36,
  "maxAge": 84,
  "durationMinutes": 12,
  "difficultyLevel": "MEDIUM",
  "materials": "Large beads and cord"
}
```

Returns `201` with `isGlobal: false`, `isActive: true`, and
`createdBySpecialistId` set from the authenticated specialist.

### `PUT /api/v1/activities/:id` and `DELETE /api/v1/activities/:id`

`PUT` updates an owned custom activity; global or another specialist's activity
returns `403 ACTIVITY_NOT_OWNED` or `404 NOT_FOUND`. `DELETE` sets
`isActive: false` without removing clinical-note history.

### `GET|POST /api/v1/clinical-notes/:id/activities`

`POST` accepts one or more `activityIds` and optional `specialistNotes`:

```json
{
  "activityIds": ["sys-picture-naming", "{{customActivityId}}"],
  "specialistNotes": {
    "{{customActivityId}}": "Use during the next follow-up session."
  }
}
```

Each stored link snapshots title, description, instructions, category,
developmental area, duration, difficulty, materials, and media reference at
attach time. Later activity edits do not change historical note rows. Removing
an activity from a note sets `removedAt`; re-attaching it refreshes and
reactivates the snapshot.

### Clinical note CRUD with activity selection

See section 5 for `GET|PUT|DELETE /api/v1/clinical-notes/:noteId`. Note creation
and editing accept `activityIds`, `addActivityIds`, `removeActivityIds` and
`newActivities`; the latter creates a custom activity in the library and links
it without creating an `ActivityAssignment`. All note/activity changes for a
single request are transactional.

### Existing assignment endpoints preserved

- `GET /api/v1/specialist/activities` — list assigned activities.
- `GET /api/v1/activities/assigned` — alias for assigned activities.
- `PATCH /api/v1/activities/assignments/:id/complete` — specialist completion.
- `PATCH /api/v1/specialist/activities/assignments/:id/complete` — legacy alias.
- `POST /api/v1/mother/activities/:id/complete` — mother completion.

### Seeding and migration

Run `npm run db:seed:activities` to upsert the 21 predefined activities
idempotently. `npm run db:seed` also calls the same seed function after its
existing development fixtures are created.

Migration `20261122040000_clinical_note_crud` adds nullable
`ClinicalNote.deletedAt` and `ClinicalNoteActivity.removedAt` columns plus their
indexes. It is additive and non-destructive; no existing rows or activity
templates are removed.
