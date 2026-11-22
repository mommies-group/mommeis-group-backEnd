import prisma from "../config/database.js";
import {
  requireOwnedClinicalNote,
  syncClinicalNoteActivities,
} from "../services/activity.service.js";
import {
  resolveClinicalNoteReferences,
  serializeClinicalNote,
} from "../services/clinicalNote.service.js";
import { requirePatientAccess } from "../utils/access.js";
import { AppError, asyncHandler, sendSuccess } from "../utils/response.js";

const EDITABLE_FIELDS = [
  "content",
  "recommendation",
  "bookingId",
  "treatmentPlanSessionId",
  "activityIds",
  "addActivityIds",
  "removeActivityIds",
  "newActivities",
  "specialistNotes",
];

const has = (body, field) => Object.prototype.hasOwnProperty.call(body, field);

const assertAuthorizedNote = async (noteId, specialistId) => {
  const note = await requireOwnedClinicalNote(noteId, specialistId);
  await requirePatientAccess(specialistId, note.childId);
  return note;
};

export const getClinicalNote = asyncHandler(async (req, res) => {
  const note = await assertAuthorizedNote(req.params.id, req.specialist.id);
  const result = await serializeClinicalNote(prisma, note.id, {
    includeRemovedActivities: req.query.includeRemovedActivities === "true",
  });
  sendSuccess(res, result);
});

export const updateClinicalNote = asyncHandler(async (req, res) => {
  if (!EDITABLE_FIELDS.some((field) => has(req.body, field))) {
    throw new AppError(400, "VALIDATION_ERROR");
  }

  const note = await assertAuthorizedNote(req.params.id, req.specialist.id);

  const appointmentChanged = has(req.body, "bookingId") || has(req.body, "treatmentPlanSessionId");
  const references = appointmentChanged
    ? await resolveClinicalNoteReferences(prisma, {
        specialistId: req.specialist.id,
        childId: note.childId,
        bookingId: has(req.body, "bookingId") ? req.body.bookingId : note.bookingId,
        treatmentPlanSessionId: has(req.body, "treatmentPlanSessionId")
          ? req.body.treatmentPlanSessionId
          : note.treatmentPlanSessionId,
      })
    : null;

  const result = await prisma.$transaction(async (tx) => {
    const data = { ...references };
    if (has(req.body, "content")) {
      data.content = String(req.body.content).trim();
    }
    if (has(req.body, "recommendation")) {
      data.recommendation = req.body.recommendation
        ? String(req.body.recommendation).trim()
        : null;
    }

    if (Object.keys(data).length > 0) {
      await tx.clinicalNote.update({
        where: { id: note.id },
        data,
      });
    }

    await syncClinicalNoteActivities(tx, {
      noteId: note.id,
      specialistId: req.specialist.id,
      activityIds: req.body.activityIds,
      addActivityIds: req.body.addActivityIds,
      removeActivityIds: req.body.removeActivityIds,
      newActivities: req.body.newActivities,
      specialistNotes: req.body.specialistNotes,
    });

    return serializeClinicalNote(tx, note.id, {
      includeRemovedActivities: req.query.includeRemovedActivities === "true",
    });
  });

  sendSuccess(res, result);
});

export const deleteClinicalNote = asyncHandler(async (req, res) => {
  const note = await assertAuthorizedNote(req.params.id, req.specialist.id);

  const result = await prisma.$transaction(async (tx) => {
    await tx.clinicalNote.update({
      where: { id: note.id },
      data: { deletedAt: new Date() },
    });
    return serializeClinicalNote(tx, note.id);
  });

  sendSuccess(res, result);
});
