import { Router } from "express";
import { body } from "express-validator";
import {
  approveBooking,
  completeBooking,
  getBooking,
  getCalendar,
  listBookings,
  proposeTime,
  rejectBooking,
} from "../controllers/booking.controller.js";
import {
  createActivity,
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
  getProfile,
  putAvailability,
  updateAvailabilitySlot,
  updateProfile,
} from "../controllers/profile.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";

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
    field(body("startTime").matches(/^([01]\d|2[0-3]):[0-5]\d$/)),
    field(body("endTime").matches(/^([01]\d|2[0-3]):[0-5]\d$/)),
    body("status").optional().isIn(["ACTIVE", "INACTIVE"]),
    body("lockedUntil").optional({ values: "null" }).isISO8601(),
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
    body("recommendation").optional({ values: "null" }).isString(),
  ],
  validate,
  createNote,
);

// Activity creator
router.get("/activities", listActivities);
router.post(
  "/patients/:childId/activities",
  activityRules(true),
  validate,
  createActivity,
);
router.patch("/activities/:id", activityRules(false), validate, updateActivity);
router.post("/activities/:id/retract", retractActivity);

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

export default router;
