import prisma from "../config/database.js";
import {
  attachActivitiesToNote,
  listClinicalNoteActivities,
  requireOwnedClinicalNote,
  serializeNoteActivity,
} from "../services/activity.service.js";
import { requirePatientAccess } from "../utils/access.js";
import { asyncHandler, sendSuccess } from "../utils/response.js";

export const listClinicalNoteActivitiesHandler = asyncHandler(async (req, res) => {
  const note = await requireOwnedClinicalNote(req.params.id, req.specialist.id);
  await requirePatientAccess(req.specialist.id, note.childId);

  const links = await listClinicalNoteActivities(prisma, note.id, {
    includeRemoved: req.query.includeRemoved === "true",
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
