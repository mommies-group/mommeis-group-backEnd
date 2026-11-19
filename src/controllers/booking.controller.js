import prisma from "../config/database.js";
import { AppError, asyncHandler, sendSuccess } from "../utils/response.js";

const BOOKING_STATUSES = [
  "PENDING",
  "CONFIRMED",
  "REJECTED",
  "RESCHEDULE_PENDING",
  "COMPLETED",
];

const bookingInclude = {
  child: {
    select: { id: true, firstName: true, lastName: true, dateOfBirth: true },
  },
  parent: { select: { id: true, fullName: true, email: true } },
  proposals: { orderBy: { createdAt: "desc" } },
};

const findBooking = (id, specialistId) =>
  prisma.booking.findFirst({
    where: { id, specialistId },
    include: bookingInclude,
  });

const assertCanTransition = (booking) => {
  if (!["PENDING", "RESCHEDULE_PENDING"].includes(booking.status)) {
    throw new AppError(409, "INVALID_BOOKING_STATE");
  }
};

const parseDateBoundary = (value, isEnd) => {
  if (typeof value !== "string" || !value.trim()) return null;
  const date = new Date(
    /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? `${value}T${isEnd ? "23:59:59.999" : "00:00:00.000"}Z`
      : value,
  );
  if (Number.isNaN(date.getTime())) {
    throw new AppError(400, "VALIDATION_ERROR");
  }
  return date;
};

export const listBookings = asyncHandler(async (req, res) => {
  const { status } = req.query;

  if (status && !BOOKING_STATUSES.includes(status)) {
    throw new AppError(400, "VALIDATION_ERROR");
  }

  const bookings = await prisma.booking.findMany({
    where: {
      specialistId: req.specialist.id,
      ...(status ? { status } : {}),
    },
    include: bookingInclude,
    orderBy: { requestedAt: "desc" },
  });

  sendSuccess(res, bookings);
});

export const getBooking = asyncHandler(async (req, res) => {
  const booking = await findBooking(req.params.id, req.specialist.id);
  if (!booking) throw new AppError(404, "NOT_FOUND");
  sendSuccess(res, booking);
});

export const approveBooking = asyncHandler(async (req, res) => {
  const booking = await findBooking(req.params.id, req.specialist.id);
  if (!booking) throw new AppError(404, "NOT_FOUND");
  assertCanTransition(booking);

  await prisma.booking.update({
    where: { id: booking.id },
    data: { status: "CONFIRMED", rejectionReason: null },
  });

  sendSuccess(res, await findBooking(booking.id, req.specialist.id));
});

export const rejectBooking = asyncHandler(async (req, res) => {
  const booking = await findBooking(req.params.id, req.specialist.id);
  if (!booking) throw new AppError(404, "NOT_FOUND");
  assertCanTransition(booking);

  await prisma.booking.update({
    where: { id: booking.id },
    data: {
      status: "REJECTED",
      rejectionReason: req.body.reason.trim(),
    },
  });

  sendSuccess(res, await findBooking(booking.id, req.specialist.id));
});

export const proposeTime = asyncHandler(async (req, res) => {
  const proposedAt = new Date(req.body.proposedAt);
  if (Number.isNaN(proposedAt.getTime())) {
    throw new AppError(400, "VALIDATION_ERROR");
  }

  const booking = await findBooking(req.params.id, req.specialist.id);
  if (!booking) throw new AppError(404, "NOT_FOUND");

  if (!["PENDING", "CONFIRMED", "RESCHEDULE_PENDING"].includes(booking.status)) {
    throw new AppError(409, "INVALID_BOOKING_STATE");
  }

  await prisma.$transaction([
    prisma.booking.update({
      where: { id: booking.id },
      data: { status: "RESCHEDULE_PENDING", scheduledAt: proposedAt },
    }),
    prisma.bookingProposal.create({
      data: {
        bookingId: booking.id,
        proposedAt,
        note: req.body.note?.trim() || null,
        status: "PENDING",
      },
    }),
  ]);

  sendSuccess(res, await findBooking(booking.id, req.specialist.id));
});

export const getCalendar = asyncHandler(async (req, res) => {
  const now = new Date();
  const from =
    parseDateBoundary(req.query.from, false) ||
    new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const to =
    parseDateBoundary(req.query.to, true) ||
    new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59, 999));

  if (from > to) throw new AppError(400, "VALIDATION_ERROR");

  const bookings = await prisma.booking.findMany({
    where: {
      specialistId: req.specialist.id,
      scheduledAt: { gte: from, lte: to },
      status: { not: "REJECTED" },
    },
    include: {
      child: { select: { id: true, firstName: true, lastName: true } },
    },
    orderBy: { scheduledAt: "asc" },
  });

  sendSuccess(res, {
    from: from.toISOString(),
    to: to.toISOString(),
    events: bookings.map((booking) => ({
      id: booking.id,
      status: booking.status,
      scheduledAt: booking.scheduledAt,
      child: booking.child,
    })),
  });
});
