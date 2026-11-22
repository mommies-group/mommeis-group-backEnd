import { Router } from "express";
import { body } from "express-validator";
import {
  attachClinicalNoteActivities,
  listClinicalNoteActivities,
} from "../controllers/clinicalNoteActivity.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";

const router = Router();
router.use(authenticate);

const specialistNotesRule = body("specialistNotes")
  .optional({ values: "null" })
  .custom((value) => {
    if (typeof value === "string") return true;
    if (!value || typeof value !== "object" || Array.isArray(value)) return false;
    return Object.values(value).every(
      (note) => typeof note === "string" || note === null,
    );
  });

router.get("/:id/activities", listClinicalNoteActivities);

router.post(
  "/:id/activities",
  [
    body("activityIds").isArray({ min: 1 }),
    body("activityIds.*").isString().trim().notEmpty(),
    specialistNotesRule,
  ],
  validate,
  attachClinicalNoteActivities,
);

export default router;
