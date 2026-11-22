import prisma from "../config/database.js";
import { syncClinicalNoteActivities } from "../services/activity.service.js";
import {
  resolveClinicalNoteReferences,
  serializeClinicalNote,
} from "../services/clinicalNote.service.js";
import { getAuthorizedChildIds, requirePatientAccess } from "../utils/access.js";
import { withNoteStatuses } from "../utils/enums.js";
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

  const [childMilestones, observations, assessments, triageRecords, notes] =
    await Promise.all([
      prisma.childMilestone.findMany({
        where: { childId: child.id },
        include: { milestone: true },
        orderBy: [{ achievedAt: "asc" }, { createdAt: "asc" }],
      }),
      prisma.behaviorObservation.findMany({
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
        where: { childId: child.id, specialistId: req.specialist.id, deletedAt: null },
        include: {
          booking: { select: { id: true, status: true, scheduledAt: true, completedAt: true } },
          activities: {
            where: { removedAt: null },
            orderBy: { createdAt: "asc" },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
    ]);

  const milestones = childMilestones.map((item) => ({
    id: item.id,
    milestoneId: item.milestoneId,
    title: item.milestone.title,
    description: item.milestone.description,
    domain: item.milestone.domain,
    achieved: item.achieved,
    achievedAt: item.achievedAt,
    notes: item.notes,
  }));

  sendSuccess(res, {
    child: {
      id: child.id,
      firstName: child.firstName,
      lastName: child.lastName,
      dateOfBirth: child.dateOfBirth,
      gender: child.gender,
      photoUrl: child.photoUrl,
    },
    parent: child.parent,
    milestones,
    observations,
    assessments,
    triageHistory: triageRecords,
    clinicalNotes: notes.map(withNoteStatuses),
  });
});

export const listNotes = asyncHandler(async (req, res) => {
  await requirePatientAccess(req.specialist.id, req.params.childId);

  const notes = await prisma.clinicalNote.findMany({
    where: {
      childId: req.params.childId,
      specialistId: req.specialist.id,
      deletedAt: null,
    },
    include: {
      booking: { select: { id: true, status: true, scheduledAt: true, completedAt: true } },
      activities: {
        where: { removedAt: null },
        orderBy: { createdAt: "asc" },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  sendSuccess(res, notes.map(withNoteStatuses));
});

export const createNote = asyncHandler(async (req, res) => {
  await requirePatientAccess(req.specialist.id, req.params.childId);

  const references = await resolveClinicalNoteReferences(prisma, {
    specialistId: req.specialist.id,
    childId: req.params.childId,
    bookingId: req.body.bookingId,
    treatmentPlanSessionId: req.body.treatmentPlanSessionId,
  });

  const note = await prisma.$transaction(async (tx) => {
    const created = await tx.clinicalNote.create({
      data: {
        childId: req.params.childId,
        specialistId: req.specialist.id,
        ...references,
        content: req.body.content.trim(),
        recommendation: req.body.recommendation?.trim() || null,
      },
    });

    await syncClinicalNoteActivities(tx, {
      noteId: created.id,
      specialistId: req.specialist.id,
      activityIds: req.body.activityIds,
      addActivityIds: req.body.addActivityIds,
      removeActivityIds: req.body.removeActivityIds,
      newActivities: req.body.newActivities,
      specialistNotes: req.body.specialistNotes,
    });

    return serializeClinicalNote(tx, created.id);
  });

  sendSuccess(res, note, 201);
});
