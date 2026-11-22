import { Router } from "express";
import { body, query } from "express-validator";
import {
  approveBooking,
  completeBooking,
  getBooking,
  getCalendar,
  listBookings,
  noShowBooking,
  proposeTime,
  rejectBooking,
} from "../controllers/booking.controller.js";
import {
  completeActivityAssignment,
  createActivity,
  getActivityAssignment,
  listActivities,
  retractActivity,
  updateActivity,
} from "../controllers/activity.controller.js";
import { getDashboard } from "../controllers/dashboard.controller.js";
import { getMeetingInfo } from "../controllers/meeting.controller.js";
import {
  createNote,
  getClinicalRecord,
  getPatient,
  listNotes,
  listPatients,
} from "../controllers/patient.controller.js";
import {
  createAvailabilitySlot,
  deleteAvailabilitySlot,
  getAvailability,
  getPricing,
  getProfile,
  putAvailability,
  updateAvailabilitySlot,
  updatePricing,
  updateProfile,
} from "../controllers/profile.controller.js";
import {
  cancelPlan,
  completeSession,
  createPlan,
  getPlan,
  getPlanInvoice,
  getSession,
  listPlans,
  listSessions,
  noShowSession,
  submitPlan,
  updatePlan,
} from "../controllers/treatmentPlan.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import { TREATMENT_PLAN_STATUS_ENUM } from "../utils/enums.js";

const router = Router();
router.use(authenticate);

const activityRules = (required) => {
  const text = (field) =>
    required
      ? body(field).isString().trim().notEmpty()
      : body(field).optional().isString().trim().notEmpty();
  const optionalText = (field) =>
    body(field).optional({ values: "null" }).isString();
  const number = (field) =>
    required
      ? body(field).isInt({ min: 1 }).toInt()
      : body(field).optional().isInt({ min: 1 }).toInt();

  return [
    text("title"),
    text("instructions"),
    optionalText("category"),
    optionalText("source"),
    optionalText("mediaReference"),
    number("durationMinutes"),
    text("frequency"),
    body("dueDate").optional({ values: "null" }).isISO8601(),
    body("status").optional().isIn(["ASSIGNED", "IN_PROGRESS", "COMPLETED"]),
    body("completed").optional().isIn([true, false, "true", "false"]),
    body("activityId").optional({ values: "null" }).isString().trim().notEmpty(),
  ];
};

const slotRules = (single) => {
  const field = (chain) => (single ? chain : chain.optional());
  return [
    field(body("dayOfWeek").isInt({ min: 0, max: 6 }).toInt()),
    body("startTime").optional().matches(/^([01]\d|2[0-3]):[0-5]\d$/),
    body("start").optional().matches(/^([01]\d|2[0-3]):[0-5]\d$/),
    body("endTime").optional().matches(/^([01]\d|2[0-3]):[0-5]\d$/),
    body("end").optional().matches(/^([01]\d|2[0-3]):[0-5]\d$/),
    body("status").optional().isIn(["ACTIVE", "INACTIVE"]),
    body("lockedUntil").optional({ values: "null" }).isISO8601(),
    ...(single
      ? [
          body().custom((val) => {
            if (!val.startTime && !val.start) {
              throw new Error("startTime or start is required");
            }
            if (!val.endTime && !val.end) {
              throw new Error("endTime or end is required");
            }
            return true;
          }),
        ]
      : []),
  ];
};

// Dashboard
router.get("/dashboard", getDashboard);

// Bookings & schedule
router.get("/bookings", listBookings);
router.get("/bookings/:id", getBooking);
router.post("/bookings/:id/approve", approveBooking);
router.post(
  "/bookings/:id/reject",
  [body("reason").isString().trim().notEmpty()],
  validate,
  rejectBooking,
);
router.post(
  "/bookings/:id/propose-time",
  [body("proposedAt").isISO8601(), body("note").optional().isString()],
  validate,
  proposeTime,
);
router.post(
  "/bookings/:id/complete",
  [body("note").optional().isString()],
  validate,
  completeBooking,
);
router.post(
  "/bookings/:id/no-show",
  [body("note").optional().isString()],
  validate,
  noShowBooking,
);
router.get("/bookings/:id/meeting", getMeetingInfo);
router.get("/calendar", getCalendar);

// My patients + clinical notes
router.get("/patients", listPatients);
router.get("/patients/:childId", getPatient);
router.get("/patients/:childId/clinical-record", getClinicalRecord);
router.get("/patients/:childId/notes", listNotes);
router.post(
  "/patients/:childId/notes",
  [
    body("content").isString().trim().notEmpty(),
    body("bookingId").optional({ values: "null" }).isString(),
    body("treatmentPlanSessionId").optional({ values: "null" }).isString(),
    body("recommendation").optional({ values: "null" }).isString(),
    body("activityIds").optional().isArray(),
    body("activityIds.*").isString().trim().notEmpty(),
    body("specialistNotes")
      .optional({ values: "null" })
      .custom((value) => {
        if (typeof value === "string") return true;
        if (!value || typeof value !== "object" || Array.isArray(value)) return false;
        return Object.values(value).every(
          (note) => typeof note === "string" || note === null,
        );
      }),
  ],
  validate,
  createNote,
);

// Activity creator (legacy assignment endpoints preserved)
router.get("/activities/assigned", listActivities);
router.get("/activities/assigned/:id", getActivityAssignment);
router.patch("/activities/assignments/:id/complete", completeActivityAssignment);
router.get("/activities", listActivities);
router.post(
  "/patients/:childId/activities",
  activityRules(true),
  validate,
  createActivity,
);
router.patch("/activities/:id", activityRules(false), validate, updateActivity);
router.post("/activities/:id/retract", retractActivity);

// Pricing settings
router.get("/pricing", getPricing);
router.patch(
  "/pricing",
  [
    body("consultationFee").optional().isInt({ min: 0 }).toInt(),
    body("sessionFee").optional().isInt({ min: 0 }).toInt(),
    body("currency").optional().isString().trim().notEmpty(),
  ],
  validate,
  updatePricing,
);

// Profile & availability
router.get("/profile", getProfile);
router.patch(
  "/profile",
  [
    body("fullName").optional().isString().trim().notEmpty(),
    body("specialty").optional().isString().trim().notEmpty(),
    body("licenseNumber").optional({ values: "null" }).isString(),
    body("phone").optional({ values: "null" }).isString(),
    body("bio").optional({ values: "null" }).isString(),
    body("email").optional().isEmail().normalizeEmail(),
    body("consultationFee").optional().isInt({ min: 0 }).toInt(),
    body("sessionFee").optional().isInt({ min: 0 }).toInt(),
    body("currency").optional().isString().trim().notEmpty(),
  ],
  validate,
  updateProfile,
);
router.get("/availability", getAvailability);
router.put(
  "/availability",
  [
    body("slots").isArray({ min: 1 }),
    body("slots.*.dayOfWeek").isInt({ min: 0, max: 6 }).toInt(),
    body("slots.*.startTime").matches(/^([01]\d|2[0-3]):[0-5]\d$/),
    body("slots.*.endTime").matches(/^([01]\d|2[0-3]):[0-5]\d$/),
  ],
  validate,
  putAvailability,
);
router.post("/availability", slotRules(true), validate, createAvailabilitySlot);
router.patch("/availability/:id", slotRules(false), validate, updateAvailabilitySlot);
router.delete("/availability/:id", deleteAvailabilitySlot);

// Treatment Plans
router.post(
  "/treatment-plans",
  [
    body("childId").isString().trim().notEmpty(),
    body("title").isString().trim().notEmpty(),
    body("totalSessions").isInt({ min: 1 }).toInt(),
    body("sessionFee").optional().isInt({ min: 0 }).toInt(),
    body("currency").optional().isString().trim().notEmpty(),
    body("sessionDurationMinutes").optional().isInt({ min: 15, max: 120 }).toInt(),
    body("description").optional({ values: "null" }).isString(),
    body("treatmentGoals").optional({ values: "null" }).isString(),
    body("goals").optional({ values: "null" }).isString(),
    body("consultationBookingId").optional({ values: "null" }).isString(),
    body("discount").optional().isInt({ min: 0 }).toInt(),
    body("sessions").optional().isArray(),
    body("sessions.*.sessionNumber").optional().isInt({ min: 1 }).toInt(),
    body("sessions.*.scheduledAt").optional().isISO8601(),
    body("sessions.*.durationMinutes").optional().isInt({ min: 15, max: 120 }).toInt(),
    body("sessions.*.notes").optional({ values: "null" }).isString(),
  ],
  validate,
  createPlan,
);

router.get(
  "/treatment-plans",
  [
    query("status").optional().isIn(TREATMENT_PLAN_STATUS_ENUM),
    query("childId").optional().isString().trim().notEmpty(),
    query("page").optional().isInt({ min: 1 }).toInt(),
    query("limit").optional().isInt({ min: 1, max: 100 }).toInt(),
  ],
  validate,
  listPlans,
);

router.get("/treatment-plans/:id", getPlan);

router.patch(
  "/treatment-plans/:id",
  [
    body("title").optional().isString().trim().notEmpty(),
    body("totalSessions").optional().isInt({ min: 1 }).toInt(),
    body("sessionFee").optional().isInt({ min: 0 }).toInt(),
    body("currency").optional().isString().trim().notEmpty(),
    body("sessionDurationMinutes").optional().isInt({ min: 15, max: 120 }).toInt(),
    body("description").optional({ values: "null" }).isString(),
    body("treatmentGoals").optional({ values: "null" }).isString(),
    body("goals").optional({ values: "null" }).isString(),
    body("discount").optional().isInt({ min: 0 }).toInt(),
    body("sessions").optional().isArray(),
    body("sessions.*.sessionNumber").optional().isInt({ min: 1 }).toInt(),
    body("sessions.*.scheduledAt").optional().isISO8601(),
    body("sessions.*.durationMinutes").optional().isInt({ min: 15, max: 120 }).toInt(),
    body("sessions.*.notes").optional({ values: "null" }).isString(),
  ],
  validate,
  updatePlan,
);

router.post("/treatment-plans/:id/submit", submitPlan);
router.post("/treatment-plans/:id/send", submitPlan); // alias
router.post(
  "/treatment-plans/:id/cancel",
  [body("reason").optional().isString().trim()],
  validate,
  cancelPlan,
);

router.get("/treatment-plans/:id/sessions", listSessions);
router.get("/treatment-plans/:id/sessions/:sessionId", getSession);
router.post(
  "/treatment-plans/:id/sessions/:sessionId/complete",
  [body("note").optional().isString().trim()],
  validate,
  completeSession,
);
router.post(
  "/treatment-plans/:id/sessions/:sessionId/no-show",
  [body("note").optional().isString().trim()],
  validate,
  noShowSession,
);
router.post(
  "/treatment-plans/sessions/:sessionId/no-show",
  [body("note").optional().isString().trim()],
  validate,
  noShowSession,
);

router.get("/treatment-plans/:id/invoice", getPlanInvoice);

export default router;
