import { Router } from "express";
import { body, query } from "express-validator";
import {
  deleteClinicalNote,
  getClinicalNote,
  updateClinicalNote,
} from "../controllers/clinicalNote.controller.js";
import {
  attachClinicalNoteActivities,
  listClinicalNoteActivitiesHandler,
} from "../controllers/clinicalNoteActivity.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import {
  noteActivitySelectionRules,
  specialistNotesRule,
} from "../utils/activityValidation.js";

const router = Router();
router.use(authenticate);

const includeRemovedRule = query("includeRemovedActivities")
  .optional()
  .isIn(["true", "false"]);

router.get("/:id", [includeRemovedRule], validate, getClinicalNote);

router.put(
  "/:id",
  [
    includeRemovedRule,
    body("content").optional().isString().trim().notEmpty(),
    body("recommendation").optional({ values: "null" }).isString().trim(),
    body("bookingId").optional({ values: "null" }).isString().trim(),
    body("treatmentPlanSessionId").optional({ values: "null" }).isString().trim(),
    ...noteActivitySelectionRules({
      includeCurrentChanges: true,
      includeNewActivities: true,
    }),
    body().custom((value) => {
      const editableKeys = [
        "content",
        "recommendation",
        "bookingId",
        "treatmentPlanSessionId",
        "activityIds",
        "addActivityIds",
        "removeActivityIds",
        "newActivities",
        "specialistNotes",
      ];
      if (!editableKeys.some((key) => Object.prototype.hasOwnProperty.call(value, key))) {
        throw new Error("at least one editable field is required");
      }
      return true;
    }),
  ],
  validate,
  updateClinicalNote,
);

router.delete("/:id", deleteClinicalNote);

router.get(
  "/:id/activities",
  [query("includeRemoved").optional().isIn(["true", "false"])],
  validate,
  listClinicalNoteActivitiesHandler,
);

router.post(
  "/:id/activities",
  [
    body("activityIds").isArray({ min: 1 }),
    body("activityIds.*").isString().trim().notEmpty(),
    specialistNotesRule(),
  ],
  validate,
  attachClinicalNoteActivities,
);

export default router;
