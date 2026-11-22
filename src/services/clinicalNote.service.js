import { withNoteStatuses } from "../utils/enums.js";
import { AppError } from "../utils/response.js";
import { listClinicalNoteActivities } from "./activity.service.js";

export const ELIGIBLE_NOTE_BOOKING_STATUSES = ["CONFIRMED", "COMPLETED"];

export const resolveClinicalNoteReferences = async (
  client,
  {
    specialistId,
    childId,
    bookingId,
    treatmentPlanSessionId,
    autoSelectBooking = true,
  },
) => {
  const bookingProvided =
    bookingId !== undefined && bookingId !== null && bookingId !== "";
  const sessionId = treatmentPlanSessionId || null;
  let resolvedBookingId = bookingProvided ? bookingId : null;

  if (sessionId) {
    const session = await client.treatmentPlanSession.findFirst({
      where: {
        id: sessionId,
        childId,
        specialistId,
      },
      include: { booking: { select: { id: true } } },
    });
    if (!session) throw new AppError(404, "NOT_FOUND");
    if (!resolvedBookingId && !bookingProvided && session.booking?.id) {
      resolvedBookingId = session.booking.id;
    }
  }

  if (resolvedBookingId) {
    const booking = await client.booking.findFirst({
      where: {
        id: resolvedBookingId,
        childId,
        specialistId,
        status: { in: ELIGIBLE_NOTE_BOOKING_STATUSES },
      },
      select: { id: true },
    });
    if (!booking) throw new AppError(403, "NO_ELIGIBLE_APPOINTMENT");
  } else if (!sessionId && autoSelectBooking && !bookingProvided) {
    const booking = await client.booking.findFirst({
      where: {
        childId,
        specialistId,
        status: { in: ELIGIBLE_NOTE_BOOKING_STATUSES },
      },
      select: { id: true },
      orderBy: { scheduledAt: "desc" },
    });
    resolvedBookingId = booking?.id || null;
  }

  return {
    bookingId: resolvedBookingId,
    treatmentPlanSessionId: sessionId,
  };
};

export const serializeClinicalNote = async (
  client,
  noteId,
  { includeRemovedActivities = false } = {},
) => {
  const note = await client.clinicalNote.findUnique({
    where: { id: noteId },
    include: { booking: true },
  });
  if (!note) throw new AppError(404, "NOT_FOUND");

  const activities = await listClinicalNoteActivities(client, noteId, {
    includeRemoved: includeRemovedActivities,
  });

  return withNoteStatuses({ ...note, activities });
};
