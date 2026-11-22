import test, { after, before, describe } from "node:test";
import assert from "node:assert/strict";
import prisma from "../src/config/database.js";
import { apiRequest, closeTestServer, setupTestServer } from "./helpers.js";

describe("Treatment Plan Lifecycle & Financial System", () => {
  let specialistToken;
  let motherToken;
  let secondMotherToken;

  // Helper to generate a future date on a Monday at 10:00 (within spec-1 availability)
  const getFutureMonday = (weeksAhead = 1, hour = 10) => {
    const d = new Date();
    d.setDate(d.getDate() + ((1 + 7 - d.getDay()) % 7 || 7) + (weeksAhead - 1) * 7);
    d.setHours(hour, 0, 0, 0);
    return d.toISOString();
  };

  const getFutureTuesday = (weeksAhead = 1, hour = 10) => {
    const d = new Date();
    d.setDate(d.getDate() + ((2 + 7 - d.getDay()) % 7 || 7) + (weeksAhead - 1) * 7);
    d.setHours(hour, 0, 0, 0);
    return d.toISOString();
  };

  before(async () => {
    const ctx = await setupTestServer();
    specialistToken = ctx.specialistToken;
    motherToken = ctx.motherToken;
    secondMotherToken = ctx.secondMotherToken;
  });

  after(async () => {
    await closeTestServer();
  });

  test("Specialist cannot create plan for child without active consent (403)", async () => {
    // child-3 has revoked consent for spec-1
    const res = await apiRequest("/api/v1/specialist/treatment-plans", {
      method: "POST",
      headers: { Authorization: `Bearer ${specialistToken}` },
      body: JSON.stringify({
        childId: "child-3",
        title: "Unauthorized Plan",
        totalSessions: 3,
      }),
    });

    assert.equal(res.status, 403);
    assert.equal(res.body.success, false);
    assert.equal(res.body.error.code, "CONSENT_REQUIRED");
  });

  test("Specialist can create a draft treatment plan for an eligible child", async () => {
    const session1 = getFutureMonday(2, 10);
    const session2 = getFutureMonday(3, 10);

    const res = await apiRequest("/api/v1/specialist/treatment-plans", {
      method: "POST",
      headers: { Authorization: `Bearer ${specialistToken}` },
      body: JSON.stringify({
        childId: "child-1",
        title: "Speech Articulation Mastery",
        description: "Focus on phoneme clarity and sentence formation",
        treatmentGoals: "Child will pronounce targeted sounds with 80% accuracy",
        totalSessions: 2,
        sessionFee: 250,
        discount: 50,
        sessions: [
          { sessionNumber: 1, scheduledAt: session1, durationMinutes: 30 },
          { sessionNumber: 2, scheduledAt: session2, durationMinutes: 30 },
        ],
      }),
    });

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.status, "DRAFT");
    assert.equal(res.body.data.totalSessions, 2);
    assert.equal(res.body.data.subtotal, 500);
    assert.equal(res.body.data.discount, 50);
    assert.equal(res.body.data.totalAmount, 450);
    assert.equal(res.body.data.sessions.length, 2);
    assert.ok(Array.isArray(res.body.data.statusEnum));
  });

  test("Specialist may schedule a session outside their availability window", async () => {
    // 04:00 AM is outside 09:00 - 17:00 availability but must still be accepted.
    const sessionOutsideWindow = getFutureMonday(4, 4);

    const res = await apiRequest("/api/v1/specialist/treatment-plans", {
      method: "POST",
      headers: { Authorization: `Bearer ${specialistToken}` },
      body: JSON.stringify({
        childId: "child-1",
        title: "Outside Availability Plan",
        totalSessions: 1,
        sessions: [
          { sessionNumber: 1, scheduledAt: sessionOutsideWindow, durationMinutes: 30 },
        ],
      }),
    });

    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.equal(res.body.data.status, "DRAFT");
    assert.equal(res.body.data.sessions[0].scheduledAt, sessionOutsideWindow);

    // Clean up the plan so it cannot affect later tests.
    await prisma.treatmentPlan.delete({ where: { id: res.body.data.id } });
  });

  test("Overlapping sessions within the proposed plan are rejected (409 INTERNAL_SCHEDULE_CONFLICT)", async () => {
    const sessionTime = getFutureMonday(5, 11);

    const res = await apiRequest("/api/v1/specialist/treatment-plans", {
      method: "POST",
      headers: { Authorization: `Bearer ${specialistToken}` },
      body: JSON.stringify({
        childId: "child-1",
        title: "Conflict Plan",
        totalSessions: 2,
        sessions: [
          { sessionNumber: 1, scheduledAt: sessionTime, durationMinutes: 30 },
          { sessionNumber: 2, scheduledAt: sessionTime, durationMinutes: 30 },
        ],
      }),
    });

    assert.equal(res.status, 409);
    assert.equal(res.body.success, false);
    assert.equal(res.body.error.code, "INTERNAL_SCHEDULE_CONFLICT");
  });

  test("Doctor can update draft plan and revise sessions", async () => {
    // Use seeded draft plan plan-3
    const session1 = getFutureMonday(6, 10);
    const session2 = getFutureMonday(7, 10);

    const res = await apiRequest("/api/v1/specialist/treatment-plans/plan-3", {
      method: "PATCH",
      headers: { Authorization: `Bearer ${specialistToken}` },
      body: JSON.stringify({
        title: "Social Communication - Revised",
        totalSessions: 2,
        sessionFee: 300,
        discount: 0,
        sessions: [
          { sessionNumber: 1, scheduledAt: session1, durationMinutes: 30, notes: "Intro session" },
          { sessionNumber: 2, scheduledAt: session2, durationMinutes: 30, notes: "Follow up" },
        ],
      }),
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.title, "Social Communication - Revised");
    assert.equal(res.body.data.totalSessions, 2);
    assert.equal(res.body.data.subtotal, 600);
    assert.equal(res.body.data.totalAmount, 600);
    assert.equal(res.body.data.sessions.length, 2);
  });

  test("Plan cannot be submitted to mother until all planned sessions are scheduled", async () => {
    // Create draft plan with totalSessions: 3 but only 1 session provided
    const session1 = getFutureMonday(8, 10);
    const createRes = await apiRequest("/api/v1/specialist/treatment-plans", {
      method: "POST",
      headers: { Authorization: `Bearer ${specialistToken}` },
      body: JSON.stringify({
        childId: "child-1",
        title: "Incomplete Schedule Plan",
        totalSessions: 3,
        sessionFee: 200,
        sessions: [{ sessionNumber: 1, scheduledAt: session1, durationMinutes: 30 }],
      }),
    });

    const planId = createRes.body.data.id;

    // Attempt to submit
    const submitRes = await apiRequest(`/api/v1/specialist/treatment-plans/${planId}/submit`, {
      method: "POST",
      headers: { Authorization: `Bearer ${specialistToken}` },
    });

    assert.equal(submitRes.status, 400);
    assert.equal(submitRes.body.error.code, "ALL_SESSIONS_REQUIRED");
  });

  test("Complete Mother Approval & Modification Workflow", async () => {
    // Step 1: Doctor creates 2-session plan
    const s1 = getFutureTuesday(2, 11);
    const s2 = getFutureTuesday(3, 11);

    const createRes = await apiRequest("/api/v1/specialist/treatment-plans", {
      method: "POST",
      headers: { Authorization: `Bearer ${specialistToken}` },
      body: JSON.stringify({
        childId: "child-1",
        title: "Behavioral Transition Plan",
        totalSessions: 2,
        sessionFee: 250,
        sessions: [
          { sessionNumber: 1, scheduledAt: s1, durationMinutes: 30 },
          { sessionNumber: 2, scheduledAt: s2, durationMinutes: 30 },
        ],
      }),
    });
    const planId = createRes.body.data.id;

    // Step 2: Doctor submits to mother
    const submitRes = await apiRequest(`/api/v1/specialist/treatment-plans/${planId}/submit`, {
      method: "POST",
      headers: { Authorization: `Bearer ${specialistToken}` },
    });
    assert.equal(submitRes.status, 200);
    assert.equal(submitRes.body.data.status, "PENDING_MOTHER_APPROVAL");

    // Step 3: Unauthorized mother (parent-2) cannot view this plan (404)
    const unauthorizedView = await apiRequest(`/api/v1/mother/treatment-plans/${planId}`, {
      headers: { Authorization: `Bearer ${secondMotherToken}` },
    });
    assert.equal(unauthorizedView.status, 404);

    // Step 4: Authorized mother views plan
    const motherView = await apiRequest(`/api/v1/mother/treatment-plans/${planId}`, {
      headers: { Authorization: `Bearer ${motherToken}` },
    });
    assert.equal(motherView.status, 200);
    assert.equal(motherView.body.data.id, planId);

    // Step 5: Mother requests modification
    const modRes = await apiRequest(`/api/v1/mother/treatment-plans/${planId}/request-modification`, {
      method: "POST",
      headers: { Authorization: `Bearer ${motherToken}` },
      body: JSON.stringify({
        reason: "Can we shift session 2 to afternoon?",
      }),
    });
    assert.equal(modRes.status, 200);
    assert.equal(modRes.body.data.status, "MODIFICATION_REQUESTED");
    assert.ok(modRes.body.data.motherModificationRequest.includes("afternoon"));

    // Step 6: Doctor revises session 2 and resubmits
    const s2Revised = getFutureTuesday(3, 14); // 2:00 PM
    const reviseRes = await apiRequest(`/api/v1/specialist/treatment-plans/${planId}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${specialistToken}` },
      body: JSON.stringify({
        sessions: [
          { sessionNumber: 1, scheduledAt: s1, durationMinutes: 30 },
          { sessionNumber: 2, scheduledAt: s2Revised, durationMinutes: 30 },
        ],
      }),
    });
    assert.equal(reviseRes.status, 200);

    const resubmitRes = await apiRequest(`/api/v1/specialist/treatment-plans/${planId}/submit`, {
      method: "POST",
      headers: { Authorization: `Bearer ${specialistToken}` },
    });
    assert.equal(resubmitRes.status, 200);
    assert.equal(resubmitRes.body.data.status, "PENDING_MOTHER_APPROVAL");

    // Step 7: Mother approves plan
    const approveRes = await apiRequest(`/api/v1/mother/treatment-plans/${planId}/approve`, {
      method: "POST",
      headers: { Authorization: `Bearer ${motherToken}` },
    });
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.body.data.status, "PENDING_PAYMENT");

    // Verify invoice was created with correct totals and snapshots
    const invoiceRes = await apiRequest(`/api/v1/mother/treatment-plans/${planId}/invoice`, {
      headers: { Authorization: `Bearer ${motherToken}` },
    });
    assert.equal(invoiceRes.status, 200);
    assert.equal(invoiceRes.body.data.sessionCount, 2);
    assert.equal(invoiceRes.body.data.sessionFee, 250);
    assert.equal(invoiceRes.body.data.totalAmount, 500);
    assert.equal(invoiceRes.body.data.paymentStatus, "UNPAID");

    // Step 8: Specialist profile pricing change does NOT alter existing plan or invoice pricing
    await apiRequest("/api/v1/specialist/pricing", {
      method: "PATCH",
      headers: { Authorization: `Bearer ${specialistToken}` },
      body: JSON.stringify({ sessionFee: 999 }),
    });

    const planAfterPriceChange = await apiRequest(`/api/v1/mother/treatment-plans/${planId}`, {
      headers: { Authorization: `Bearer ${motherToken}` },
    });
    assert.equal(planAfterPriceChange.body.data.sessionFee, 250);
    assert.equal(planAfterPriceChange.body.data.totalAmount, 500);

    // Step 9: Payment confirmation activates the plan and creates calendar bookings
    const payRes = await apiRequest(`/api/v1/mother/treatment-plans/${planId}/pay`, {
      method: "POST",
      headers: { Authorization: `Bearer ${motherToken}` },
      body: JSON.stringify({
        paymentMethod: "MOCK_CARD",
        transactionReference: "TEST-TX-12345",
      }),
    });
    assert.equal(payRes.status, 200);
    assert.equal(payRes.body.data.plan.status, "ACTIVE");
    assert.equal(payRes.body.data.payment.status, "PAID");

    // Verify sessions now have confirmed bookings on the calendar
    const sessionsRes = await apiRequest(`/api/v1/specialist/treatment-plans/${planId}/sessions`, {
      headers: { Authorization: `Bearer ${specialistToken}` },
    });
    assert.equal(sessionsRes.status, 200);
    assert.equal(sessionsRes.body.data.length, 2);
    assert.ok(sessionsRes.body.data[0].booking);
    assert.equal(sessionsRes.body.data[0].booking.status, "CONFIRMED");

    // Step 10: Complete session 1
    const sessionId1 = sessionsRes.body.data[0].id;
    const comp1 = await apiRequest(`/api/v1/specialist/treatment-plans/${planId}/sessions/${sessionId1}/complete`, {
      method: "POST",
      headers: { Authorization: `Bearer ${specialistToken}` },
      body: JSON.stringify({ note: "Session 1 achieved target goals" }),
    });
    assert.equal(comp1.status, 200);
    assert.equal(comp1.body.data.session.status, "COMPLETED");
    assert.equal(comp1.body.data.plan.progress.completedSessions, 1);
    assert.equal(comp1.body.data.plan.progress.remainingSessions, 1);
    assert.equal(comp1.body.data.plan.status, "ACTIVE");

    // Step 11: Create a clinical note linked to session 1
    const noteRes = await apiRequest("/api/v1/specialist/patients/child-1/notes", {
      method: "POST",
      headers: { Authorization: `Bearer ${specialistToken}` },
      body: JSON.stringify({
        treatmentPlanSessionId: sessionId1,
        content: "Detailed progress note for treatment session 1",
        recommendation: "Continue daily cards practice",
      }),
    });
    assert.equal(noteRes.status, 201);
    assert.equal(noteRes.body.data.treatmentPlanSessionId, sessionId1);

    // Step 12: Complete session 2 -> Plan should become COMPLETED
    const sessionId2 = sessionsRes.body.data[1].id;
    const comp2 = await apiRequest(`/api/v1/specialist/treatment-plans/${planId}/sessions/${sessionId2}/complete`, {
      method: "POST",
      headers: { Authorization: `Bearer ${specialistToken}` },
      body: JSON.stringify({ note: "Final session completed" }),
    });
    assert.equal(comp2.status, 200);
    assert.equal(comp2.body.data.session.status, "COMPLETED");
    assert.equal(comp2.body.data.plan.progress.completedSessions, 2);
    assert.equal(comp2.body.data.plan.progress.remainingSessions, 0);
    assert.equal(comp2.body.data.plan.status, "COMPLETED");
  });

  test("Mother can decline a treatment plan", async () => {
    const s1 = getFutureMonday(9, 11);
    const createRes = await apiRequest("/api/v1/specialist/treatment-plans", {
      method: "POST",
      headers: { Authorization: `Bearer ${specialistToken}` },
      body: JSON.stringify({
        childId: "child-1",
        title: "Declined Test Plan",
        totalSessions: 1,
        sessions: [{ sessionNumber: 1, scheduledAt: s1, durationMinutes: 30 }],
      }),
    });
    const planId = createRes.body.data.id;

    await apiRequest(`/api/v1/specialist/treatment-plans/${planId}/submit`, {
      method: "POST",
      headers: { Authorization: `Bearer ${specialistToken}` },
    });

    const declineRes = await apiRequest(`/api/v1/mother/treatment-plans/${planId}/decline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${motherToken}` },
      body: JSON.stringify({ reason: "Family travelling abroad" }),
    });

    assert.equal(declineRes.status, 200);
    assert.equal(declineRes.body.data.status, "DECLINED");
  });
});
