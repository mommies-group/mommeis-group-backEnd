import prisma from "../config/database.js";
import { getAuthorizedChildIds, requirePatientAccess } from "../utils/access.js";
import { AppError, asyncHandler, sendSuccess } from "../utils/response.js";

export const listPatients = asyncHandler(async (req, res) => {
  const authorizedChildIds = await getAuthorizedChildIds(req.specialist.id);

  const children = await prisma.child.findMany({
    where: { id: { in: authorizedChildIds } },
    include: { parent: { select: { id: true, fullName: true, email: true } } },
    orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
  });

  sendSuccess(res, children);
});

export const getPatient = asyncHandler(async (req, res) => {
  const child = await requirePatientAccess(req.specialist.id, req.params.childId);
  if (!child) throw new AppError(404, "NOT_FOUND");
  sendSuccess(res, child);
});

export const getClinicalRecord = asyncHandler(async (req, res) => {
  const child = await requirePatientAccess(req.specialist.id, req.params.childId);
  if (!child) throw new AppError(404, "NOT_FOUND");

  const [milestones, observations, assessments, triageRecords, notes] =
    await Promise.all([
      prisma.milestone.findMany({
        where: { childId: child.id },
        orderBy: { achievedAt: "asc" },
      }),
      prisma.motherObservation.findMany({
        where: { childId: child.id },
        orderBy: { observedAt: "desc" },
      }),
      prisma.assessmentScore.findMany({
        where: { childId: child.id },
        orderBy: { playedAt: "desc" },
      }),
      prisma.triageRecord.findMany({
        where: { childId: child.id },
        orderBy: { createdAt: "desc" },
      }),
      prisma.clinicalNote.findMany({
        where: { childId: child.id, specialistId: req.specialist.id },
        orderBy: { createdAt: "desc" },
      }),
    ]);

  sendSuccess(res, {
    child: {
      id: child.id,
      firstName: child.firstName,
      lastName: child.lastName,
      dateOfBirth: child.dateOfBirth,
    },
    parent: child.parent,
    milestones,
    observations,
    assessments,
    triageHistory: triageRecords,
    clinicalNotes: notes,
  });
});

export const listNotes = asyncHandler(async (req, res) => {
  await requirePatientAccess(req.specialist.id, req.params.childId);

  const notes = await prisma.clinicalNote.findMany({
    where: { childId: req.params.childId, specialistId: req.specialist.id },
    orderBy: { createdAt: "desc" },
  });

  sendSuccess(res, notes);
});

export const createNote = asyncHandler(async (req, res) => {
  await requirePatientAccess(req.specialist.id, req.params.childId);

  const note = await prisma.clinicalNote.create({
    data: {
      childId: req.params.childId,
      specialistId: req.specialist.id,
      content: req.body.content.trim(),
    },
  });

  sendSuccess(res, note, 201);
});
