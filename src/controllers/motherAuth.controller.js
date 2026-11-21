import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import prisma from "../config/database.js";
import { parentPublicSelect } from "../utils/mother.js";
import { AppError, asyncHandler, sendSuccess } from "../utils/response.js";

const signMotherToken = (mother) =>
  jwt.sign({ sub: mother.id, role: "MOTHER" }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || "7d",
  });

export const registerMother = asyncHandler(async (req, res) => {
  const email = req.body.email.toLowerCase().trim();

  const existing = await prisma.parent.findUnique({
    where: { email },
    select: { id: true },
  });
  if (existing) throw new AppError(409, "EMAIL_IN_USE");

  const mother = await prisma.parent.create({
    data: {
      fullName: req.body.fullName.trim(),
      email,
      phone: req.body.phone?.trim() || null,
      passwordHash: await bcrypt.hash(req.body.password, 10),
    },
    select: parentPublicSelect,
  });

  sendSuccess(
    res,
    { token: signMotherToken(mother), mother },
    201,
  );
});

export const loginMother = asyncHandler(async (req, res) => {
  const email = req.body.email.toLowerCase().trim();

  const mother = await prisma.parent.findUnique({ where: { email } });

  if (
    !mother ||
    !mother.passwordHash ||
    !(await bcrypt.compare(req.body.password, mother.passwordHash))
  ) {
    throw new AppError(401, "INVALID_CREDENTIALS");
  }

  const { passwordHash, ...safeMother } = mother;

  sendSuccess(res, {
    token: signMotherToken(safeMother),
    mother: safeMother,
  });
});

export const meMother = asyncHandler(async (req, res) => {
  sendSuccess(res, req.mother);
});
