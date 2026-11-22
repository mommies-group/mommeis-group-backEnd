import prisma from "../config/database.js";
import { ACTIVE_BOOKING_STATUSES } from "../utils/enums.js";
import { AppError } from "../utils/response.js";
import { parseDateOnly, toDateOnly } from "../utils/mother.js";

const DEFAULT_DURATION = 30;
const MAX_RANGE_DAYS = 62;
const DAY_MS = 24 * 60 * 60 * 1000;
const ALLOWED_DURATIONS = [15, 20, 30, 45, 60, 90, 120];

const pad = (value) => String(value).padStart(2, "0");

const timeToMinutes = (value) => {
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
};

const startOfDay = (date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate());

const addDays = (date, days) => {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
};

const overlaps = (aStart, aEnd, bStart, bEnd) =>
  aStart.getTime() < bEnd.getTime() && bStart.getTime() < aEnd.getTime();

const bookingEnd = (booking) =>
  new Date(
    new Date(booking.scheduledAt).getTime() +
      (booking.durationMinutes || DEFAULT_DURATION) * 60 * 1000,
  );

export const normalizeDuration = (value) => {
  if (value === undefined || value === null || value === "") return DEFAULT_DURATION;
  const duration = Number(value);
  if (!Number.isInteger(duration) || !ALLOWED_DURATIONS.includes(duration)) {
    throw new AppError(400, "VALIDATION_ERROR");
  }
  return duration;
};

export const listAvailableSlots = async ({
  specialistId,
  from,
  to,
  durationMinutes = DEFAULT_DURATION,
  db = prisma,
}) => {
  const duration = normalizeDuration(durationMinutes);
  const today = startOfDay(new Date());
  const startDate = parseDateOnly(from, today);
  const endDate = parseDateOnly(to, addDays(startDate, 14));

  if (startDate > endDate) throw new AppError(400, "VALIDATION_ERROR");
  if ((endDate.getTime() - startDate.getTime()) / DAY_MS > MAX_RANGE_DAYS) {
    throw new AppError(400, "DATE_RANGE_TOO_LARGE");
  }

  const [availability, bookings] = await Promise.all([
    db.availabilitySlot.findMany({
      where: { specialistId, status: "ACTIVE" },
      orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
    }),
    db.booking.findMany({
      where: {
        specialistId,
        status: { in: ACTIVE_BOOKING_STATUSES },
        scheduledAt: { gte: startDate, lte: addDays(endDate, 1) },
      },
      select: { scheduledAt: true, durationMinutes: true },
    }),
  ]);

  const now = new Date();
  const windowsByDay = new Map();

  for (const slot of availability) {
    if (slot.lockedUntil && new Date(slot.lockedUntil) > now) continue;
    const list = windowsByDay.get(slot.dayOfWeek) || [];
    list.push(slot);
    windowsByDay.set(slot.dayOfWeek, list);
  }

  const busy = bookings
    .filter((booking) => booking.scheduledAt)
    .map((booking) => ({
      start: new Date(booking.scheduledAt),
      end: bookingEnd(booking),
    }));

  const slots = [];

  for (
    let date = new Date(startDate);
    date.getTime() <= endDate.getTime();
    date = addDays(date, 1)
  ) {
    const windows = windowsByDay.get(date.getDay()) || [];

    for (const window of windows) {
      const windowStart = timeToMinutes(window.startTime);
      const windowEnd = timeToMinutes(window.endTime);

      for (
        let minute = windowStart;
        minute + duration <= windowEnd;
        minute += duration
      ) {
        const start = new Date(
          date.getFullYear(),
          date.getMonth(),
          date.getDate(),
          Math.floor(minute / 60),
          minute % 60,
        );

        if (start <= now) continue;

        const end = new Date(start.getTime() + duration * 60 * 1000);
        if (busy.some((item) => overlaps(start, end, item.start, item.end))) {
          continue;
        }

        slots.push({
          id: start.toISOString(),
          startAt: start,
          endAt: end,
          durationMinutes: duration,
        });
      }
    }
  }

  return {
    from: toDateOnly(startDate),
    to: toDateOnly(endDate),
    durationMinutes: duration,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    slots,
  };
};

export const assertSlotIsBookable = async ({
  db = prisma,
  specialistId,
  childId,
  scheduledAt,
  durationMinutes = DEFAULT_DURATION,
  excludeBookingId,
  // Mother bookings must respect the availability windows. A specialist
  // scheduling treatment-plan sessions may pick any time; only real
  // booking conflicts are rejected for that flow.
  enforceAvailability = true,
}) => {
  if (!(scheduledAt instanceof Date) || Number.isNaN(scheduledAt.getTime())) {
    throw new AppError(400, "VALIDATION_ERROR");
  }
  if (scheduledAt <= new Date()) throw new AppError(409, "SLOT_IN_PAST");

  const duration = normalizeDuration(durationMinutes);
  const end = new Date(scheduledAt.getTime() + duration * 60 * 1000);

  if (enforceAvailability) {
    const dayOfWeek = scheduledAt.getDay();
    const startTime = `${pad(scheduledAt.getHours())}:${pad(scheduledAt.getMinutes())}`;
    const endTime = `${pad(end.getHours())}:${pad(end.getMinutes())}`;
    const now = new Date();

    const windows = await db.availabilitySlot.findMany({
      where: { specialistId, dayOfWeek, status: "ACTIVE" },
      select: { startTime: true, endTime: true, lockedUntil: true },
    });

    const fitsAvailability = windows.some(
      (window) =>
        (!window.lockedUntil || new Date(window.lockedUntil) <= now) &&
        startTime >= window.startTime &&
        endTime <= window.endTime,
    );

    if (!fitsAvailability) throw new AppError(409, "OUTSIDE_AVAILABILITY");
  }

  const windowStart = new Date(scheduledAt.getTime() - 2 * 60 * 60 * 1000);
  const windowEnd = new Date(end.getTime() + 2 * 60 * 60 * 1000);

  const conflicts = await db.booking.findMany({
    where: {
      status: { in: ACTIVE_BOOKING_STATUSES },
      ...(excludeBookingId ? { id: { not: excludeBookingId } } : {}),
      OR: [
        {
          specialistId,
          scheduledAt: { gte: windowStart, lte: windowEnd },
        },
        {
          childId,
          scheduledAt: { gte: windowStart, lte: windowEnd },
        },
      ],
    },
    select: {
      id: true,
      specialistId: true,
      childId: true,
      scheduledAt: true,
      durationMinutes: true,
    },
  });

  for (const conflict of conflicts) {
    const conflictStart = new Date(conflict.scheduledAt);
    const conflictEnd = bookingEnd(conflict);

    if (!overlaps(scheduledAt, end, conflictStart, conflictEnd)) continue;

    if (conflict.specialistId === specialistId) {
      throw new AppError(409, "BOOKING_CONFLICT");
    }
    if (conflict.childId === childId) {
      throw new AppError(409, "CHILD_BOOKING_CONFLICT");
    }
  }

  return true;
};
