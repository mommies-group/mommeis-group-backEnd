import prisma from "../config/database.js";
import { BOOKING_STATUS_ENUM } from "../utils/enums.js";
import { buildMeetingInfo, buildRoomName } from "../utils/jitsi.js";
import { AppError, asyncHandler, sendSuccess } from "../utils/response.js";

export const getMeetingInfo = asyncHandler(async (req, res) => {
  const booking = await prisma.booking.findFirst({
    where: { id: req.params.id, specialistId: req.specialist.id },
    include: { child: { select: { parentId: true } } },
  });
  if (!booking) throw new AppError(404, "NOT_FOUND");

  const consent = await prisma.consent.findUnique({
    where: {
      childId_specialistId: {
        childId: booking.childId,
        specialistId: req.specialist.id,
      },
    },
    select: { isActive: true },
  });

  if (!consent?.isActive) throw new AppError(403, "CONSENT_REQUIRED");

  if (booking.status !== "CONFIRMED" || booking.parentId !== booking.child.parentId) {
    throw new AppError(403, "NO_ELIGIBLE_APPOINTMENT");
  }

  const roomName = buildRoomName(booking.id);
  if (booking.jitsiRoom !== roomName) {
    await prisma.booking.update({
      where: { id: booking.id },
      data: { jitsiRoom: roomName },
    });
  }

  const meeting = buildMeetingInfo({
    booking: { ...booking, id: booking.id, jitsiRoom: roomName },
    specialist: req.specialist,
  });

  sendSuccess(res, {
    bookingId: booking.id,
    status: booking.status,
    statusEnum: BOOKING_STATUS_ENUM,
    ...meeting,
  });
});
