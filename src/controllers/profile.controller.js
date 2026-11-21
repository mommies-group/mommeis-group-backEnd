import prisma from "../config/database.js";
import { withAvailabilityStatus } from "../utils/enums.js";
import { AppError, asyncHandler, sendSuccess } from "../utils/response.js";
import { specialistPublicSelect } from "../utils/select.js";

const PROFILE_FIELDS = [
  "fullName",
  "specialty",
  "licenseNumber",
  "phone",
  "bio",
  "email",
  "consultationFee",
  "sessionFee",
  "currency",
];
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

const assertValidSlot = (slot) => {
  if (!Number.isInteger(slot.dayOfWeek) || slot.dayOfWeek < 0 || slot.dayOfWeek > 6) {
    throw new AppError(400, "VALIDATION_ERROR");
  }
  if (!TIME_PATTERN.test(slot.startTime) || !TIME_PATTERN.test(slot.endTime)) {
    throw new AppError(400, "VALIDATION_ERROR");
  }
  if (slot.startTime >= slot.endTime) {
    throw new AppError(400, "VALIDATION_ERROR");
  }
};

const assertNoOverlap = (slots) => {
  const byDay = new Map();
  for (const slot of slots) {
    const list = byDay.get(slot.dayOfWeek) || [];
    if (
      list.some(
        (other) => slot.startTime < other.endTime && other.startTime < slot.endTime,
      )
    ) {
      throw new AppError(409, "CONFLICT");
    }
    list.push(slot);
    byDay.set(slot.dayOfWeek, list);
  }
};

const findOwnedSlot = (id, specialistId) =>
  prisma.availabilitySlot.findFirst({ where: { id, specialistId } });

export const getProfile = asyncHandler(async (req, res) => {
  sendSuccess(res, req.specialist);
});

export const updateProfile = asyncHandler(async (req, res) => {
  const data = {};
  for (const field of PROFILE_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(req.body, field)) {
      if (field === "email") {
        data[field] = req.body[field].toLowerCase().trim();
      } else if (field === "consultationFee" || field === "sessionFee") {
        const fee = Number(req.body[field]);
        if (!Number.isInteger(fee) || fee < 0) {
          throw new AppError(400, "VALIDATION_ERROR");
        }
        data[field] = fee;
      } else if (field === "currency") {
        if (typeof req.body[field] !== "string" || !req.body[field].trim()) {
          throw new AppError(400, "VALIDATION_ERROR");
        }
        data[field] = req.body[field].trim().toUpperCase();
      } else {
        data[field] = req.body[field];
      }
    }
  }

  if (Object.keys(data).length === 0) {
    throw new AppError(400, "VALIDATION_ERROR");
  }

  const specialist = await prisma.specialist.update({
    where: { id: req.specialist.id },
    data,
    select: specialistPublicSelect,
  });

  sendSuccess(res, specialist);
});

export const getPricing = asyncHandler(async (req, res) => {
  const specialist = await prisma.specialist.findUnique({
    where: { id: req.specialist.id },
    select: {
      consultationFee: true,
      sessionFee: true,
      currency: true,
    },
  });

  if (!specialist) throw new AppError(404, "NOT_FOUND");

  sendSuccess(res, specialist);
});

export const updatePricing = asyncHandler(async (req, res) => {
  const { consultationFee, sessionFee, currency } = req.body;
  const data = {};

  if (consultationFee !== undefined) {
    const fee = Number(consultationFee);
    if (!Number.isInteger(fee) || fee < 0) {
      throw new AppError(400, "VALIDATION_ERROR");
    }
    data.consultationFee = fee;
  }

  if (sessionFee !== undefined) {
    const fee = Number(sessionFee);
    if (!Number.isInteger(fee) || fee < 0) {
      throw new AppError(400, "VALIDATION_ERROR");
    }
    data.sessionFee = fee;
  }

  if (currency !== undefined) {
    if (typeof currency !== "string" || !currency.trim()) {
      throw new AppError(400, "VALIDATION_ERROR");
    }
    data.currency = currency.trim().toUpperCase();
  }

  if (Object.keys(data).length === 0) {
    throw new AppError(400, "VALIDATION_ERROR");
  }

  const updated = await prisma.specialist.update({
    where: { id: req.specialist.id },
    data,
    select: {
      consultationFee: true,
      sessionFee: true,
      currency: true,
    },
  });

  sendSuccess(res, updated);
});

export const getAvailability = asyncHandler(async (req, res) => {
  const slots = await prisma.availabilitySlot.findMany({
    where: { specialistId: req.specialist.id },
    orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
  });
  sendSuccess(res, slots.map(withAvailabilityStatus));
});

export const putAvailability = asyncHandler(async (req, res) => {
  const slots = req.body.slots;

  for (const slot of slots) assertValidSlot(slot);
  assertNoOverlap(slots);

  await prisma.$transaction([
    prisma.availabilitySlot.deleteMany({ where: { specialistId: req.specialist.id } }),
    prisma.availabilitySlot.createMany({
      data: slots.map((slot) => ({
        specialistId: req.specialist.id,
        dayOfWeek: slot.dayOfWeek,
        startTime: slot.startTime,
        endTime: slot.endTime,
        status: slot.status || "ACTIVE",
      })),
    }),
  ]);

  const updated = await prisma.availabilitySlot.findMany({
    where: { specialistId: req.specialist.id },
    orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
  });
  sendSuccess(res, updated.map(withAvailabilityStatus));
});

export const createAvailabilitySlot = asyncHandler(async (req, res) => {
  const startTime = req.body.startTime ?? req.body.start;
  const endTime = req.body.endTime ?? req.body.end;
  const slot = {
    dayOfWeek: req.body.dayOfWeek,
    startTime,
    endTime,
  };
  assertValidSlot(slot);

  const existing = await prisma.availabilitySlot.findMany({
    where: { specialistId: req.specialist.id },
    select: { dayOfWeek: true, startTime: true, endTime: true },
  });
  assertNoOverlap([...existing, slot]);

  const created = await prisma.availabilitySlot.create({
    data: {
      specialistId: req.specialist.id,
      dayOfWeek: slot.dayOfWeek,
      startTime: slot.startTime,
      endTime: slot.endTime,
      status: req.body.status || "ACTIVE",
      lockedUntil: req.body.lockedUntil ? new Date(req.body.lockedUntil) : null,
    },
  });

  sendSuccess(res, withAvailabilityStatus(created), 201);
});

export const updateAvailabilitySlot = asyncHandler(async (req, res) => {
  const slot = await findOwnedSlot(req.params.id, req.specialist.id);
  if (!slot) throw new AppError(404, "NOT_FOUND");

  const startTime = req.body.startTime ?? req.body.start ?? slot.startTime;
  const endTime = req.body.endTime ?? req.body.end ?? slot.endTime;
  const dayOfWeek = req.body.dayOfWeek ?? slot.dayOfWeek;
  const status = req.body.status ?? slot.status;

  const next = {
    dayOfWeek,
    startTime,
    endTime,
  };
  assertValidSlot(next);

  const existing = await prisma.availabilitySlot.findMany({
    where: { specialistId: req.specialist.id, id: { not: slot.id } },
    select: { dayOfWeek: true, startTime: true, endTime: true, status: true },
  });
  if (status === "ACTIVE") {
    const activeExisting = existing.filter((s) => s.status === "ACTIVE");
    assertNoOverlap([...activeExisting, next]);
  }

  const updated = await prisma.availabilitySlot.update({
    where: { id: slot.id },
    data: {
      dayOfWeek: next.dayOfWeek,
      startTime: next.startTime,
      endTime: next.endTime,
      ...(req.body.status !== undefined ? { status: req.body.status } : {}),
      ...(req.body.lockedUntil !== undefined
        ? { lockedUntil: req.body.lockedUntil ? new Date(req.body.lockedUntil) : null }
        : {}),
    },
  });

  sendSuccess(res, withAvailabilityStatus(updated));
});

export const deleteAvailabilitySlot = asyncHandler(async (req, res) => {
  const slot = await findOwnedSlot(req.params.id, req.specialist.id);
  if (!slot) throw new AppError(404, "NOT_FOUND");

  await prisma.availabilitySlot.delete({ where: { id: slot.id } });
  sendSuccess(res, { id: slot.id, deleted: true });
});
