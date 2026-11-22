import test, { after, before, describe } from "node:test";
import assert from "node:assert/strict";
import prisma from "../src/config/database.js";
import { apiRequest, closeTestServer, setupTestServer } from "./helpers.js";

describe("Specialist session scheduling conflicts", () => {
  let specialistToken;
  let blockingBookingId;
  const createdPlanIds = [];

  const auth = (token) => ({ Authorization: `Bearer ${token}` });

  // A far-future Monday at 23:00 is deliberately outside the 09:00-17:00 window.
  const conflictAt = (() => {
    const d = new Date();
    d.setDate(d.getDate() + ((1 + 7 - d.getDay()) % 7 || 7) + 19 * 7);
    d.setHours(23, 0, 0, 0);
    return d.toISOString();
  })();

  before(async () => {
    const ctx = await setupTestServer();
    specialistToken = ctx.specialistToken;

    const booking = await prisma.booking.create({
      data: {
        specialistId: "spec-1",
        childId: "child-2",
        parentId: "parent-2",
        status: "CONFIRMED",
        requestedAt: new Date(),
        scheduledAt: new Date(conflictAt),
        durationMinutes: 30,
        reason: "Blocking booking for conflict test",
      },
    });
    blockingBookingId = booking.id;
  });

  after(async () => {
    if (createdPlanIds.length > 0) {
      await prisma.treatmentPlan.deleteMany({
        where: { id: { in: createdPlanIds } },
      });
    }
    if (blockingBookingId) {
      await prisma.booking.delete({ where: { id: blockingBookingId } });
    }
    await closeTestServer();
  });

  test("Out-of-range slot is accepted when there is no booking conflict", async () => {
    const freeAt = new Date(conflictAt);
    freeAt.setHours(22, 0, 0, 0);

    const res = await apiRequest("/api/v1/specialist/treatment-plans", {
      method: "POST",
      headers: auth(specialistToken),
      body: JSON.stringify({
        childId: "child-1",
        title: "Out of range but free",
        totalSessions: 1,
        sessions: [
          { sessionNumber: 1, scheduledAt: freeAt.toISOString(), durationMinutes: 30 },
        ],
      }),
    });

    assert.equal(res.status, 201, JSON.stringify(res.body));
    createdPlanIds.push(res.body.data.id);
    assert.equal(res.body.data.sessions[0].scheduledAt, freeAt.toISOString());
  });

  test("Out-of-range slot with an existing booking is still rejected as a conflict", async () => {
    const res = await apiRequest("/api/v1/specialist/treatment-plans", {
      method: "POST",
      headers: auth(specialistToken),
      body: JSON.stringify({
        childId: "child-1",
        title: "Conflicting out of range",
        totalSessions: 1,
        sessions: [
          { sessionNumber: 1, scheduledAt: conflictAt, durationMinutes: 30 },
        ],
      }),
    });

    assert.equal(res.status, 409, JSON.stringify(res.body));
    assert.equal(res.body.error.code, "BOOKING_CONFLICT");
  });
});
