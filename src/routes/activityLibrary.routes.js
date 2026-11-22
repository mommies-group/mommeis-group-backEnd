import { Router } from "express";
import { body, query } from "express-validator";
import {
  completeActivityAssignment,
  getActivityAssignment,
  listActivities,
} from "../controllers/activity.controller.js";
import {
  createCustomActivity,
  deactivateCustomActivity,
  getActivityLibraryItem,
  listActivityLibrary,
  updateCustomActivity,
} from "../controllers/activityLibrary.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import { ACTIVITY_CATEGORY_ENUM, ACTIVITY_DIFFICULTY_ENUM } from "../utils/enums.js";

const router = Router();
router.use(authenticate);

const text = (field, required) =>
  required
    ? body(field).isString().trim().notEmpty()
    : body(field).optional({ values: "null" }).isString().trim().notEmpty();

const optionalText = (field) =>
  body(field).optional({ values: "null" }).isString().trim();

const activityRules = (required) => {
  const rules = [
    text("title", required),
    text("instructions", false),
    optionalText("description"),
    text("category", false).isIn(ACTIVITY_CATEGORY_ENUM),
    text("developmentalArea", false),
    optionalText("materials"),
    optionalText("mediaReference"),
    body("minAge")
      .optional({ values: "null" })
      .isInt({ min: 0, max: 216 }),
    body("maxAge")
      .optional({ values: "null" })
      .isInt({ min: 0, max: 216 }),
    body("durationMinutes").optional().isInt({ min: 1, max: 240 }).toInt(),
    body("difficultyLevel")
      .optional()
      .isString()
      .trim()
      .toUpperCase()
      .isIn(ACTIVITY_DIFFICULTY_ENUM),
    body().custom((value) => {
      if (required && !value.instructions && !value.description) {
        throw new Error("instructions or description is required");
      }
      if (
        value.minAge !== undefined &&
        value.minAge !== null &&
        value.maxAge !== undefined &&
        value.maxAge !== null &&
        Number(value.minAge) > Number(value.maxAge)
      ) {
        throw new Error("minAge cannot be greater than maxAge");
      }
      return true;
    }),
  ];

  if (required) {
    rules.push(
      body("durationMinutes").isInt({ min: 1, max: 240 }).toInt(),
    );
  }

  return rules;
};

router.get(
  "/",
  [
    query("source").optional().isIn(["all", "global", "custom"]),
    query("category").optional().isString().trim().notEmpty(),
    query("developmentalArea").optional().isString().trim().notEmpty(),
    query("search").optional().isString().trim(),
    query("ageMonths").optional().isInt({ min: 0, max: 216 }).toInt(),
    query("includeInactive").optional().isIn(["true", "false"]),
  ],
  validate,
  listActivityLibrary,
);

// Assigned activities are legacy specialist features and are intentionally
// kept separate from the activity catalog.
router.get("/assigned", listActivities);
router.get("/assigned/:id", getActivityAssignment);
router.patch("/assignments/:id/complete", completeActivityAssignment);

router.get("/:id", getActivityLibraryItem);
router.post("/", activityRules(true), validate, createCustomActivity);
router.put("/:id", activityRules(false), validate, updateCustomActivity);
router.delete("/:id", deactivateCustomActivity);

export default router;
