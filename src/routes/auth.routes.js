import { Router } from "express";
import { body } from "express-validator";
import { login, me } from "../controllers/auth.controller.js";
import {
  loginMother,
  meMother,
  registerMother,
} from "../controllers/motherAuth.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { authenticateMother } from "../middleware/motherAuth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";

const router = Router();

// Specialist Portal authentication
router.post(
  "/login",
  [body("email").isEmail().normalizeEmail(), body("password").isString().notEmpty()],
  validate,
  login,
);

router.get("/me", authenticate, me);

// Mother Portal authentication
router.post(
  "/mother/register",
  [
    body("fullName").isString().trim().notEmpty(),
    body("email").isEmail().normalizeEmail(),
    body("password").isString().isLength({ min: 8 }),
    body("phone").optional({ values: "null" }).isString().trim(),
  ],
  validate,
  registerMother,
);

router.post(
  "/mother/login",
  [body("email").isEmail().normalizeEmail(), body("password").isString().notEmpty()],
  validate,
  loginMother,
);

router.get("/mother/me", authenticateMother, meMother);

export default router;
