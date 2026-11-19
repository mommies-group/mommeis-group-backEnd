import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import prisma from "../config/database.js";
import { AppError, asyncHandler, sendSuccess } from "../utils/response.js";

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const specialist = await prisma.specialist.findUnique({
    where: { email: email.toLowerCase().trim() },
  });

  if (!specialist || !(await bcrypt.compare(password, specialist.passwordHash))) {
    throw new AppError(401, "INVALID_CREDENTIALS");
  }

  const token = jwt.sign(
    { sub: specialist.id, role: "SPECIALIST" },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "7d" },
  );

  sendSuccess(res, {
    token,
    specialist: {
      id: specialist.id,
      email: specialist.email,
      fullName: specialist.fullName,
      specialty: specialist.specialty,
    },
  });
});

export const me = asyncHandler(async (req, res) => {
  sendSuccess(res, req.specialist);
});
