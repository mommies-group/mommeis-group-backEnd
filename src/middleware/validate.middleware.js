import { validationResult } from "express-validator";
import { AppError } from "../utils/response.js";

export const validate = (req, res, next) => {
  if (!validationResult(req).isEmpty()) {
    return next(new AppError(400, "VALIDATION_ERROR"));
  }
  next();
};
