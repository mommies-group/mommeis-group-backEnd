import test, { after, before, describe } from "node:test";
import assert from "node:assert/strict";
import prisma from "../src/config/database.js";
import { seedSystemActivities } from "../prisma/systemActivities.js";
import { apiRequest, closeTestServer, setupTestServer } from "./helpers.js";

describe("Specialist Activity Management System", () => {
  let specialistToken;
  let secondSpecialistToken;
  let motherToken;
  let customActivityId;
  let snapshotTitle;

  const auth = (token) => ({ Authorization: `Bearer ${token}` });

  before(async () => {
    const ctx = await setupTestServer();
    specialistToken = ctx.specialistToken;
    secondSpecialistToken = ctx.secondSpecialistToken;
    motherToken = ctx.motherToken;

    // Keep this test file repeatable without relying on a fresh seed.
    await prisma.clinicalNoteActivity.deleteMany({
      where: { clinicalNoteId: "note-2" },
    });

    const created = await apiRequest("/api/v1/activities", {
      method: "POST",
      headers: auth(specialistToken),
      body: JSON.stringify({
        title: `Custom Activity ${Date.now()}`,
        description: "Custom fine motor warm-up created by the specialist.",
        category: "FINE_MOTOR",
        developmentalArea: "Hand Strength & Finger Control",
        minAge: 36,
        maxAge: 84,
        durationMinutes: 12,
        difficultyLevel: "MEDIUM",
        materials: "Large beads",
      }),
    });

    assert.equal(created.status, 201, JSON.stringify(created.body));
    customActivityId = created.body.data.id;
    snapshotTitle = created.body.data.title;
  });

  after(async () => {
    await closeTestServer();
  });

  test("Specialist A can view all global system activities", async () => {
    const res = await apiRequest("/api/v1/activities?source=global", {
      headers: auth(specialistToken),
    });

    assert.equal(res.status, 200);
    assert.ok(Array.isArray(res.body.data));
    assert.ok(res.body.data.length >= 21);
    assert.ok(res.body.data.some((item) => item.id === "sys-picture-naming"));
    assert.ok(res.body.data.every((item) => item.isGlobal === true));
  });

  test("Specialist A can view their own custom activities", async () => {
    const res = await apiRequest("/api/v1/activities?source=custom", {
      headers: auth(specialistToken),
    });

    assert.equal(res.status, 200);
    assert.ok(res.body.data.some((item) => item.id === customActivityId));
  });

  test("Activity library supports category, developmental area, age and title filters", async () => {
    const res = await apiRequest(
      "/api/v1/activities?category=FINE_MOTOR&developmentalArea=Fine%20Motor%20Coordination&ageMonths=48&search=bead",
      { headers: auth(specialistToken) },
    );

    assert.equal(res.status, 200);
    assert.ok(res.body.data.some((item) => item.id === "sys-bead-threading"));
    assert.ok(
      res.body.data.every((item) =>
        item.title.toLowerCase().includes("bead"),
      ),
    );
  });

  test("Specialist A cannot view Specialist B's private activity", async () => {
    const res = await apiRequest(`/api/v1/activities/${customActivityId}`, {
      headers: auth(secondSpecialistToken),
    });

    assert.equal(res.status, 404);
    assert.equal(res.body.error.code, "NOT_FOUND");
  });

  test("Specialist A can create a custom activity with server-assigned ownership", async () => {
    const activity = await prisma.activity.findUnique({
      where: { id: customActivityId },
    });

    assert.equal(activity.createdBySpecialistId, "spec-1");
    assert.equal(activity.isGlobal, false);
    assert.equal(activity.isActive, true);
  });

  test("Specialist A can edit their own activity", async () => {
    const res = await apiRequest(`/api/v1/activities/${customActivityId}`, {
      method: "PUT",
      headers: auth(specialistToken),
      body: JSON.stringify({
        title: "Edited Custom Activity",
        description: "Updated specialist activity instructions.",
        durationMinutes: 15,
      }),
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.title, "Edited Custom Activity");
    assert.equal(res.body.data.durationMinutes, 15);
    snapshotTitle = res.body.data.title;
  });

  test("Specialist A cannot edit a global system activity", async () => {
    const res = await apiRequest("/api/v1/activities/sys-picture-naming", {
      method: "PUT",
      headers: auth(specialistToken),
      body: JSON.stringify({ title: "Tampered global activity" }),
    });

    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, "ACTIVITY_NOT_OWNED");
  });

  test("Specialist A cannot deactivate a global system activity", async () => {
    const res = await apiRequest("/api/v1/activities/sys-picture-naming", {
      method: "DELETE",
      headers: auth(specialistToken),
    });

    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, "ACTIVITY_NOT_OWNED");
  });

  test("Specialist A cannot edit Specialist B's activity", async () => {
    const res = await apiRequest(`/api/v1/activities/${customActivityId}`, {
      method: "PUT",
      headers: auth(secondSpecialistToken),
      body: JSON.stringify({ title: "Stolen activity" }),
    });

    assert.equal(res.status, 404);
  });

  test("Mother cannot access the specialist activity catalog", async () => {
    const res = await apiRequest("/api/v1/activities", {
      headers: auth(motherToken),
    });

    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, "FORBIDDEN");
  });

  test("Invalid custom activity data is rejected", async () => {
    const res = await apiRequest("/api/v1/activities", {
      method: "POST",
      headers: auth(specialistToken),
      body: JSON.stringify({
        title: "Invalid activity",
        description: "Bad duration",
        durationMinutes: 0,
      }),
    });

    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, "VALIDATION_ERROR");
  });

  test("A clinical note can contain multiple activities", async () => {
    const res = await apiRequest("/api/v1/clinical-notes/note-2/activities", {
      method: "POST",
      headers: auth(specialistToken),
      body: JSON.stringify({
        activityIds: ["sys-picture-naming", customActivityId],
        specialistNotes: {
          [customActivityId]: "Use during the next follow-up session.",
        },
      }),
    });

    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.equal(res.body.data.length, 2);

    const list = await apiRequest("/api/v1/clinical-notes/note-2/activities", {
      headers: auth(specialistToken),
    });
    assert.equal(list.status, 200);
    assert.equal(list.body.data.length, 2);
  });

  test("Duplicate activity associations on the same note are rejected", async () => {
    const res = await apiRequest("/api/v1/clinical-notes/note-2/activities", {
      method: "POST",
      headers: auth(specialistToken),
      body: JSON.stringify({ activityIds: ["sys-picture-naming"] }),
    });

    assert.equal(res.status, 409);
    assert.equal(res.body.error.code, "ACTIVITY_ALREADY_ATTACHED");
  });

  test("Creating a note with activities does not auto-create assignments", async () => {
    const where = { childId: "child-1", specialistId: "spec-1" };
    const assignmentsBefore = await prisma.activityAssignment.count({ where });

    const res = await apiRequest(
      "/api/v1/specialist/patients/child-1/notes",
      {
        method: "POST",
        headers: auth(specialistToken),
        body: JSON.stringify({
          content: "Session included the selected picture naming activity.",
          activityIds: ["sys-picture-naming"],
          specialistNotes: {
            "sys-picture-naming": "Start with familiar picture cards.",
          },
        }),
      },
    );

    assert.equal(res.status, 201, JSON.stringify(res.body));
    const noteId = res.body.data.id;
    const links = await prisma.clinicalNoteActivity.findMany({
      where: { clinicalNoteId: noteId },
    });
    assert.equal(links.length, 1);
    assert.equal(links[0].activityId, "sys-picture-naming");

    const assignmentsAfter = await prisma.activityAssignment.count({ where });
    assert.equal(assignmentsAfter, assignmentsBefore);

    await prisma.clinicalNote.delete({ where: { id: noteId } });
  });

  test("Clinical note activity snapshots remain unchanged after activity updates", async () => {
    const update = await apiRequest(`/api/v1/activities/${customActivityId}`, {
      method: "PUT",
      headers: auth(specialistToken),
      body: JSON.stringify({ title: "Later Custom Activity Title" }),
    });
    assert.equal(update.status, 200);

    const list = await apiRequest("/api/v1/clinical-notes/note-2/activities", {
      headers: auth(specialistToken),
    });
    const link = list.body.data.find((item) => item.activityId === customActivityId);

    assert.ok(link);
    assert.equal(link.title, snapshotTitle);
    assert.equal(link.specialistNotes, "Use during the next follow-up session.");
  });

  test("Specialist A can deactivate their own activity", async () => {
    const res = await apiRequest(`/api/v1/activities/${customActivityId}`, {
      method: "DELETE",
      headers: auth(specialistToken),
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.isActive, false);
  });

  test("Inactive activities cannot be newly attached to clinical notes", async () => {
    const res = await apiRequest("/api/v1/clinical-notes/note-2/activities", {
      method: "POST",
      headers: auth(specialistToken),
      body: JSON.stringify({ activityIds: [customActivityId] }),
    });

    assert.equal(res.status, 409);
    assert.equal(res.body.error.code, "INACTIVE_ACTIVITY");
  });

  test("Existing activity assignments remain visible and can be completed", async () => {
    const list = await apiRequest("/api/v1/activities/assigned", {
      headers: auth(specialistToken),
    });
    assert.equal(list.status, 200);
    assert.ok(Array.isArray(list.body.data));
    assert.ok(list.body.data.some((item) => item.id === "assignment-3"));

    const complete = await apiRequest(
      "/api/v1/activities/assignments/assignment-3/complete",
      {
        method: "PATCH",
        headers: auth(specialistToken),
      },
    );

    assert.equal(complete.status, 200);
    assert.equal(complete.body.data.status, "COMPLETED");
    assert.equal(complete.body.data.completed, true);
  });

  test("Running the system activity seed repeatedly does not create duplicates", async () => {
    await prisma.$transaction(async (tx) => {
      await seedSystemActivities(tx);
      await seedSystemActivities(tx);
    });

    const count = await prisma.activity.count({
      where: {
        id: { startsWith: "sys-" },
        isGlobal: true,
        createdBySpecialistId: null,
      },
    });

    assert.equal(count, 21);
  });
});
