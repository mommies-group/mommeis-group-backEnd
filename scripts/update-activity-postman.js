import fs from "node:fs";

const collectionPath = "postman/MindBloom-Specialist.postman_collection.json";
const environmentPath = "postman/MindBloom-Local.postman_environment.json";

const collection = JSON.parse(fs.readFileSync(collectionPath, "utf8"));
const environment = JSON.parse(fs.readFileSync(environmentPath, "utf8"));

const testScript = (lines) => [
  {
    listen: "test",
    script: {
      type: "text/javascript",
      exec: lines,
    },
  },
];

const jsonBody = (value) => ({
  mode: "raw",
  raw: JSON.stringify(value, null, 2),
  options: { raw: { language: "json" } },
});

const folderName = "10. Activity Management";

if (!collection.item.some((folder) => folder.name === folderName)) {
  collection.item.push({
    name: folderName,
    item: [
      {
        name: "List Global Activities",
        request: {
          method: "GET",
          header: [],
          url: "{{baseUrl}}/api/v1/activities?source=global",
          description:
            "GET /api/v1/activities — lists the 21 predefined system activities available to every specialist.",
        },
        response: [],
        event: testScript([
          "pm.test('Global activities listed', function () {",
          "  pm.response.to.have.status(200);",
          "  const data = pm.response.json().data;",
          "  pm.expect(data).to.be.an('array');",
          "  pm.expect(data.length).to.be.at.least(21);",
          "  pm.expect(data.every(a => a.isGlobal === true)).to.be.true;",
          "});",
        ]),
      },
      {
        name: "List My Custom Activities",
        request: {
          method: "GET",
          header: [],
          url: "{{baseUrl}}/api/v1/activities?source=custom",
          description: "GET /api/v1/activities — lists only activities owned by the authenticated specialist.",
        },
        response: [],
        event: testScript([
          "pm.test('Custom activities listed', function () {",
          "  pm.response.to.have.status(200);",
          "  pm.expect(pm.response.json().data).to.be.an('array');",
          "});",
        ]),
      },
      {
        name: "Filter Activities",
        request: {
          method: "GET",
          header: [],
          url: "{{baseUrl}}/api/v1/activities?category=FINE_MOTOR&ageMonths=48&search=bead",
          description:
            "GET /api/v1/activities — combines source, category, developmental area, age and title filters.",
        },
        response: [],
        event: testScript([
          "pm.test('Filtered activities returned', function () {",
          "  pm.response.to.have.status(200);",
          "  pm.expect(pm.response.json().data).to.be.an('array');",
          "});",
        ]),
      },
      {
        name: "Get Activity Details",
        request: {
          method: "GET",
          header: [],
          url: "{{baseUrl}}/api/v1/activities/{{systemActivityId}}",
          description: "GET /api/v1/activities/:id — global or owned custom activity details.",
        },
        response: [],
        event: testScript([
          "pm.test('Activity details retrieved', function () {",
          "  pm.response.to.have.status(200);",
          "  pm.expect(pm.response.json().data.id).to.eql(pm.environment.get('systemActivityId'));",
          "});",
        ]),
      },
      {
        name: "Create Custom Activity",
        request: {
          method: "POST",
          header: [{ key: "Content-Type", value: "application/json" }],
          url: "{{baseUrl}}/api/v1/activities",
          description:
            "POST /api/v1/activities — owner is assigned from the token; isGlobal is always false and isActive true.",
          body: jsonBody({
            title: "Custom Bead Sequencing",
            description: "Sequence large beads by colour before threading them.",
            instructions: "Ask the child to copy a simple three-bead colour pattern.",
            category: "FINE_MOTOR",
            developmentalArea: "Fine Motor Coordination",
            minAge: 36,
            maxAge: 84,
            durationMinutes: 12,
            difficultyLevel: "MEDIUM",
            materials: "Large beads and cord",
          }),
        },
        response: [],
        event: testScript([
          "pm.test('Custom activity created', function () {",
          "  pm.response.to.have.status(201);",
          "  const data = pm.response.json().data;",
          "  pm.expect(data.isGlobal).to.be.false;",
          "  pm.expect(data.isActive).to.be.true;",
          "  pm.expect(data.source).to.eql('CUSTOM');",
          "  pm.environment.set('customActivityId', data.id);",
          "});",
        ]),
      },
      {
        name: "Update Custom Activity",
        request: {
          method: "PUT",
          header: [{ key: "Content-Type", value: "application/json" }],
          url: "{{baseUrl}}/api/v1/activities/{{customActivityId}}",
          description: "PUT /api/v1/activities/:id — only the owner can update a custom activity.",
          body: jsonBody({
            title: "Custom Bead Sequencing - Revised",
            description: "Sequence large beads by colour and size before threading.",
            durationMinutes: 15,
          }),
        },
        response: [],
        event: testScript([
          "pm.test('Custom activity updated', function () {",
          "  pm.response.to.have.status(200);",
          "  pm.expect(pm.response.json().data.title).to.include('Revised');",
          "});",
        ]),
      },
      {
        name: "Deactivate Custom Activity",
        request: {
          method: "DELETE",
          header: [],
          url: "{{baseUrl}}/api/v1/activities/{{customActivityId}}",
          description: "DELETE /api/v1/activities/:id — soft-deactivates an owned custom activity.",
        },
        response: [],
        event: testScript([
          "pm.test('Custom activity deactivated', function () {",
          "  pm.response.to.have.status(200);",
          "  pm.expect(pm.response.json().data.isActive).to.be.false;",
          "});",
        ]),
      },
      {
        name: "List Activities Linked To Clinical Note",
        request: {
          method: "GET",
          header: [],
          url: "{{baseUrl}}/api/v1/clinical-notes/{{noteId}}/activities",
          description: "GET /api/v1/clinical-notes/:id/activities — returns immutable activity snapshots.",
        },
        response: [],
        event: testScript([
          "pm.test('Clinical note activities listed', function () {",
          "  pm.response.to.have.status(200);",
          "  pm.expect(pm.response.json().data).to.be.an('array');",
          "});",
        ]),
      },
      {
        name: "Attach Activities To Clinical Note",
        request: {
          method: "POST",
          header: [{ key: "Content-Type", value: "application/json" }],
          url: "{{baseUrl}}/api/v1/clinical-notes/{{noteId}}/activities",
          description:
            "POST /api/v1/clinical-notes/:id/activities — attaches multiple accessible active activities and stores snapshots.",
          body: jsonBody({
            activityIds: ["{{systemActivityId}}", "{{customActivityId}}"],
            specialistNotes: {
              "{{customActivityId}}": "Use during the next follow-up session.",
            },
          }),
        },
        response: [],
        event: testScript([
          "pm.test('Activities attached to note', function () {",
          "  pm.response.to.have.status(201);",
          "  const data = pm.response.json().data;",
          "  pm.expect(data.length).to.eql(2);",
          "  pm.expect(data[0]).to.have.property('title');",
          "  pm.expect(data[0]).to.have.property('durationMinutes');",
          "});",
        ]),
      },
      {
        name: "Create Note With Activities",
        request: {
          method: "POST",
          header: [{ key: "Content-Type", value: "application/json" }],
          url: "{{baseUrl}}/api/v1/specialist/patients/{{childId}}/notes",
          description:
            "POST /api/v1/specialist/patients/:childId/notes — creates the note and activity links in one transaction.",
          body: jsonBody({
            content: "Child practised the selected developmental activities during this session.",
            recommendation: "Repeat the picture naming activity twice this week.",
            activityIds: ["{{systemActivityId}}"],
            specialistNotes: {
              "{{systemActivityId}}": "Start with familiar picture cards.",
            },
          }),
        },
        response: [],
        event: testScript([
          "pm.test('Note with activities created', function () {",
          "  pm.response.to.have.status(201);",
          "  pm.expect(pm.response.json().data.content).to.exist;",
          "});",
        ]),
      },
      {
        name: "List Assigned Activities",
        request: {
          method: "GET",
          header: [],
          url: "{{baseUrl}}/api/v1/activities/assigned",
          description:
            "GET /api/v1/activities/assigned — legacy assignment view kept separate from the activity catalog.",
        },
        response: [],
        event: testScript([
          "pm.test('Assigned activities listed', function () {",
          "  pm.response.to.have.status(200);",
          "  pm.expect(pm.response.json().data).to.be.an('array');",
          "});",
        ]),
      },
      {
        name: "Complete Assigned Activity",
        request: {
          method: "PATCH",
          header: [],
          url: "{{baseUrl}}/api/v1/activities/assignments/{{activityAssignmentId}}/complete",
          description: "PATCH /api/v1/activities/assignments/:id/complete — marks a specialist assignment complete.",
        },
        response: [],
        event: testScript([
          "pm.test('Assignment completed', function () {",
          "  pm.response.to.have.status(200);",
          "  const data = pm.response.json().data;",
          "  pm.expect(data.status).to.eql('COMPLETED');",
          "  pm.expect(data.completed).to.be.true;",
          "});",
        ]),
      },
    ],
  });
}

const newVariables = [
  { key: "systemActivityId", value: "sys-picture-naming" },
  { key: "customActivityId", value: "" },
  { key: "activityAssignmentId", value: "assignment-3" },
];

for (const variable of newVariables) {
  if (!environment.values.some((item) => item.key === variable.key)) {
    environment.values.push(variable);
  }
}

fs.writeFileSync(collectionPath, JSON.stringify(collection, null, 2), "utf8");
fs.writeFileSync(environmentPath, JSON.stringify(environment, null, 2), "utf8");
console.log("Updated Specialist Postman collection and local environment with Activity Management endpoints.");
