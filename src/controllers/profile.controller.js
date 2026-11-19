import prisma from "../config/database.js";
import { AppError, asyncHandler, sendSuccess } from "../utils/response.js";

const PROFILE_FIELDS = ["fullName", "specialty", "licenseNumber", "phone", "bio", "email"];

export const getProfile = asyncHandler(async (req, res) => {
  sendSuccess(res, req.specialist);
});

export const updateProfile = asyncHandler(async (req, res) => {
  const data = {};
  for (const field of PROFILE_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(req.body, field)) {
      data[field] = field === "email" ? req.body[field].toLowerCase().trim() : req.body[field];
    }
  }

  if (Object.keys(data).length === 0) {
    throw new AppError(400, "VALIDATION_ERROR");
  }

  const specialist = await prisma.specialist.update({
    where: { id: req.specialist.id },
    data,
    select: {
      id: true,
      email: true,
      fullName: true,
      specialty: true,
      licenseNumber: true,
      phone: true,
      bio: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  sendSuccess(res, specialist);
});

export const getAvailability = asyncHandler(async (req, res) => {
  const slots = await prisma.availabilitySlot.findMany({
    where: { specialistId: req.specialist.id },
    orderBy: { dayOfWeek: "asc" },
  });
  sendSuccess(res, slots);
});

export const putAvailability = asyncHandler(async (req, res) => {
  const slots = req.body.slots;
  const days = slots.map((slot) => slot.dayOfWeek);

  if (new Set(days).size !== days.length) {
    throw new AppError(400, "VALIDATION_ERROR");
  }

  for (const slot of slots) {
    if (slot.startTime >= slot.endTime) {
      throw new AppError(400, "VALIDATION_ERROR");
    }
  }

  await prisma.$transaction([
    prisma.availabilitySlot.deleteMany({ where: { specialistId: req.specialist.id } }),
    prisma.availabilitySlot.createMany({
      data: slots.map((slot) => ({
        specialistId: req.specialist.id,
        dayOfWeek: slot.dayOfWeek,
        startTime: slot.startTime,
        endTime: slot.endTime,
      })),
    }),
  ]);

  const updated = await prisma.availabilitySlot.findMany({
    where: { specialistId: req.specialist.id },
    orderBy: { dayOfWeek: "asc" },
  });
  sendSuccess(res, updated);
});
