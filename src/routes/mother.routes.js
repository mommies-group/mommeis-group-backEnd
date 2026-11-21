import { Router } from "express";
import { body, query } from "express-validator";
import {
  bookAppointment,
  cancelAppointment,
  getAppointment,
  listAppointmentHistory,
  listUpcomingAppointments,
} from "../controllers/motherAppointment.controller.js";
import {
  completeAssignedActivity,
  getAssignedActivity,
  listAssignedActivities,
  listChildActivities,
} from "../controllers/motherActivity.controller.js";
import {
  createChild,
  deleteChild,
  getChild,
  listChildren,
  updateChild,
} from "../controllers/motherChild.controller.js";
import {
  grantConsent,
  listConsents,
  revokeConsent,
} from "../controllers/motherConsent.controller.js";
import {
  getChildMilestones,
  listMilestoneCatalog,
  upsertChildMilestone,
} from "../controllers/motherMilestone.controller.js";
import {
  createObservation,
  getObservation,
  listObservations,
} from "../controllers/motherObservation.controller.js";
import {
  getSpecialist,
  getSpecialistSlots,
  listSpecialists,
} from "../controllers/motherSpecialist.controller.js";
import {
  approveMotherPlan,
  declineMotherPlan,
  getMotherPlan,
  getMotherPlanInvoice,
  listMotherPlans,
  payMotherPlan,
  requestModification,
} from "../controllers/motherTreatmentPlan.controller.js";
import { authenticateMother } from "../middleware/motherAuth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import {
  ACTIVITY_STATUS_ENUM,
  GENDER_ENUM,
  TREATMENT_PLAN_STATUS_ENUM,
  VERIFICATION_STATUS_ENUM,
} from "../utils/enums.js";

const router = Router();

router.use(authenticateMother);

// ---------------------------------------------------------------------------
// Children
// ---------------------------------------------------------------------------
router.post(
  "/children",
  [
    body("fullName").optional().isString().trim().notEmpty(),
    body("firstName").optional().isString().trim().notEmpty(),
    body("lastName").optional().isString().trim(),
    body("birthDate").optional().isISO8601(),
    body("dateOfBirth").optional().isISO8601(),
    body("gender").optional({ values: "null" }).isIn(GENDER_ENUM),
    body("photoUrl").optional({ values: "null" }).isString(),
  ],
  validate,
  createChild,
);

router.get("/children", listChildren);
router.get("/children/:childId", getChild);

router.patch(
  "/children/:childId",
  [
    body("fullName").optional().isString().trim().notEmpty(),
    body("firstName").optional().isString().trim().notEmpty(),
    body("lastName").optional().isString().trim(),
    body("birthDate").optional().isISO8601(),
    body("dateOfBirth").optional().isISO8601(),
    body("gender").optional({ values: "null" }).isIn(GENDER_ENUM),
    body("photoUrl").optional({ values: "null" }).isString(),
  ],
  validate,
  updateChild,
);

router.delete("/children/:childId", deleteChild);

// ---------------------------------------------------------------------------
// Developmental milestones
// ---------------------------------------------------------------------------
router.get(
  "/milestones",
  [
    query("ageMonths").optional().isInt({ min: 0, max: 216 }).toInt(),
    query("domain").optional().isString().trim().notEmpty(),
    query("search").optional().isString().trim().notEmpty(),
  ],
  validate,
  listMilestoneCatalog,
);

router.get(
  "/children/:childId/milestones",
  [
    query("status").optional().isIn(["achieved", "pending"]),
    query("ageMonths").optional().isInt({ min: 0, max: 216 }).toInt(),
    query("domain").optional().isString().trim().notEmpty(),
  ],
  validate,
  getChildMilestones,
);

const milestoneRules = [
  body("achieved").optional().isBoolean().toBoolean(),
  body("achievedAt").optional({ values: "null" }).isISO8601(),
  body("notes").optional({ values: "null" }).isString().isLength({ max: 2000 }),
];

router.put(
  "/children/:childId/milestones/:milestoneId",
  milestoneRules,
  validate,
  upsertChildMilestone,
);
router.patch(
  "/children/:childId/milestones/:milestoneId",
  milestoneRules,
  validate,
  upsertChildMilestone,
);

// ---------------------------------------------------------------------------
// Behavior observations
// ---------------------------------------------------------------------------
router.post(
  "/children/:childId/observations",
  [
    body("content").optional().isString().trim().notEmpty(),
    body("notes").optional().isString().trim().notEmpty(),
    body("category").optional().isString().trim().notEmpty().isLength({ max: 50 }),
    body("observedAt").optional().isISO8601(),
  ],
  validate,
  createObservation,
);

router.get(
  "/children/:childId/observations",
  [
    query("category").optional().isString().trim().notEmpty(),
    query("from").optional().isISO8601(),
    query("to").optional().isISO8601(),
    query("page").optional().isInt({ min: 1 }).toInt(),
    query("limit").optional().isInt({ min: 1, max: 100 }).toInt(),
  ],
  validate,
  listObservations,
);

router.get("/observations/:observationId", getObservation);

// ---------------------------------------------------------------------------
// Specialist directory & available slots
// ---------------------------------------------------------------------------
router.get(
  "/specialists",
  [
    query("specialty").optional().isString().trim().notEmpty(),
    query("search").optional().isString().trim().notEmpty(),
    query("verificationStatus").optional().isIn(VERIFICATION_STATUS_ENUM),
    query("page").optional().isInt({ min: 1 }).toInt(),
    query("limit").optional().isInt({ min: 1, max: 100 }).toInt(),
  ],
  validate,
  listSpecialists,
);

router.get("/specialists/:specialistId", getSpecialist);

router.get(
  "/specialists/:specialistId/slots",
  [
    query("from").optional().matches(/^\d{4}-\d{2}-\d{2}$/),
    query("to").optional().matches(/^\d{4}-\d{2}-\d{2}$/),
    query("durationMinutes").optional().isInt().toInt(),
  ],
  validate,
  getSpecialistSlots,
);

// ---------------------------------------------------------------------------
// Appointments
// ---------------------------------------------------------------------------
router.post(
  "/appointments",
  [
    body("childId").isString().trim().notEmpty(),
    body("specialistId").isString().trim().notEmpty(),
    body("scheduledAt").isISO8601(),
    body("durationMinutes").optional().isInt({ min: 15, max: 120 }).toInt(),
    body("consultationType").optional().isIn(["ONLINE", "IN_PERSON"]),
    body("reason").optional().isString().trim().isLength({ max: 1000 }),
    body("meetingUrl").optional({ values: "null" }).isURL(),
  ],
  validate,
  bookAppointment,
);

router.get("/appointments/upcoming", listUpcomingAppointments);

router.get(
  "/appointments/history",
  [
    query("page").optional().isInt({ min: 1 }).toInt(),
    query("limit").optional().isInt({ min: 1, max: 100 }).toInt(),
  ],
  validate,
  listAppointmentHistory,
);

router.get("/appointments/:id", getAppointment);

router.post(
  "/appointments/:id/cancel",
  [body("reason").optional().isString().trim().isLength({ max: 1000 })],
  validate,
  cancelAppointment,
);

// ---------------------------------------------------------------------------
// Consent management
// ---------------------------------------------------------------------------
router.post(
  "/children/:childId/consents",
  [body("specialistId").isString().trim().notEmpty()],
  validate,
  grantConsent,
);

router.get("/children/:childId/consents", listConsents);
router.delete("/children/:childId/consents/:consentId", revokeConsent);

// ---------------------------------------------------------------------------
// Assigned home activities
// ---------------------------------------------------------------------------
router.get(
  "/activities",
  [
    query("status").optional().isIn(ACTIVITY_STATUS_ENUM),
    query("category").optional().isString().trim().notEmpty(),
    query("childId").optional().isString().trim().notEmpty(),
    query("page").optional().isInt({ min: 1 }).toInt(),
    query("limit").optional().isInt({ min: 1, max: 100 }).toInt(),
  ],
  validate,
  listAssignedActivities,
);

router.get(
  "/children/:childId/activities",
  [
    query("status").optional().isIn(ACTIVITY_STATUS_ENUM),
    query("category").optional().isString().trim().notEmpty(),
    query("page").optional().isInt({ min: 1 }).toInt(),
    query("limit").optional().isInt({ min: 1, max: 100 }).toInt(),
  ],
  validate,
  listChildActivities,
);

router.get("/activities/:id", getAssignedActivity);
router.post("/activities/:id/complete", completeAssignedActivity);

// ---------------------------------------------------------------------------
// Treatment Plans & Invoices
// ---------------------------------------------------------------------------
router.get(
  "/treatment-plans",
  [
    query("status").optional().isIn(TREATMENT_PLAN_STATUS_ENUM),
    query("childId").optional().isString().trim().notEmpty(),
    query("page").optional().isInt({ min: 1 }).toInt(),
    query("limit").optional().isInt({ min: 1, max: 100 }).toInt(),
  ],
  validate,
  listMotherPlans,
);

router.get("/treatment-plans/:id", getMotherPlan);
router.post("/treatment-plans/:id/approve", approveMotherPlan);
router.post("/treatment-plans/:id/accept", approveMotherPlan);

router.post(
  "/treatment-plans/:id/request-modification",
  [
    body("reason").optional().isString().trim(),
    body("requestedChanges").optional().isString().trim(),
  ],
  validate,
  requestModification,
);

router.post(
  "/treatment-plans/:id/decline",
  [body("reason").optional().isString().trim()],
  validate,
  declineMotherPlan,
);

router.get("/treatment-plans/:id/invoice", getMotherPlanInvoice);

router.post(
  "/treatment-plans/:id/pay",
  [
    body("paymentMethod").optional().isString().trim(),
    body("transactionReference").optional().isString().trim(),
  ],
  validate,
  payMotherPlan,
);

export default router;
