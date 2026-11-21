import prisma from "../config/database.js";
import {
  appointmentInclude,
  createAppointment,
} from "../services/appointment.service.js";
import { normalizeDuration } from "../services/slots.service.js";
import {
  ACTIVE_BOOKING_STATUSES,
  HISTORY_BOOKING_STATUSES,
  withBookingStatus,
  withChildProfile,
} from "../utils/enums.js";
import {
  paginationMeta,
  parseDateTime,
  parsePagination,
  requireOwnedChild,
  specialistDirectorySelect,
} from "../utils/mother.js";
import { AppError, asyncHandler, sendSuccess } from "../utils/response.js";

const CANCELLABLE_STATUSES = ["PENDING", "CONFIRMED", "RESCHEDULE_PENDING"];

const serializeAppointment = (booking) => {
  const result = withBookingStatus(booking);
  if (result.child) result.child = withChildProfile(result.child);
  return result;
};

const findAppointment = (id, motherId) =>
  prisma.booking.findFirst({
    where: { id, parentId: motherId },
    include: appointmentInclude,
  });

export const bookAppointment = asyncHandler(async (req, res) => {
  const child = await requireOwnedChild(req.mother.id, req.body.childId);

  const specialist = await prisma.specialist.findUnique({
    where: { id: req.body.specialistId },
    select: specialistDirectorySelect,
  });
  if (!specialist) throw new AppError(404, "NOT_FOUND");

  const booking = await createAppointment({
    motherId: req.mother.id,
    childId: child.id,
    specialistId: specialist.id,
    scheduledAt: parseDateTime(req.body.scheduledAt),
    durationMinutes: normalizeDuration(req.body.durationMinutes),
    consultationType: req.body.consultationType || "ONLINE",
    reason: req.body.reason,
    meetingUrl: req.body.meetingUrl,
    priceSnapshot: specialist.consultationFee,
    currency: specialist.currency || "EGP",
  });

  sendSuccess(res, serializeAppointment(booking), 201);
});

export const listUpcomingAppointments = asyncHandler(async (req, res) => {
  const appointments = await prisma.booking.findMany({
    where: {
      parentId: req.mother.id,
      status: { in: ACTIVE_BOOKING_STATUSES },
      scheduledAt: { gte: new Date() },
    },
    include: appointmentInclude,
    orderBy: { scheduledAt: "asc" },
  });

  sendSuccess(res, appointments.map(serializeAppointment));
});

export const listAppointmentHistory = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const now = new Date();

  const where = {
    parentId: req.mother.id,
    OR: [
      { status: { in: HISTORY_BOOKING_STATUSES } },
      { scheduledAt: { lt: now } },
    ],
  };

  const [total, appointments] = await Promise.all([
    prisma.booking.count({ where }),
    prisma.booking.findMany({
      where,
      include: appointmentInclude,
      orderBy: [
        { scheduledAt: { sort: "desc", nulls: "last" } },
        { requestedAt: "desc" },
      ],
      skip,
      take: limit,
    }),
  ]);

  sendSuccess(res, {
    items: appointments.map(serializeAppointment),
    pagination: paginationMeta(total, page, limit),
  });
});

export const getAppointment = asyncHandler(async (req, res) => {
  const appointment = await findAppointment(req.params.id, req.mother.id);
  if (!appointment) throw new AppError(404, "NOT_FOUND");
  sendSuccess(res, serializeAppointment(appointment));
});

export const cancelAppointment = asyncHandler(async (req, res) => {
  const appointment = await findAppointment(req.params.id, req.mother.id);
  if (!appointment) throw new AppError(404, "NOT_FOUND");

  if (!CANCELLABLE_STATUSES.includes(appointment.status)) {
    throw new AppError(409, "INVALID_BOOKING_STATE");
  }

  await prisma.$transaction([
    prisma.booking.update({
      where: { id: appointment.id },
      data: {
        status: "CANCELLED",
        cancelledAt: new Date(),
        cancellationReason: req.body.reason?.trim() || null,
      },
    }),
    prisma.bookingProposal.updateMany({
      where: { bookingId: appointment.id, status: "PENDING" },
      data: { status: "DECLINED" },
    }),
  ]);

  const updated = await findAppointment(appointment.id, req.mother.id);
  sendSuccess(res, serializeAppointment(updated));
});
