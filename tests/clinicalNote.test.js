import test, { after, before, describe } from "node:test";
import assert from "node:assert/strict";
import prisma from "../src/config/database.js";
import { apiRequest, closeTestServer, setupTestServer } from "./helpers.js";

describe("Clinical Notes CRUD & inline activity selection", () => {
  let specialistToken;
  let secondSpecialistToken;
  let motherToken;
  let foreignActivityId;
  let deletedNoteId;
  const createdNoteIds = [];
  const createdActivityIds = [];
  const createdAssignmentIds = [];
  let consentBefore;

  const auth = (token) => ({ Authorization: `Bearer ${token}` });

  const createNote = async (overrides = {}) => {
    const res = await apiRequest("/api/v1/specialist/patients/child-1/notes", {
      method: "POST",
      headers: auth(specialistToken),
      body: JSON.stringify({
        content: `CRUD verification note ${Date.now()}-${Math.random()}`,
        ...overrides,
      }),
    });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    createdNoteIds.push(res.body.data.id);
    for (const link of res.body.data.activities || []) {
      if (link.activityId.startsWith("sys-")) continue;
      if (!createdActivityIds.includes(link.activityId)) {
        createdActivityIds.push(link.activityId);
      }
    }
    return res.body.data;
  };

  const noteUrl = (id) => `/api/v1/clinical-notes/${id}`;

  before(async () => {
    const ctx = await setupTestServer();
    specialistToken = ctx.specialistToken;
    secondSpecialistToken = ctx.secondSpecialistToken;
    motherToken = ctx.motherToken;

    const foreign = await apiRequest("/api/v1/activities", {
      method: "POST",
      headers: auth(secondSpecialistToken),
      body: JSON.stringify({
        title: `Private activity ${Date.now()}`,
        description: "Owned by the second specialist only.",
        category: "GENERAL",
        developmentalArea: "Language",
        durationMinutes: 10,
      }),
    });
    assert.equal(foreign.status, 201, JSON.stringify(foreign.body));
    foreignActivityId = foreign.body.data.id;
    createdActivityIds.push(foreignActivityId);
  });

  after(async () => {
    if (consentBefore) {
      await prisma.consent.update({
        where: { id: "consent-1" },
        data: {
          isActive: consentBefore.isActive,
          revokedAt: consentBefore.revokedAt,
        },
      });
    }

    if (createdNoteIds.length > 0) {
      await prisma.clinicalNoteActivity.deleteMany({
        where: { clinicalNoteId: { in: createdNoteIds } },
      });
      await prisma.clinicalNote.deleteMany({
        where: { id: { in: createdNoteIds } },
      });
    }
    if (createdAssignmentIds.length > 0) {
      await prisma.activityAssignment.deleteMany({
        where: { id: { in: createdAssignmentIds } },
      });
    }
    if (createdActivityIds.length > 0) {
      await prisma.activity.deleteMany({
        where: { id: { in: createdActivityIds } },
      });
    }
    await closeTestServer();
  });

  test("1. GET note detail returns content, activity snapshots and linked appointment", async () => {
    const note = await createNote({ activityIds: ["sys-picture-naming"] });
    const res = await apiRequest(noteUrl(note.id), {
      headers: auth(specialistToken),
    });

    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.data.id, note.id);
    assert.equal(res.body.data.content, note.content);
    assert.ok(note.bookingId);
    assert.equal(res.body.data.booking.id, note.bookingId);
    assert.ok(["CONFIRMED", "COMPLETED"].includes(res.body.data.booking.status));
    assert.equal(res.body.data.activities.length, 1);
    assert.equal(res.body.data.activities[0].activityId, "sys-picture-naming");
    assert.ok(res.body.data.activities[0].title);
  });

  test("2. Another specialist cannot read a private clinical note", async () => {
    const note = await createNote();
    const res = await apiRequest(noteUrl(note.id), {
      headers: auth(secondSpecialistToken),
    });

    assert.equal(res.status, 404);
    assert.equal(res.body.error.code, "NOT_FOUND");
  });

  test("3. A mother token cannot read specialist clinical notes", async () => {
    const note = await createNote();
    const res = await apiRequest(noteUrl(note.id), {
      headers: auth(motherToken),
    });

    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, "FORBIDDEN");
  });

  test("4. Unauthenticated note detail request is rejected", async () => {
    const note = await createNote();
    const res = await apiRequest(noteUrl(note.id));

    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, "UNAUTHORIZED");
  });

  test("5. PUT updates content and recommendation without dropping activities", async () => {
    const note = await createNote({ activityIds: ["sys-picture-naming"] });
    const res = await apiRequest(noteUrl(note.id), {
      method: "PUT",
      headers: auth(specialistToken),
      body: JSON.stringify({
        content: "Updated assessment narrative.",
        recommendation: "Practise twice daily.",
      }),
    });

    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.data.content, "Updated assessment narrative.");
    assert.equal(res.body.data.recommendation, "Practise twice daily.");
    assert.equal(res.body.data.activities.length, 1);
  });

  test("6. PUT replaces the activity selection and keeps removed snapshots in history", async () => {
    const note = await createNote({ activityIds: ["sys-picture-naming"] });
    const res = await apiRequest(noteUrl(note.id), {
      method: "PUT",
      headers: auth(specialistToken),
      body: JSON.stringify({ activityIds: ["sys-bead-threading"] }),
    });

    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.deepEqual(
      res.body.data.activities.map((item) => item.activityId),
      ["sys-bead-threading"],
    );

    const history = await apiRequest(
      `${noteUrl(note.id)}?includeRemovedActivities=true`,
      { headers: auth(specialistToken) },
    );
    assert.equal(history.status, 200);
    assert.equal(history.body.data.activities.length, 2);
    assert.ok(
      history.body.data.activities.some(
        (item) => item.activityId === "sys-picture-naming" && item.removedAt,
      ),
    );
  });

  test("7. PUT addActivityIds appends without removing existing activities", async () => {
    const note = await createNote({ activityIds: ["sys-picture-naming"] });
    const res = await apiRequest(noteUrl(note.id), {
      method: "PUT",
      headers: auth(specialistToken),
      body: JSON.stringify({ addActivityIds: ["sys-bead-threading"] }),
    });

    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.deepEqual(
      res.body.data.activities.map((item) => item.activityId).sort(),
      ["sys-bead-threading", "sys-picture-naming"],
    );
  });

  test("8. PUT removeActivityIds soft-removes the link but preserves the snapshot", async () => {
    const note = await createNote({
      activityIds: ["sys-picture-naming", "sys-bead-threading"],
    });
    const res = await apiRequest(noteUrl(note.id), {
      method: "PUT",
      headers: auth(specialistToken),
      body: JSON.stringify({ removeActivityIds: ["sys-picture-naming"] }),
    });

    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.deepEqual(
      res.body.data.activities.map((item) => item.activityId),
      ["sys-bead-threading"],
    );

    const stored = await prisma.clinicalNoteActivity.findUnique({
      where: {
        clinicalNoteId_activityId: {
          clinicalNoteId: note.id,
          activityId: "sys-picture-naming",
        },
      },
    });
    assert.ok(stored);
    assert.ok(stored.removedAt);
  });

  test("9. PUT can create a new custom activity inline and link it to the note", async () => {
    const note = await createNote();
    const assignmentsBefore = await prisma.activityAssignment.count({
      where: { childId: "child-1", specialistId: "spec-1" },
    });

    const res = await apiRequest(noteUrl(note.id), {
      method: "PUT",
      headers: auth(specialistToken),
      body: JSON.stringify({
        newActivities: [
          {
            title: `Inline edited activity ${Date.now()}`,
            description: "Created while editing a clinical note.",
            category: "FINE_MOTOR",
            developmentalArea: "Hand Control",
            durationMinutes: 9,
            difficultyLevel: "EASY",
            specialistNotes: "Practise with large beads.",
          },
        ],
      }),
    });

    assert.equal(res.status, 200, JSON.stringify(res.body));
    const link = res.body.data.activities[0];
    assert.ok(link);
    createdActivityIds.push(link.activityId);

    const activity = await prisma.activity.findUnique({
      where: { id: link.activityId },
    });
    assert.equal(activity.createdBySpecialistId, "spec-1");
    assert.equal(activity.isGlobal, false);
    assert.equal(activity.isActive, true);

    const assignmentsAfter = await prisma.activityAssignment.count({
      where: { childId: "child-1", specialistId: "spec-1" },
    });
    assert.equal(assignmentsAfter, assignmentsBefore);
  });

  test("10. PUT rejects an invalid inline activity payload", async () => {
    const note = await createNote();
    const res = await apiRequest(noteUrl(note.id), {
      method: "PUT",
      headers: auth(specialistToken),
      body: JSON.stringify({
        newActivities: [{ title: "No duration", description: "Invalid" }],
      }),
    });

    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, "VALIDATION_ERROR");
  });

  test("11. PUT rejects another specialist's private activity", async () => {
    const note = await createNote();
    const res = await apiRequest(noteUrl(note.id), {
      method: "PUT",
      headers: auth(specialistToken),
      body: JSON.stringify({ activityIds: [foreignActivityId] }),
    });

    assert.equal(res.status, 404);
    assert.equal(res.body.error.code, "ACTIVITY_NOT_ACCESSIBLE");
  });

  test("12. Another specialist cannot update a private clinical note", async () => {
    const note = await createNote();
    const res = await apiRequest(noteUrl(note.id), {
      method: "PUT",
      headers: auth(secondSpecialistToken),
      body: JSON.stringify({ content: "Unauthorized edit" }),
    });

    assert.equal(res.status, 404);
    assert.equal(res.body.error.code, "NOT_FOUND");
  });

  test("13. PUT rejects an ineligible linked appointment", async () => {
    const note = await createNote();
    const res = await apiRequest(noteUrl(note.id), {
      method: "PUT",
      headers: auth(specialistToken),
      body: JSON.stringify({ bookingId: "booking-6" }),
    });

    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, "NO_ELIGIBLE_APPOINTMENT");
  });

  test("14. PUT with no editable fields is rejected", async () => {
    const note = await createNote();
    const res = await apiRequest(noteUrl(note.id), {
      method: "PUT",
      headers: auth(specialistToken),
      body: JSON.stringify({ unexpected: "value" }),
    });

    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, "VALIDATION_ERROR");
  });

  test("15. DELETE soft-deletes a note and returns its deletion timestamp", async () => {
    const note = await createNote();
    deletedNoteId = note.id;
    const res = await apiRequest(noteUrl(note.id), {
      method: "DELETE",
      headers: auth(specialistToken),
    });

    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.data.id, note.id);
    assert.ok(res.body.data.deletedAt);
  });

  test("16. A deleted note cannot be fetched by id", async () => {
    const res = await apiRequest(noteUrl(deletedNoteId), {
      headers: auth(specialistToken),
    });

    assert.equal(res.status, 404);
    assert.equal(res.body.error.code, "NOT_FOUND");
  });

  test("17. A deleted note is hidden from the patient note list", async () => {
    const res = await apiRequest(
      "/api/v1/specialist/patients/child-1/notes",
      { headers: auth(specialistToken) },
    );

    assert.equal(res.status, 200);
    assert.ok(Array.isArray(res.body.data));
    assert.ok(!res.body.data.some((item) => item.id === deletedNoteId));
  });

  test("18. A deleted note is hidden from the clinical record", async () => {
    const res = await apiRequest(
      "/api/v1/specialist/patients/child-1/clinical-record",
      { headers: auth(specialistToken) },
    );

    assert.equal(res.status, 200);
    assert.ok(
      !res.body.data.clinicalNotes.some((item) => item.id === deletedNoteId),
    );
  });

  test("19. Another specialist cannot delete a private note", async () => {
    const note = await createNote();
    const res = await apiRequest(noteUrl(note.id), {
      method: "DELETE",
      headers: auth(secondSpecialistToken),
    });

    assert.equal(res.status, 404);
    const stored = await prisma.clinicalNote.findUnique({
      where: { id: note.id },
    });
    assert.equal(stored.deletedAt, null);
  });

  test("20. POST note creation can create a custom activity in the same transaction", async () => {
    const assignmentsBefore = await prisma.activityAssignment.count({
      where: { childId: "child-1", specialistId: "spec-1" },
    });
    const note = await createNote({
      newActivities: [
        {
          title: `Inline created activity ${Date.now()}`,
          description: "Created during note creation.",
          category: "GENERAL",
          developmentalArea: "Language",
          durationMinutes: 8,
          specialistNotes: "Use during the next session.",
        },
      ],
    });

    assert.equal(note.activities.length, 1);
    const activity = await prisma.activity.findUnique({
      where: { id: note.activities[0].activityId },
    });
    assert.ok(activity);
    assert.equal(activity.createdBySpecialistId, "spec-1");
    assert.equal(activity.isGlobal, false);

    const assignmentsAfter = await prisma.activityAssignment.count({
      where: { childId: "child-1", specialistId: "spec-1" },
    });
    assert.equal(assignmentsAfter, assignmentsBefore);
  });

  test("21. Revoked consent blocks note detail, update and delete", async () => {
    const note = await createNote();
    consentBefore = await prisma.consent.findUnique({
      where: { id: "consent-1" },
    });
    await prisma.consent.update({
      where: { id: "consent-1" },
      data: { isActive: false, revokedAt: new Date() },
    });

    try {
      for (const [method, body] of [
        ["GET", undefined],
        ["PUT", JSON.stringify({ content: "Blocked" })],
        ["DELETE", undefined],
      ]) {
        const res = await apiRequest(noteUrl(note.id), {
          method,
          headers: auth(specialistToken),
          ...(body ? { body } : {}),
        });
        assert.equal(res.status, 403, `${method} should be blocked`);
        assert.equal(res.body.error.code, "CONSENT_REQUIRED");
      }
    } finally {
      await prisma.consent.update({
        where: { id: "consent-1" },
        data: {
          isActive: consentBefore.isActive,
          revokedAt: consentBefore.revokedAt,
        },
      });
      consentBefore = null;
    }
  });

  test("22. Legacy assignment endpoints cannot mutate global catalog activities", async () => {
    const assignment = await apiRequest(
      "/api/v1/specialist/patients/child-1/activities",
      {
        method: "POST",
        headers: auth(specialistToken),
        body: JSON.stringify({
          activityId: "sys-picture-naming",
          title: "Legacy assignment snapshot",
          instructions: "Name the pictures together.",
          durationMinutes: 10,
          frequency: "DAILY",
        }),
      },
    );
    assert.equal(assignment.status, 201, JSON.stringify(assignment.body));
    createdAssignmentIds.push(assignment.body.data.id);

    const tamper = await apiRequest(
      `/api/v1/specialist/activities/${assignment.body.data.id}`,
      {
        method: "PATCH",
        headers: auth(specialistToken),
        body: JSON.stringify({ title: "Tampered global activity" }),
      },
    );
    assert.equal(tamper.status, 403);
    assert.equal(tamper.body.error.code, "ACTIVITY_NOT_OWNED");

    const globalActivity = await prisma.activity.findUnique({
      where: { id: "sys-picture-naming" },
    });
    assert.equal(globalActivity.title, "Picture Naming");
  });
});
