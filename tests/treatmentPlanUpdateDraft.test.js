import test, { after, before, describe } from "node:test";
import assert from "node:assert/strict";
import prisma from "../src/config/database.js";
import { apiRequest, closeTestServer, setupTestServer } from "./helpers.js";

describe("Draft treatment plan update body", () => {
  let specialistToken;
  const createdPlanIds = [];

  const auth = (token) => ({ Authorization: `Bearer ${token}` });

  const createDraft = async () => {
    const res = await apiRequest("/api/v1/specialist/treatment-plans", {
      method: "POST",
      headers: auth(specialistToken),
      body: JSON.stringify({
        childId: "child-1",
        title: `Draft update test ${Date.now()}-${Math.random()}`,
        totalSessions: 1,
        sessionFee: 100,
      }),
    });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    createdPlanIds.push(res.body.data.id);
    return res.body.data.id;
  };

  before(async () => {
    const ctx = await setupTestServer();
    specialistToken = ctx.specialistToken;
  });

  after(async () => {
    if (createdPlanIds.length > 0) {
      await prisma.treatmentPlan.deleteMany({
        where: { id: { in: createdPlanIds } },
      });
    }
    await closeTestServer();
  });

  test("PATCH persists description, treatmentGoals and status with a status enum", async () => {
    const planId = await createDraft();
    const res = await apiRequest(`/api/v1/specialist/treatment-plans/${planId}`, {
      method: "PATCH",
      headers: auth(specialistToken),
      body: JSON.stringify({
        description: "Revised multi-week intervention description.",
        treatmentGoals: "Child will produce 4-word sentences independently.",
        status: "MODIFICATION_REQUESTED",
      }),
    });

    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.data.description, "Revised multi-week intervention description.");
    assert.equal(
      res.body.data.treatmentGoals,
      "Child will produce 4-word sentences independently.",
    );
    assert.equal(res.body.data.status, "MODIFICATION_REQUESTED");
    assert.ok(res.body.data.statusEnum.includes("MODIFICATION_REQUESTED"));
    assert.ok(res.body.data.statusEnum.includes("DECLINED"));
  });

  test("PATCH accepts the goals alias and any status from the enum", async () => {
    const planId = await createDraft();
    const res = await apiRequest(`/api/v1/specialist/treatment-plans/${planId}`, {
      method: "PATCH",
      headers: auth(specialistToken),
      body: JSON.stringify({
        goals: "Alias goal text.",
        status: "ACTIVE",
      }),
    });

    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.data.treatmentGoals, "Alias goal text.");
    assert.equal(res.body.data.status, "ACTIVE");
  });

  test("PATCH rejects a status outside the enum", async () => {
    const planId = await createDraft();
    const res = await apiRequest(`/api/v1/specialist/treatment-plans/${planId}`, {
      method: "PATCH",
      headers: auth(specialistToken),
      body: JSON.stringify({ status: "NOT_A_REAL_STATUS" }),
    });

    assert.equal(res.status, 400, JSON.stringify(res.body));
    assert.equal(res.body.error.code, "VALIDATION_ERROR");
  });
});
