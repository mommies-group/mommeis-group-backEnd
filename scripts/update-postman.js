import fs from "node:fs";
import path from "node:path";

const specialistPath = "postman/MindBloom-Specialist.postman_collection.json";
const motherPath = "postman/MindBloom-Mother.postman_collection.json";

// 1. Update Specialist Collection
const specCol = JSON.parse(fs.readFileSync(specialistPath, "utf8"));

// Find folder 7
const profileFolder = specCol.item.find((folder) => folder.name.includes("7. Profile"));
if (profileFolder && !profileFolder.item.some((r) => r.name === "Get pricing")) {
  profileFolder.item.push(
    {
      name: "Get pricing",
      request: {
        method: "GET",
        header: [],
        url: "{{baseUrl}}/api/v1/specialist/pricing",
        description: "GET /api/v1/specialist/pricing — retrieves specialist consultationFee, sessionFee, and currency.",
      },
      response: [],
      event: [
        {
          listen: "test",
          script: {
            type: "text/javascript",
            exec: [
              "pm.test('Pricing retrieved successfully', function () {",
              "  pm.response.to.have.status(200);",
              "  const data = pm.response.json().data;",
              "  pm.expect(data).to.have.property('consultationFee');",
              "  pm.expect(data).to.have.property('sessionFee');",
              "  pm.expect(data).to.have.property('currency');",
              "});",
            ],
          },
        },
      ],
    },
    {
      name: "Update pricing",
      request: {
        method: "PATCH",
        header: [{ key: "Content-Type", value: "application/json" }],
        url: "{{baseUrl}}/api/v1/specialist/pricing",
        description: "PATCH /api/v1/specialist/pricing — updates specialist consultation and therapy session fees.",
        body: {
          mode: "raw",
          raw: JSON.stringify(
            {
              consultationFee: 250,
              sessionFee: 200,
              currency: "EGP",
            },
            null,
            2,
          ),
          options: { raw: { language: "json" } },
        },
      },
      response: [],
      event: [
        {
          listen: "test",
          script: {
            type: "text/javascript",
            exec: [
              "pm.test('Pricing updated successfully', function () {",
              "  pm.response.to.have.status(200);",
              "  const data = pm.response.json().data;",
              "  pm.expect(data.sessionFee).to.eql(200);",
              "});",
            ],
          },
        },
      ],
    },
  );
}

// Add Folder 9: Treatment Plans & Doctor Sessions
if (!specCol.item.some((folder) => folder.name.includes("Treatment Plans"))) {
  specCol.item.push({
    name: "9. Treatment Plans & Doctor Sessions",
    item: [
      {
        name: "Create Treatment Plan with Doctor Sessions",
        request: {
          method: "POST",
          header: [{ key: "Content-Type", value: "application/json" }],
          url: "{{baseUrl}}/api/v1/specialist/treatment-plans",
          description: "POST /api/v1/specialist/treatment-plans — doctor defines every session date/time manually. Sets {{treatmentPlanId}} and {{treatmentSessionId}}.",
          body: {
            mode: "raw",
            raw: JSON.stringify(
              {
                childId: "{{childId}}",
                title: "Comprehensive Language & Expression Intervention",
                description: "Multi-week structured development plan targeting expressive sentence structures.",
                treatmentGoals: "Child will formulate 3-word sentences and respond to open questions.",
                totalSessions: 2,
                sessionDurationMinutes: 30,
                sessionFee: 250,
                currency: "EGP",
                discount: 0,
                sessions: [
                  {
                    sessionNumber: 1,
                    scheduledAt: "2026-12-07T10:00:00.000Z",
                    durationMinutes: 30,
                    notes: "Session 1 - Phonemic awareness",
                  },
                  {
                    sessionNumber: 2,
                    scheduledAt: "2026-12-14T10:00:00.000Z",
                    durationMinutes: 30,
                    notes: "Session 2 - Expressive vocabulary practice",
                  },
                ],
              },
              null,
              2,
            ),
            options: { raw: { language: "json" } },
          },
        },
        response: [],
        event: [
          {
            listen: "test",
            script: {
              type: "text/javascript",
              exec: [
                "pm.test('Treatment plan created in draft', function () {",
                "  pm.response.to.have.status(201);",
                "  const data = pm.response.json().data;",
                "  pm.expect(data.status).to.eql('DRAFT');",
                "  pm.expect(data.sessions.length).to.eql(2);",
                "  pm.environment.set('treatmentPlanId', data.id);",
                "  if (data.sessions && data.sessions[0]) {",
                "    pm.environment.set('treatmentSessionId', data.sessions[0].id);",
                "  }",
                "});",
              ],
            },
          },
        ],
      },
      {
        name: "List My Treatment Plans",
        request: {
          method: "GET",
          header: [],
          url: "{{baseUrl}}/api/v1/specialist/treatment-plans?page=1&limit=10",
          description: "GET /api/v1/specialist/treatment-plans — lists all treatment plans created by the specialist.",
        },
        response: [],
        event: [
          {
            listen: "test",
            script: {
              type: "text/javascript",
              exec: [
                "pm.test('List treatment plans', function () {",
                "  pm.response.to.have.status(200);",
                "  pm.expect(pm.response.json().data.items).to.be.an('array');",
                "});",
              ],
            },
          },
        ],
      },
      {
        name: "Get Treatment Plan Details",
        request: {
          method: "GET",
          header: [],
          url: "{{baseUrl}}/api/v1/specialist/treatment-plans/{{treatmentPlanId}}",
          description: "GET /api/v1/specialist/treatment-plans/:id — plan overview, sessions, progress, and history.",
        },
        response: [],
        event: [
          {
            listen: "test",
            script: {
              type: "text/javascript",
              exec: [
                "pm.test('Plan details retrieved', function () {",
                "  pm.response.to.have.status(200);",
                "  pm.expect(pm.response.json().data.id).to.eql(pm.environment.get('treatmentPlanId'));",
                "});",
              ],
            },
          },
        ],
      },
      {
        name: "Update Draft Treatment Plan Schedule",
        request: {
          method: "PATCH",
          header: [{ key: "Content-Type", value: "application/json" }],
          url: "{{baseUrl}}/api/v1/specialist/treatment-plans/{{treatmentPlanId}}",
          description: "PATCH /api/v1/specialist/treatment-plans/:id — doctor modifies dates, times, or details.",
          body: {
            mode: "raw",
            raw: JSON.stringify(
              {
                title: "Comprehensive Language & Expression Intervention - Revised",
                totalSessions: 2,
                sessionFee: 250,
                sessions: [
                  {
                    sessionNumber: 1,
                    scheduledAt: "2026-12-07T10:00:00.000Z",
                    durationMinutes: 30,
                    notes: "Revised Session 1 notes",
                  },
                  {
                    sessionNumber: 2,
                    scheduledAt: "2026-12-14T11:00:00.000Z",
                    durationMinutes: 30,
                    notes: "Revised Session 2 notes",
                  },
                ],
              },
              null,
              2,
            ),
            options: { raw: { language: "json" } },
          },
        },
        response: [],
        event: [
          {
            listen: "test",
            script: {
              type: "text/javascript",
              exec: [
                "pm.test('Draft plan updated', function () {",
                "  pm.response.to.have.status(200);",
                "});",
              ],
            },
          },
        ],
      },
      {
        name: "Submit Treatment Plan to Mother",
        request: {
          method: "POST",
          header: [],
          url: "{{baseUrl}}/api/v1/specialist/treatment-plans/{{treatmentPlanId}}/submit",
          description: "POST /api/v1/specialist/treatment-plans/:id/submit — changes status to PENDING_MOTHER_APPROVAL.",
        },
        response: [],
        event: [
          {
            listen: "test",
            script: {
              type: "text/javascript",
              exec: [
                "pm.test('Submitted for mother approval', function () {",
                "  pm.response.to.have.status(200);",
                "  pm.expect(pm.response.json().data.status).to.eql('PENDING_MOTHER_APPROVAL');",
                "});",
              ],
            },
          },
        ],
      },
      {
        name: "List Treatment Plan Sessions",
        request: {
          method: "GET",
          header: [],
          url: "{{baseUrl}}/api/v1/specialist/treatment-plans/{{treatmentPlanId}}/sessions",
          description: "GET /api/v1/specialist/treatment-plans/:id/sessions — view all planned sessions.",
        },
        response: [],
        event: [
          {
            listen: "test",
            script: {
              type: "text/javascript",
              exec: [
                "pm.test('Sessions listed', function () {",
                "  pm.response.to.have.status(200);",
                "  pm.expect(pm.response.json().data).to.be.an('array');",
                "});",
              ],
            },
          },
        ],
      },
      {
        name: "Get Treatment Plan Session Details",
        request: {
          method: "GET",
          header: [],
          url: "{{baseUrl}}/api/v1/specialist/treatment-plans/{{treatmentPlanId}}/sessions/{{treatmentSessionId}}",
          description: "GET /api/v1/specialist/treatment-plans/:id/sessions/:sessionId",
        },
        response: [],
        event: [
          {
            listen: "test",
            script: {
              type: "text/javascript",
              exec: [
                "pm.test('Session details retrieved', function () {",
                "  pm.response.to.have.status(200);",
                "});",
              ],
            },
          },
        ],
      },
      {
        name: "Complete Active Plan Session",
        request: {
          method: "POST",
          header: [{ key: "Content-Type", value: "application/json" }],
          url: "{{baseUrl}}/api/v1/specialist/treatment-plans/{{activeTreatmentPlanId}}/sessions/{{activeTreatmentSessionId}}/complete",
          description: "POST /api/v1/specialist/treatment-plans/:id/sessions/:sessionId/complete — marks session complete and updates progress.",
          body: {
            mode: "raw",
            raw: JSON.stringify(
              {
                note: "Patient engaged actively and met fine motor balance targets.",
              },
              null,
              2,
            ),
            options: { raw: { language: "json" } },
          },
        },
        response: [],
        event: [
          {
            listen: "test",
            script: {
              type: "text/javascript",
              exec: [
                "pm.test('Session completed and progress updated', function () {",
                "  pm.response.to.have.status(200);",
                "  const data = pm.response.json().data;",
                "  pm.expect(data.session.status).to.eql('COMPLETED');",
                "  pm.expect(data.plan.progress).to.exist;",
                "});",
              ],
            },
          },
        ],
      },
      {
        name: "Get Treatment Plan Invoice",
        request: {
          method: "GET",
          header: [],
          url: "{{baseUrl}}/api/v1/specialist/treatment-plans/{{activeTreatmentPlanId}}/invoice",
          description: "GET /api/v1/specialist/treatment-plans/:id/invoice — view invoice snapshot and payment status.",
        },
        response: [],
        event: [
          {
            listen: "test",
            script: {
              type: "text/javascript",
              exec: [
                "pm.test('Invoice details retrieved', function () {",
                "  pm.response.to.have.status(200);",
                "  const data = pm.response.json().data;",
                "  pm.expect(data).to.have.property('invoiceNumber');",
                "  pm.expect(data).to.have.property('totalAmount');",
                "});",
              ],
            },
          },
        ],
      },
      {
        name: "Cancel Treatment Plan",
        request: {
          method: "POST",
          header: [{ key: "Content-Type", value: "application/json" }],
          url: "{{baseUrl}}/api/v1/specialist/treatment-plans/{{draftTreatmentPlanId}}/cancel",
          description: "POST /api/v1/specialist/treatment-plans/:id/cancel — cancels a plan and any uncompleted sessions.",
          body: {
            mode: "raw",
            raw: JSON.stringify({ reason: "Treatment discontinued by care team" }, null, 2),
            options: { raw: { language: "json" } },
          },
        },
        response: [],
        event: [
          {
            listen: "test",
            script: {
              type: "text/javascript",
              exec: [
                "pm.test('Treatment plan cancelled', function () {",
                "  pm.response.to.have.status(200);",
                "  pm.expect(pm.response.json().data.status).to.eql('CANCELLED');",
                "});",
              ],
            },
          },
        ],
      },
    ],
  });
}

fs.writeFileSync(specialistPath, JSON.stringify(specCol, null, 2), "utf8");
console.log("Updated Specialist Postman Collection.");

// 2. Update Mother Collection
const motherCol = JSON.parse(fs.readFileSync(motherPath, "utf8"));

if (!motherCol.item.some((folder) => folder.name.includes("Treatment Plans"))) {
  motherCol.item.push({
    name: "9. Treatment Plans & Payments",
    item: [
      {
        name: "List Treatment Plans for My Children",
        request: {
          method: "GET",
          header: [],
          url: "{{baseUrl}}/api/v1/mother/treatment-plans",
          description: "GET /api/v1/mother/treatment-plans — mother lists plans proposed for her authorized children.",
        },
        response: [],
        event: [
          {
            listen: "test",
            script: {
              type: "text/javascript",
              exec: [
                "pm.test('Mother plans listed', function () {",
                "  pm.response.to.have.status(200);",
                "  pm.expect(pm.response.json().data.items).to.be.an('array');",
                "});",
              ],
            },
          },
        ],
      },
      {
        name: "Get Treatment Plan Details",
        request: {
          method: "GET",
          header: [],
          url: "{{baseUrl}}/api/v1/mother/treatment-plans/{{motherTreatmentPlanId}}",
          description: "GET /api/v1/mother/treatment-plans/:id — mother inspects schedule dates/times, goals, and pricing.",
        },
        response: [],
        event: [
          {
            listen: "test",
            script: {
              type: "text/javascript",
              exec: [
                "pm.test('Mother plan details retrieved', function () {",
                "  pm.response.to.have.status(200);",
                "  const data = pm.response.json().data;",
                "  pm.expect(data).to.have.property('title');",
                "  pm.expect(data).to.have.property('sessions');",
                "});",
              ],
            },
          },
        ],
      },
      {
        name: "Request Plan Schedule Modification",
        request: {
          method: "POST",
          header: [{ key: "Content-Type", value: "application/json" }],
          url: "{{baseUrl}}/api/v1/mother/treatment-plans/{{motherTreatmentPlanId}}/request-modification",
          description: "POST /api/v1/mother/treatment-plans/:id/request-modification — requests changes to dates/times.",
          body: {
            mode: "raw",
            raw: JSON.stringify(
              {
                reason: "Could we shift sessions after 14:00 to accommodate school timing?",
                requestedChanges: "Prefer afternoon slots on Tuesdays or Thursdays.",
              },
              null,
              2,
            ),
            options: { raw: { language: "json" } },
          },
        },
        response: [],
        event: [
          {
            listen: "test",
            script: {
              type: "text/javascript",
              exec: [
                "pm.test('Modification requested', function () {",
                "  pm.response.to.have.status(200);",
                "  pm.expect(pm.response.json().data.status).to.eql('MODIFICATION_REQUESTED');",
                "});",
              ],
            },
          },
        ],
      },
      {
        name: "Accept / Approve Treatment Plan",
        request: {
          method: "POST",
          header: [],
          url: "{{baseUrl}}/api/v1/mother/treatment-plans/{{motherTreatmentPlanId}}/approve",
          description: "POST /api/v1/mother/treatment-plans/:id/approve — mother approves plan; generates invoice and transitions to PENDING_PAYMENT.",
        },
        response: [],
        event: [
          {
            listen: "test",
            script: {
              type: "text/javascript",
              exec: [
                "pm.test('Plan approved; pending payment', function () {",
                "  pm.response.to.have.status(200);",
                "  pm.expect(pm.response.json().data.status).to.eql('PENDING_PAYMENT');",
                "});",
              ],
            },
          },
        ],
      },
      {
        name: "Get Plan Invoice",
        request: {
          method: "GET",
          header: [],
          url: "{{baseUrl}}/api/v1/mother/treatment-plans/{{motherTreatmentPlanId}}/invoice",
          description: "GET /api/v1/mother/treatment-plans/:id/invoice — inspect invoice price snapshot and total amount.",
        },
        response: [],
        event: [
          {
            listen: "test",
            script: {
              type: "text/javascript",
              exec: [
                "pm.test('Invoice snapshot retrieved', function () {",
                "  pm.response.to.have.status(200);",
                "  const data = pm.response.json().data;",
                "  pm.expect(data).to.have.property('totalAmount');",
                "  pm.expect(data).to.have.property('currency');",
                "});",
              ],
            },
          },
        ],
      },
      {
        name: "Confirm Plan Payment (Mock Gateway)",
        request: {
          method: "POST",
          header: [{ key: "Content-Type", value: "application/json" }],
          url: "{{baseUrl}}/api/v1/mother/treatment-plans/{{motherTreatmentPlanId}}/pay",
          description: "POST /api/v1/mother/treatment-plans/:id/pay — development mock payment confirming invoice; activates plan and generates calendar bookings.",
          body: {
            mode: "raw",
            raw: JSON.stringify(
              {
                paymentMethod: "MOCK_GATEWAY",
                transactionReference: "TX-POSTMAN-MOTHER-001",
              },
              null,
              2,
            ),
            options: { raw: { language: "json" } },
          },
        },
        response: [],
        event: [
          {
            listen: "test",
            script: {
              type: "text/javascript",
              exec: [
                "pm.test('Payment confirmed and plan activated', function () {",
                "  pm.response.to.have.status(200);",
                "  pm.expect(pm.response.json().data.plan.status).to.eql('ACTIVE');",
                "  pm.expect(pm.response.json().data.payment.status).to.eql('PAID');",
                "});",
              ],
            },
          },
        ],
      },
      {
        name: "Decline Treatment Plan",
        request: {
          method: "POST",
          header: [{ key: "Content-Type", value: "application/json" }],
          url: "{{baseUrl}}/api/v1/mother/treatment-plans/{{motherTreatmentPlanId}}/decline",
          description: "POST /api/v1/mother/treatment-plans/:id/decline — mother declines proposed plan.",
          body: {
            mode: "raw",
            raw: JSON.stringify({ reason: "Family relocating to another clinic" }, null, 2),
            options: { raw: { language: "json" } },
          },
        },
        response: [],
        event: [
          {
            listen: "test",
            script: {
              type: "text/javascript",
              exec: [
                "pm.test('Plan declined', function () {",
                "  pm.response.to.have.status(200);",
                "  pm.expect(pm.response.json().data.status).to.eql('DECLINED');",
                "});",
              ],
            },
          },
        ],
      },
    ],
  });
}

fs.writeFileSync(motherPath, JSON.stringify(motherCol, null, 2), "utf8");
console.log("Updated Mother Postman Collection.");
