import prisma from "../config/database.js";
import {
  ACTIVE_BOOKING_STATUSES,
  BOOKING_STATUS_ENUM,
  withBookingStatus,
} from "../utils/enums.js";
import { AppError, asyncHandler, sendSuccess } from "../utils/response.js";

const BOOKING_STATUSES = BOOKING_STATUS_ENUM;

const SESSION_MINUTES = 30;

const bookingInclude = {
  child: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      dateOfBirth: true,
      gender: true,
      photoUrl: true,
      parentId: true,
    },
  },
  parent: { select: { id: true, fullName: true, email: true } },
  proposals: { orderBy: { createdAt: "desc" } },
};

const findBooking = (id, specialistId) =>
  prisma.booking.findFirst({
    where: { id, specialistId },
    include: bookingInclude,
  });

const assertBookingIntegrity = (booking) => {
  if (booking.parentId !== booking.child.parentId) {
    throw new AppError(409, "INVALID_BOOKING_REFERENCE");
  }
};

const assertCanTransition = (booking) => {
  if (!["PENDING", "RESCHEDULE_PENDING"].includes(booking.status)) {
    throw new AppError(409, "INVALID_BOOKING_STATE");
  }
};

const assertNoDoubleBooking = async (specialistId, scheduledAt, excludeBookingId) => {
  if (!scheduledAt) return;

  const windowMs = SESSION_MINUTES * 60 * 1000;
  const conflicting = await prisma.booking.findFirst({
    where: {
      specialistId,
      id: { not: excludeBookingId },
      status: { in: ACTIVE_BOOKING_STATUSES },
      scheduledAt: {
        gte: new Date(scheduledAt.getTime() - windowMs),
        lte: new Date(scheduledAt.getTime() + windowMs),
      },
    },
    select: { id: true },
  });

  if (conflicting) throw new AppError(409, "BOOKING_CONFLICT");

  const dayOfWeek = scheduledAt.getDay();
  const time = `${String(scheduledAt.getHours()).padStart(2, "0")}:${String(
    scheduledAt.getMinutes(),
  ).padStart(2, "0")}`;

  const slots = await prisma.availabilitySlot.findMany({
    where: { specialistId, dayOfWeek, status: "ACTIVE" },
    select: { startTime: true, endTime: true },
  });

  if (slots.length > 0 && !slots.some((slot) => time >= slot.startTime && time < slot.endTime)) {
    throw new AppError(409, "OUTSIDE_AVAILABILITY");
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

  sendSuccess(res, bookings.map(withBookingStatus));
});

export const getBooking = asyncHandler(async (req, res) => {
  const booking = await findBooking(req.params.id, req.specialist.id);
  if (!booking) throw new AppError(404, "NOT_FOUND");
  sendSuccess(res, withBookingStatus(booking));
});

export const approveBooking = asyncHandler(async (req, res) => {
  const booking = await findBooking(req.params.id, req.specialist.id);
  if (!booking) throw new AppError(404, "NOT_FOUND");
  assertBookingIntegrity(booking);
  assertCanTransition(booking);
  await assertNoDoubleBooking(req.specialist.id, booking.scheduledAt, booking.id);

  const operations = [
    prisma.booking.update({
      where: { id: booking.id },
      data: { status: "CONFIRMED", rejectionReason: null },
    }),
  ];

  if (booking.status === "RESCHEDULE_PENDING") {
    operations.push(
      prisma.bookingProposal.updateMany({
        where: { bookingId: booking.id, status: "PENDING" },
        data: { status: "ACCEPTED" },
      }),
    );
  }

  await prisma.$transaction(operations);

  sendSuccess(res, withBookingStatus(await findBooking(booking.id, req.specialist.id)));
});

export const rejectBooking = asyncHandler(async (req, res) => {
  const booking = await findBooking(req.params.id, req.specialist.id);
  if (!booking) throw new AppError(404, "NOT_FOUND");
  assertBookingIntegrity(booking);
  assertCanTransition(booking);

  await prisma.booking.update({
    where: { id: booking.id },
    data: {
      status: "REJECTED",
      rejectionReason: req.body.reason.trim(),
    },
  });

  sendSuccess(res, withBookingStatus(await findBooking(booking.id, req.specialist.id)));
});

export const proposeTime = asyncHandler(async (req, res) => {
  const proposedAt = new Date(req.body.proposedAt);
  if (Number.isNaN(proposedAt.getTime())) {
    throw new AppError(400, "VALIDATION_ERROR");
  }

  const booking = await findBooking(req.params.id, req.specialist.id);
  if (!booking) throw new AppError(404, "NOT_FOUND");
  assertBookingIntegrity(booking);

  if (!["PENDING", "CONFIRMED", "RESCHEDULE_PENDING"].includes(booking.status)) {
    throw new AppError(409, "INVALID_BOOKING_STATE");
  }

  await assertNoDoubleBooking(req.specialist.id, proposedAt, booking.id);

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

  sendSuccess(res, withBookingStatus(await findBooking(booking.id, req.specialist.id)));
});

export const completeBooking = asyncHandler(async (req, res) => {
  const booking = await findBooking(req.params.id, req.specialist.id);
  if (!booking) throw new AppError(404, "NOT_FOUND");
  assertBookingIntegrity(booking);

  if (booking.status !== "CONFIRMED") {
    throw new AppError(409, "INVALID_BOOKING_STATE");
  }

  const now = new Date();
  const note = req.body.note?.trim() || null;

  await prisma.$transaction(async (tx) => {
    await tx.booking.update({
      where: { id: booking.id },
      data: {
        status: "COMPLETED",
        completedAt: now,
        completionNote: note,
      },
    });

    if (booking.treatmentPlanSessionId) {
      await tx.treatmentPlanSession.update({
        where: { id: booking.treatmentPlanSessionId },
        data: {
          status: "COMPLETED",
          completedAt: now,
          completionNote: note,
        },
      });

      if (booking.treatmentPlanId) {
        const remaining = await tx.treatmentPlanSession.count({
          where: {
            treatmentPlanId: booking.treatmentPlanId,
            status: { not: "COMPLETED" },
          },
        });

        if (remaining === 0) {
          await tx.treatmentPlan.update({
            where: { id: booking.treatmentPlanId },
            data: {
              status: "COMPLETED",
              completedAt: now,
              revisionHistory: {
                create: {
                  action: "PLAN_COMPLETED",
                  fromStatus: "ACTIVE",
                  toStatus: "COMPLETED",
                  actorRole: "SPECIALIST",
                  actorId: req.specialist.id,
                  note: "All planned sessions completed via appointment completion",
                },
              },
            },
          });
        }
      }
    }
  });

  sendSuccess(res, withBookingStatus(await findBooking(booking.id, req.specialist.id)));
});

export const noShowBooking = asyncHandler(async (req, res) => {
  const booking = await findBooking(req.params.id, req.specialist.id);
  if (!booking) throw new AppError(404, "NOT_FOUND");
  assertBookingIntegrity(booking);

  if (!["CONFIRMED", "RESCHEDULE_PENDING"].includes(booking.status)) {
    throw new AppError(409, "INVALID_BOOKING_STATE");
  }

  const note = req.body.note?.trim() || null;

  await prisma.$transaction(async (tx) => {
    await tx.booking.update({
      where: { id: booking.id },
      data: {
        status: "NO_SHOW",
        completionNote: note,
      },
    });

    if (booking.treatmentPlanSessionId) {
      await tx.treatmentPlanSession.update({
        where: { id: booking.treatmentPlanSessionId },
        data: {
          status: "NO_SHOW",
          completionNote: note,
        },
      });
    }
  });

  sendSuccess(res, withBookingStatus(await findBooking(booking.id, req.specialist.id)));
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
      status: { notIn: ["REJECTED", "CANCELLED", "NO_SHOW"] },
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
      statusEnum: BOOKING_STATUS_ENUM,
      scheduledAt: booking.scheduledAt,
      child: booking.child,
    })),
  });
});
