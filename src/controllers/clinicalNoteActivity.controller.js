import prisma from "../config/database.js";
import {
  attachActivitiesToNote,
  requireOwnedClinicalNote,
  serializeNoteActivity,
} from "../services/activity.service.js";
import { requirePatientAccess } from "../utils/access.js";
import { asyncHandler, sendSuccess } from "../utils/response.js";

export const listClinicalNoteActivities = asyncHandler(async (req, res) => {
  const note = await requireOwnedClinicalNote(req.params.id, req.specialist.id);
  await requirePatientAccess(req.specialist.id, note.childId);

  const links = await prisma.clinicalNoteActivity.findMany({
    where: { clinicalNoteId: note.id },
    orderBy: { createdAt: "asc" },
  });

  sendSuccess(res, links.map(serializeNoteActivity));
});

export const attachClinicalNoteActivities = asyncHandler(async (req, res) => {
  const note = await requireOwnedClinicalNote(req.params.id, req.specialist.id);
  await requirePatientAccess(req.specialist.id, note.childId);

  const links = await prisma.$transaction((tx) =>
    attachActivitiesToNote(tx, {
      noteId: note.id,
      specialistId: req.specialist.id,
      activityIds: req.body.activityIds,
      specialistNotes: req.body.specialistNotes,
    }),
  );

  sendSuccess(res, links.map(serializeNoteActivity), 201);
});
