import { Prisma } from "../config/database.js";
import prisma from "../config/database.js";
import { assertSlotIsBookable } from "./slots.service.js";
import { childSummarySelect, specialistDirectorySelect } from "../utils/mother.js";
import { AppError } from "../utils/response.js";

export const appointmentInclude = {
  specialist: { select: specialistDirectorySelect },
  child: { select: childSummarySelect },
  proposals: {
    select: {
      id: true,
      proposedAt: true,
      note: true,
      status: true,
      createdAt: true,
    },
    orderBy: { createdAt: "desc" },
  },
};

export const createAppointment = async ({
  motherId,
  childId,
  specialistId,
  scheduledAt,
  durationMinutes,
  consultationType,
  reason,
  meetingUrl,
  priceSnapshot,
  currency,
}) => {
  try {
    return await prisma.$transaction(
      async (tx) => {
        // Serialize attempts for the same specialist/time so two mothers cannot
        // pass the availability check and create overlapping appointments.
        const lockKey = `${specialistId}:${scheduledAt.toISOString()}`;
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey})::bigint)`;

        await assertSlotIsBookable({
          db: tx,
          specialistId,
          childId,
          scheduledAt,
          durationMinutes,
        });

        return tx.booking.create({
          data: {
            specialistId,
            childId,
            parentId: motherId,
            scheduledAt,
            durationMinutes,
            consultationType,
            meetingUrl: meetingUrl || null,
            reason: reason?.trim() || null,
            status: "PENDING",
            priceSnapshot: priceSnapshot !== undefined ? priceSnapshot : null,
            currency: currency || "EGP",
          },
          include: appointmentInclude,
        });
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        timeout: 15000,
      },
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2034"
    ) {
      throw new AppError(409, "BOOKING_CONFLICT");
    }
    throw error;
  }
};
