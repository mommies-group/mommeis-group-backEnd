import jwt from "jsonwebtoken";
import prisma from "../config/database.js";
import { specialistPublicSelect } from "../utils/select.js";
import { AppError, asyncHandler } from "../utils/response.js";

export const authenticate = asyncHandler(async (req, res, next) => {
  const [scheme, token] = (req.headers.authorization || "").split(" ");

  if (scheme !== "Bearer" || !token) {
    throw new AppError(401, "UNAUTHORIZED");
  }

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    throw new AppError(401, "INVALID_TOKEN");
  }

  if (payload.role !== "SPECIALIST" || !payload.sub) {
    throw new AppError(403, "FORBIDDEN");
  }

  const specialist = await prisma.specialist.findUnique({
    where: { id: payload.sub },
    select: specialistPublicSelect,
  });

  if (!specialist) {
    throw new AppError(401, "UNAUTHORIZED");
  }

  req.specialist = specialist;
  next();
});
