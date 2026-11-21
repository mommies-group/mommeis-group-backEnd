import prisma from "../config/database.js";
import { AppError } from "./response.js";

export const parentPublicSelect = {
  id: true,
  fullName: true,
  email: true,
  phone: true,
  createdAt: true,
  updatedAt: true,
};

export const specialistDirectorySelect = {
  id: true,
  fullName: true,
  specialty: true,
  specialties: true,
  bio: true,
  profileImageUrl: true,
  yearsExperience: true,
  consultationFee: true,
  sessionFee: true,
  currency: true,
  verificationStatus: true,
};

export const childSummarySelect = {
  id: true,
  firstName: true,
  lastName: true,
  dateOfBirth: true,
  gender: true,
  photoUrl: true,
};

export const requireOwnedChild = async (motherId, childId, db = prisma) => {
  const child = await db.child.findFirst({
    where: { id: childId, parentId: motherId },
    include: { parent: { select: parentPublicSelect } },
  });

  if (!child) throw new AppError(404, "NOT_FOUND");
  return child;
};

export const parsePagination = (query) => {
  const rawPage = Number.parseInt(query.page, 10);
  const rawLimit = Number.parseInt(query.limit, 10);
  const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;
  const limit =
    Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100) : 20;

  return { page, limit, skip: (page - 1) * limit };
};

export const paginationMeta = (total, page, limit) => ({
  page,
  limit,
  total,
  totalPages: Math.ceil(total / limit),
});

export const parseDateTime = (value, code = "VALIDATION_ERROR") => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new AppError(400, code);
  return date;
};

export const parseDateOnly = (value, fallback) => {
  if (typeof value !== "string" || !value.trim()) return fallback;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new AppError(400, "VALIDATION_ERROR");

  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    throw new AppError(400, "VALIDATION_ERROR");
  }
  return date;
};

export const toDateOnly = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export const splitFullName = (fullName) => {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length === 1) return { firstName: parts[0], lastName: "" };
  return { firstName: parts[0], lastName: parts.slice(1).join(" ") };
};
