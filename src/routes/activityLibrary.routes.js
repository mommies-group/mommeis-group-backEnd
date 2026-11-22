import { Router } from "express";
import { query } from "express-validator";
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
import { activityRules } from "../utils/activityValidation.js";

const router = Router();
router.use(authenticate);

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

// Assignment compatibility routes are kept separate from the activity catalog.
router.get("/assigned", listActivities);
router.get("/assigned/:id", getActivityAssignment);
router.patch("/assignments/:id/complete", completeActivityAssignment);

router.get("/:id", getActivityLibraryItem);
router.post("/", activityRules(true), validate, createCustomActivity);
router.put("/:id", activityRules(false), validate, updateCustomActivity);
router.delete("/:id", deactivateCustomActivity);

export default router;
