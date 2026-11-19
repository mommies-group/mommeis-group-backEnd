# MindBloom Specialist Portal — Backend API

Prototype REST API for the Specialist Portal only. Built with Node.js, Express, PostgreSQL and Prisma.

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

Common error codes:

| Code | HTTP | Meaning |
| --- | --- | --- |
| `VALIDATION_ERROR` | 400 | Missing or invalid request field |
| `INVALID_JSON` | 400 | Malformed JSON body |
| `UNAUTHORIZED` | 401 | No/invalid credentials or unknown specialist |
| `INVALID_TOKEN` | 401 | JWT is invalid or expired |
| `INVALID_CREDENTIALS` | 401 | Wrong email or password |
| `FORBIDDEN` | 403 | Token role is not a specialist |
| `CONSENT_REQUIRED` | 403 | Parental consent is missing or revoked |
| `NO_ELIGIBLE_APPOINTMENT` | 403 | No CONFIRMED/COMPLETED appointment for this child |
| `NOT_FOUND` | 404 | Resource does not exist or is not owned by this specialist |
| `INVALID_BOOKING_STATE` | 409 | Booking transition is not allowed |
| `CONFLICT` | 409 | Unique field already in use |
| `INTERNAL_ERROR` | 500 | Unexpected server error |

Except for `POST /api/v1/auth/login`, every endpoint requires:

```http
Authorization: Bearer <token>
```

## Privacy and consent rules

A child is visible to a specialist only when **both** are true:

1. Parental consent for that specialist is active.
2. The specialist has a `CONFIRMED` or `COMPLETED` booking with the child.

These checks are applied to patient list, patient detail, clinical record, notes, and activity endpoints. A revoked consent returns `403 CONSENT_REQUIRED`; a pending-only booking returns `403 NO_ELIGIBLE_APPOINTMENT`. Bookings and calendar endpoints are intentionally not filtered this way so that pending requests can still be reviewed.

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

Definitions: `todaySessions` = `CONFIRMED` bookings scheduled today; `activePatients` = authorized children (active consent + eligible appointment); `recentActivities` = latest 5 notes and non-retracted activities combined.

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

No request body. Allowed from `PENDING` or `RESCHEDULE_PENDING`; sets status to `CONFIRMED`.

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

Alternative proposals always stay `PENDING` until a parent accepts them (parent acceptance is outside this portal's scope).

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

### GET `/api/v1/specialist/patients/:childId/notes`

Response `200` — this specialist's notes for an authorized child, newest first:

```json
{
  "success": true,
  "data": [
    {
      "id": "note-1",
      "childId": "child-1",
      "specialistId": "spec-1",
      "content": "Liam showed steady progress in expressive language.",
      "createdAt": "2026-11-17T14:00:00.000Z",
      "updatedAt": "2026-11-17T14:00:00.000Z"
    }
  ],
  "message": "Request completed successfully"
}
```

### POST `/api/v1/specialist/patients/:childId/notes`

Request body:

```json
{
  "content": "Follow-up: continue daily reading practice."
}
```

Response `201` — created note in the same shape. Creating a note for a child whose consent is revoked returns `403 CONSENT_REQUIRED`.

---

## 6. Activity Creator

Activity fields: `title`, `instructions`, optional `mediaReference`, `durationMinutes`, `frequency`, optional `dueDate`, `completed`.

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
  "mediaReference": "emotion-cards.pdf",
  "durationMinutes": 15,
  "frequency": "3 times per week",
  "dueDate": "2026-12-01T18:00:00.000Z"
}
```

`mediaReference` and `dueDate` are optional; `completed` defaults to `false`.

Response `201` — created activity (same shape as list item, without `child`).

### PATCH `/api/v1/specialist/activities/:id`

Request body — any subset of the activity fields:

```json
{
  "completed": true,
  "title": "Emotion cards (week 2)"
}
```

Response `200` — updated activity. `400 VALIDATION_ERROR` when no updatable field is provided.

### POST `/api/v1/specialist/activities/:id/retract`

No request body. Sets `retractedAt`; retracted activities are hidden from the list.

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
    { "id": "slot-1", "specialistId": "spec-1", "dayOfWeek": 1, "startTime": "09:00", "endTime": "17:00" },
    { "id": "slot-2", "specialistId": "spec-1", "dayOfWeek": 2, "startTime": "09:00", "endTime": "17:00" }
  ],
  "message": "Request completed successfully"
}
```

`dayOfWeek`: `0` = Sunday … `6` = Saturday. Times use `HH:mm` (24-hour).

### PUT `/api/v1/specialist/availability`

Replaces all slots. Request body:

```json
{
  "slots": [
    { "dayOfWeek": 1, "startTime": "09:00", "endTime": "17:00" },
    { "dayOfWeek": 2, "startTime": "09:00", "endTime": "15:00" }
  ]
}
```

Rules: at least one slot, unique days, `startTime < endTime`.

Response `200` — the new slot list.

---

## Not implemented

Telehealth has no endpoints. Video calls are a frontend placeholder; no live video or Jitsi integration is included.
