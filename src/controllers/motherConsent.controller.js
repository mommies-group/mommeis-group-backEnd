import prisma from "../config/database.js";
import { requireOwnedChild, specialistDirectorySelect } from "../utils/mother.js";
import { AppError, asyncHandler, sendSuccess } from "../utils/response.js";

const consentInclude = {
  specialist: { select: specialistDirectorySelect },
};

export const grantConsent = asyncHandler(async (req, res) => {
  const child = await requireOwnedChild(req.mother.id, req.params.childId);

  const specialist = await prisma.specialist.findUnique({
    where: { id: req.body.specialistId },
    select: { id: true },
  });
  if (!specialist) throw new AppError(404, "NOT_FOUND");

  const existing = await prisma.consent.findUnique({
    where: {
      childId_specialistId: {
        childId: child.id,
        specialistId: specialist.id,
      },
    },
  });

  if (existing?.isActive) throw new AppError(409, "CONSENT_ALREADY_ACTIVE");

  const consent = existing
    ? await prisma.consent.update({
        where: { id: existing.id },
        data: { isActive: true, revokedAt: null },
        include: consentInclude,
      })
    : await prisma.consent.create({
        data: {
          childId: child.id,
          specialistId: specialist.id,
          isActive: true,
        },
        include: consentInclude,
      });

  sendSuccess(res, consent, existing ? 200 : 201);
});

export const listConsents = asyncHandler(async (req, res) => {
  const child = await requireOwnedChild(req.mother.id, req.params.childId);

  const consents = await prisma.consent.findMany({
    where: { childId: child.id },
    include: consentInclude,
    orderBy: { createdAt: "desc" },
  });

  sendSuccess(res, consents);
});

export const revokeConsent = asyncHandler(async (req, res) => {
  const child = await requireOwnedChild(req.mother.id, req.params.childId);

  const consent = await prisma.consent.findFirst({
    where: { id: req.params.consentId, childId: child.id },
    include: consentInclude,
  });
  if (!consent) throw new AppError(404, "NOT_FOUND");

  if (!consent.isActive) {
    sendSuccess(res, consent);
    return;
  }

  const revoked = await prisma.consent.update({
    where: { id: consent.id },
    data: { isActive: false, revokedAt: new Date() },
    include: consentInclude,
  });

  sendSuccess(res, revoked);
});
