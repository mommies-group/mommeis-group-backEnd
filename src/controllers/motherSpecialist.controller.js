import prisma from "../config/database.js";
import {
  paginationMeta,
  parsePagination,
  specialistDirectorySelect,
} from "../utils/mother.js";
import { listAvailableSlots, normalizeDuration } from "../services/slots.service.js";
import { VERIFICATION_STATUS_ENUM } from "../utils/enums.js";
import { AppError, asyncHandler, sendSuccess } from "../utils/response.js";

const withVerificationEnum = (specialist) => ({
  ...specialist,
  verificationStatusEnum: VERIFICATION_STATUS_ENUM,
});

export const listSpecialists = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const and = [];

  if (req.query.specialty) {
    and.push({
      OR: [
        { specialty: { contains: req.query.specialty, mode: "insensitive" } },
        { specialties: { has: req.query.specialty } },
      ],
    });
  }

  if (req.query.search) {
    and.push({
      OR: [
        { fullName: { contains: req.query.search, mode: "insensitive" } },
        { bio: { contains: req.query.search, mode: "insensitive" } },
      ],
    });
  }

  if (req.query.verificationStatus) {
    if (!VERIFICATION_STATUS_ENUM.includes(req.query.verificationStatus)) {
      throw new AppError(400, "VALIDATION_ERROR");
    }
    and.push({ verificationStatus: req.query.verificationStatus });
  }

  const where = and.length ? { AND: and } : {};

  const [total, items] = await Promise.all([
    prisma.specialist.count({ where }),
    prisma.specialist.findMany({
      where,
      select: specialistDirectorySelect,
      orderBy: [{ verificationStatus: "asc" }, { fullName: "asc" }],
      skip,
      take: limit,
    }),
  ]);

  sendSuccess(res, {
    items: items.map(withVerificationEnum),
    pagination: paginationMeta(total, page, limit),
  });
});

export const getSpecialist = asyncHandler(async (req, res) => {
  const specialist = await prisma.specialist.findUnique({
    where: { id: req.params.specialistId },
    select: {
      ...specialistDirectorySelect,
      availability: {
        select: {
          id: true,
          dayOfWeek: true,
          startTime: true,
          endTime: true,
          status: true,
          lockedUntil: true,
        },
        orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
      },
    },
  });

  if (!specialist) throw new AppError(404, "NOT_FOUND");

  sendSuccess(res, {
    ...withVerificationEnum(specialist),
    availability: specialist.availability.map((slot) => ({
      ...slot,
      statusEnum: ["ACTIVE", "INACTIVE"],
    })),
  });
});

export const getSpecialistSlots = asyncHandler(async (req, res) => {
  const specialist = await prisma.specialist.findUnique({
    where: { id: req.params.specialistId },
    select: specialistDirectorySelect,
  });
  if (!specialist) throw new AppError(404, "NOT_FOUND");

  const durationMinutes = normalizeDuration(req.query.durationMinutes);
  const result = await listAvailableSlots({
    specialistId: specialist.id,
    from: req.query.from,
    to: req.query.to,
    durationMinutes,
  });

  sendSuccess(res, {
    specialist: withVerificationEnum(specialist),
    ...result,
  });
});
