import test, { after, before, describe } from "node:test";
import assert from "node:assert/strict";
import prisma from "../src/config/database.js";
import { apiRequest, closeTestServer, setupTestServer } from "./helpers.js";

describe("Specialist Pricing Settings", () => {
  let specialistToken;
  let motherToken;

  before(async () => {
    const ctx = await setupTestServer();
    specialistToken = ctx.specialistToken;
    motherToken = ctx.motherToken;
  });

  after(async () => {
    await closeTestServer();
  });

  test("Specialist can retrieve their current pricing", async () => {
    const res = await apiRequest("/api/v1/specialist/pricing", {
      headers: { Authorization: `Bearer ${specialistToken}` },
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(typeof res.body.data.consultationFee, "number");
    assert.equal(typeof res.body.data.sessionFee, "number");
    assert.equal(typeof res.body.data.currency, "string");
  });

  test("Specialist can update their pricing", async () => {
    const res = await apiRequest("/api/v1/specialist/pricing", {
      method: "PATCH",
      headers: { Authorization: `Bearer ${specialistToken}` },
      body: JSON.stringify({
        consultationFee: 320,
        sessionFee: 260,
        currency: "EGP",
      }),
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.consultationFee, 320);
    assert.equal(res.body.data.sessionFee, 260);
    assert.equal(res.body.data.currency, "EGP");

    // Verify GET /pricing reflects the update
    const getRes = await apiRequest("/api/v1/specialist/pricing", {
      headers: { Authorization: `Bearer ${specialistToken}` },
    });
    assert.equal(getRes.body.data.consultationFee, 320);
    assert.equal(getRes.body.data.sessionFee, 260);
  });

  test("Negative pricing is rejected with 400 VALIDATION_ERROR", async () => {
    const res = await apiRequest("/api/v1/specialist/pricing", {
      method: "PATCH",
      headers: { Authorization: `Bearer ${specialistToken}` },
      body: JSON.stringify({
        consultationFee: -50,
      }),
    });

    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
    assert.equal(res.body.error.code, "VALIDATION_ERROR");
  });

  test("Mother cannot access or modify specialist pricing endpoint", async () => {
    const res = await apiRequest("/api/v1/specialist/pricing", {
      method: "PATCH",
      headers: { Authorization: `Bearer ${motherToken}` },
      body: JSON.stringify({
        consultationFee: 50,
      }),
    });

    assert.equal(res.status, 403);
    assert.equal(res.body.success, false);
    assert.equal(res.body.error.code, "FORBIDDEN");
  });

  test("Unauthenticated request cannot access pricing", async () => {
    const res = await apiRequest("/api/v1/specialist/pricing", {
      method: "GET",
    });

    assert.equal(res.status, 401);
    assert.equal(res.body.success, false);
  });

  test("Mother can see specialist consultation and session fees in directory", async () => {
    const res = await apiRequest("/api/v1/mother/specialists/spec-1", {
      headers: { Authorization: `Bearer ${motherToken}` },
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok("consultationFee" in res.body.data);
    assert.ok("sessionFee" in res.body.data);
    assert.ok("currency" in res.body.data);
  });

  test("Specialist can update availability slot with startTime, endTime, and status", async () => {
    // Get existing availability
    const availRes = await apiRequest("/api/v1/specialist/availability", {
      headers: { Authorization: `Bearer ${specialistToken}` },
    });
    assert.equal(availRes.status, 200);
    assert.ok(Array.isArray(availRes.body.data));
    assert.ok(availRes.body.data.length > 0);

    const slotId = availRes.body.data[0].id;

    // Update with startTime, endTime, status
    const updateRes = await apiRequest(`/api/v1/specialist/availability/${slotId}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${specialistToken}` },
      body: JSON.stringify({
        startTime: "09:00",
        endTime: "16:00",
        status: "ACTIVE",
      }),
    });

    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.body.success, true);
    assert.equal(updateRes.body.data.startTime, "09:00");
    assert.equal(updateRes.body.data.endTime, "16:00");
    assert.equal(updateRes.body.data.status, "ACTIVE");
  });

  test("Specialist can update availability slot using start and end aliases", async () => {
    const availRes = await apiRequest("/api/v1/specialist/availability", {
      headers: { Authorization: `Bearer ${specialistToken}` },
    });
    const slotId = availRes.body.data[0].id;

    const updateRes = await apiRequest(`/api/v1/specialist/availability/${slotId}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${specialistToken}` },
      body: JSON.stringify({
        start: "10:00",
        end: "15:00",
        status: "ACTIVE",
      }),
    });

    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.body.success, true);
    assert.equal(updateRes.body.data.startTime, "10:00");
    assert.equal(updateRes.body.data.endTime, "15:00");
  });

  test("Specialist can mark a confirmed booking as NO_SHOW", async () => {
    // Use booking-1 which is CONFIRMED in seed
    const res = await apiRequest("/api/v1/specialist/bookings/booking-1/no-show", {
      method: "POST",
      headers: { Authorization: `Bearer ${specialistToken}` },
      body: JSON.stringify({
        note: "Patient failed to attend scheduled session.",
      }),
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.status, "NO_SHOW");
    assert.equal(res.body.data.completionNote, "Patient failed to attend scheduled session.");

    // Restore seed state so later suites still have an eligible child-1 appointment.
    await prisma.booking.update({
      where: { id: "booking-1" },
      data: { status: "CONFIRMED", completionNote: null, completedAt: null },
    });
  });
});
