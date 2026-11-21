import jwt from "jsonwebtoken";
import prisma from "../config/database.js";
import { parentPublicSelect } from "../utils/mother.js";
import { AppError, asyncHandler } from "../utils/response.js";

// Authentication for the Mother Portal. Only tokens with the MOTHER role are
// accepted; specialist tokens are rejected so the two portals stay isolated.
export const authenticateMother = asyncHandler(async (req, res, next) => {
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

  if (payload.role !== "MOTHER" || !payload.sub) {
    throw new AppError(403, "FORBIDDEN");
  }

  const mother = await prisma.parent.findUnique({
    where: { id: payload.sub },
    select: parentPublicSelect,
  });

  if (!mother) {
    throw new AppError(401, "UNAUTHORIZED");
  }

  req.mother = mother;
  next();
});
