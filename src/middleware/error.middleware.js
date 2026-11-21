import { Prisma } from "../config/database.js";
import { AppError, sendError } from "../utils/response.js";

export const notFoundHandler = (req, res, next) => {
  next(new AppError(404, "NOT_FOUND"));
};

export const errorHandler = (error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  if (error instanceof AppError) {
    return sendError(res, error.status, error.code);
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2025") return sendError(res, 404, "NOT_FOUND");
    if (error.code === "P2002") return sendError(res, 409, "CONFLICT");
    if (error.code === "P2003") return sendError(res, 400, "INVALID_REFERENCE");
  }

  if (error instanceof SyntaxError && error.status === 400 && "body" in error) {
    return sendError(res, 400, "INVALID_JSON");
  }

  console.error(error);
  return sendError(res, 500, "INTERNAL_ERROR");
};
