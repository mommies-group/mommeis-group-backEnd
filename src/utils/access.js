import prisma from "../config/database.js";
import { AppError } from "./response.js";

const ELIGIBLE_STATUSES = ["CONFIRMED", "COMPLETED"];

// A patient is visible only with active parental consent AND an eligible appointment.
export async function getAuthorizedChildIds(specialistId) {
  const [consents, appointments] = await Promise.all([
    prisma.consent.findMany({
      where: { specialistId, isActive: true },
      select: { childId: true },
    }),
    prisma.booking.findMany({
      where: { specialistId, status: { in: ELIGIBLE_STATUSES } },
      select: { childId: true },
      distinct: ["childId"],
    }),
  ]);

  const eligibleChildIds = new Set(appointments.map((item) => item.childId));
  return consents
    .map((item) => item.childId)
    .filter((childId) => eligibleChildIds.has(childId));
}

export async function requirePatientAccess(specialistId, childId) {
  const [consent, appointment] = await Promise.all([
    prisma.consent.findUnique({
      where: { childId_specialistId: { childId, specialistId } },
    }),
    prisma.booking.findFirst({
      where: { childId, specialistId, status: { in: ELIGIBLE_STATUSES } },
      select: { id: true },
    }),
  ]);

  if (!consent?.isActive) {
    throw new AppError(403, "CONSENT_REQUIRED");
  }

  if (!appointment) {
    throw new AppError(403, "NO_ELIGIBLE_APPOINTMENT");
  }

  return prisma.child.findUnique({
    where: { id: childId },
    include: {
      parent: { select: { id: true, fullName: true, email: true, phone: true } },
    },
  });
}
