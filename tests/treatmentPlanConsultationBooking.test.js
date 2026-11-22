import test, { after, before, describe } from "node:test";
import assert from "node:assert/strict";
import prisma from "../src/config/database.js";
import { apiRequest, closeTestServer, setupTestServer } from "./helpers.js";

describe("Treatment Plan consultation booking linking", () => {
  let specialistToken;
  let firstCompletedId;
  let secondCompletedId;
  const createdBookingIds = [];
  const createdPlanIds = [];

  const auth = (token) => ({ Authorization: `Bearer ${token}` });

  const createPlan = async (overrides = {}) => {
    const res = await apiRequest("/api/v1/specialist/treatment-plans", {
      method: "POST",
      headers: auth(specialistToken),
      body: JSON.stringify({
        childId: "child-1",
        title: `Booking link plan ${Date.now()}-${Math.random()}`,
        totalSessions: 1,
        sessionFee: 100,
        ...overrides,
      }),
    });
    if (res.body?.data?.id) createdPlanIds.push(res.body.data.id);
    return res;
  };

  before(async () => {
    const ctx = await setupTestServer();
    specialistToken = ctx.specialistToken;

    const first = await prisma.booking.create({
      data: {
        specialistId: "spec-1",
        childId: "child-1",
        parentId: "parent-1",
        status: "COMPLETED",
        requestedAt: new Date("2001-01-01T09:00:00.000Z"),
        scheduledAt: new Date("2001-01-05T09:00:00.000Z"),
        completedAt: new Date("2001-01-05T09:30:00.000Z"),
        reason: "First completed consultation (link test)",
      },
    });
    const second = await prisma.booking.create({
      data: {
        specialistId: "spec-1",
        childId: "child-1",
        parentId: "parent-1",
        status: "COMPLETED",
        requestedAt: new Date("2002-01-01T09:00:00.000Z"),
        scheduledAt: new Date("2002-01-05T09:00:00.000Z"),
        completedAt: new Date("2002-01-05T09:30:00.000Z"),
        reason: "Second completed consultation (link test)",
      },
    });
    // A generated plan-session booking is even older but must be ignored.
    const sessionBooking = await prisma.booking.create({
      data: {
        specialistId: "spec-1",
        childId: "child-1",
        parentId: "parent-1",
        status: "COMPLETED",
        treatmentPlanId: "plan-3",
        requestedAt: new Date("1999-01-01T09:00:00.000Z"),
        scheduledAt: new Date("1999-01-05T09:00:00.000Z"),
        completedAt: new Date("1999-01-05T09:30:00.000Z"),
        reason: "Generated session booking (link test)",
      },
    });

    firstCompletedId = first.id;
    secondCompletedId = second.id;
    createdBookingIds.push(first.id, second.id, sessionBooking.id);
  });

  after(async () => {
    if (createdPlanIds.length > 0) {
      await prisma.treatmentPlan.deleteMany({
        where: { id: { in: createdPlanIds } },
      });
    }
    if (createdBookingIds.length > 0) {
      await prisma.booking.deleteMany({
        where: { id: { in: createdBookingIds } },
      });
    }
    await closeTestServer();
  });

  test("Links a new plan to the first COMPLETED consultation booking automatically", async () => {
    const res = await createPlan();

    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.equal(res.body.data.consultationBookingId, firstCompletedId);
    assert.equal(res.body.data.consultationBooking.id, firstCompletedId);
    assert.equal(res.body.data.consultationBooking.status, "COMPLETED");
  });

  test("Honours an explicit valid consultationBookingId", async () => {
    const res = await createPlan({ consultationBookingId: secondCompletedId });

    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.equal(res.body.data.consultationBookingId, secondCompletedId);
  });

  test("Rejects an explicit consultationBookingId from another child", async () => {
    // booking-2 belongs to child-2 (COMPLETED, spec-1).
    const res = await createPlan({ consultationBookingId: "booking-2" });

    assert.equal(res.status, 403, JSON.stringify(res.body));
    assert.equal(res.body.error.code, "NO_ELIGIBLE_CONSULTATION");
  });

  test("Rejects an explicit consultationBookingId that is a generated session booking", async () => {
    const sessionBooking = await prisma.booking.findUnique({
      where: { id: createdBookingIds[2] },
      select: { id: true },
    });

    const res = await createPlan({ consultationBookingId: sessionBooking.id });

    assert.equal(res.status, 403, JSON.stringify(res.body));
    assert.equal(res.body.error.code, "NO_ELIGIBLE_CONSULTATION");
  });
});
