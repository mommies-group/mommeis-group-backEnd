import prisma from "../config/database.js";
import { ACTIVITY_SOURCE_ENUM } from "../utils/enums.js";
import { AppError } from "../utils/response.js";

const ACTIVITY_FIELDS = [
  "title",
  "description",
  "instructions",
  "category",
  "developmentalArea",
  "minAge",
  "maxAge",
  "durationMinutes",
  "difficultyLevel",
  "materials",
  "mediaReference",
];

const NUMERIC_FIELDS = new Set(["minAge", "maxAge", "durationMinutes"]);

export const serializeActivity = (activity) => {
  if (!activity) return activity;
  return {
    ...activity,
    source: activity.isGlobal ? "GLOBAL" : "CUSTOM",
    sourceEnum: ACTIVITY_SOURCE_ENUM,
  };
};

export const serializeNoteActivity = (link) => link;

export const buildActivityWhere = (req) => {
  const specialistId = req.specialist.id;
  const source = req.query.source || "all";

  const accessible = [{ isGlobal: true }, { createdBySpecialistId: specialistId }];
  const where = {
    OR:
      source === "global"
        ? [accessible[0]]
        : source === "custom"
          ? [accessible[1]]
          : accessible,
  };

  if (req.query.includeInactive !== "true") {
    where.isActive = true;
  }

  if (req.query.category) {
    where.category = { equals: String(req.query.category), mode: "insensitive" };
  }

  if (req.query.developmentalArea) {
    where.developmentalArea = {
      equals: String(req.query.developmentalArea),
      mode: "insensitive",
    };
  }

  if (req.query.search) {
    where.title = { contains: String(req.query.search), mode: "insensitive" };
  }

  if (req.query.ageMonths !== undefined) {
    const ageMonths = Number(req.query.ageMonths);
    where.AND = [
      { OR: [{ minAge: null }, { minAge: { lte: ageMonths } }] },
      { OR: [{ maxAge: null }, { maxAge: { gte: ageMonths } }] },
    ];
  }

  return where;
};

export const buildActivityData = (body, { partial = false } = {}) => {
  const data = {};

  for (const field of ACTIVITY_FIELDS) {
    if (!Object.prototype.hasOwnProperty.call(body, field)) continue;
    let value = body[field];

    if (NUMERIC_FIELDS.has(field) && value !== null && value !== "") {
      value = Number(value);
    }
    if (["description", "materials", "mediaReference"].includes(field)) {
      if (value === "" || value === undefined) value = null;
    }
    if (["category", "difficultyLevel"].includes(field) && value) {
      value = String(value).trim().toUpperCase();
    }
    if (field === "developmentalArea" && value) {
      value = String(value).trim();
    }

    data[field] = value;
  }

  if (!data.instructions && data.description) {
    data.instructions = data.description;
  }
  if (!data.description && data.instructions) {
    data.description = data.instructions;
  }

  if (!partial) {
    if (!data.title || !data.instructions || !data.durationMinutes) {
      throw new AppError(400, "VALIDATION_ERROR");
    }
    if (!data.category) data.category = "GENERAL";
    if (!data.developmentalArea) data.developmentalArea = "GENERAL";
    if (!data.difficultyLevel) data.difficultyLevel = "EASY";
  }

  return data;
};

export const createOwnedActivity = async (client, specialistId, body) => {
  const data = buildActivityData(body);
  return client.activity.create({
    data: {
      ...data,
      createdBySpecialistId: specialistId,
      isGlobal: false,
      isActive: true,
    },
  });
};

export const getAccessibleActivity = async (
  activityId,
  specialistId,
  client = prisma,
) => {
  const activity = await client.activity.findFirst({
    where: {
      id: activityId,
      OR: [{ isGlobal: true }, { createdBySpecialistId: specialistId }],
    },
  });

  if (!activity) throw new AppError(404, "NOT_FOUND");
  return activity;
};

export const assertOwnedCustomActivity = (activity, specialistId) => {
  if (activity.isGlobal || activity.createdBySpecialistId !== specialistId) {
    throw new AppError(403, "ACTIVITY_NOT_OWNED");
  }
};

const normalizeSpecialistNotes = (value, activityIds) => {
  if (value === undefined || value === null || value === "") return {};

  if (typeof value === "string") {
    return Object.fromEntries(activityIds.map((id) => [id, value]));
  }

  if (typeof value !== "object" || Array.isArray(value)) {
    throw new AppError(400, "VALIDATION_ERROR");
  }

  return value;
};

const buildSnapshotData = (activity, specialistNotes = null) => ({
  title: activity.title,
  description: activity.description,
  instructions: activity.instructions,
  category: activity.category,
  developmentalArea: activity.developmentalArea,
  durationMinutes: activity.durationMinutes,
  difficultyLevel: activity.difficultyLevel,
  materials: activity.materials,
  mediaReference: activity.mediaReference,
  specialistNotes,
});

const resolveSelectedActivities = async (client, ids, specialistId) => {
  const activities = await client.activity.findMany({
    where: { id: { in: ids } },
  });

  const byId = new Map(activities.map((activity) => [activity.id, activity]));
  for (const activityId of ids) {
    const activity = byId.get(activityId);
    if (
      !activity ||
      (!activity.isGlobal && activity.createdBySpecialistId !== specialistId)
    ) {
      throw new AppError(404, "ACTIVITY_NOT_ACCESSIBLE");
    }
    if (!activity.isActive) {
      throw new AppError(409, "INACTIVE_ACTIVITY");
    }
  }

  return byId;
};

export const listClinicalNoteActivities = async (
  client,
  noteId,
  { includeRemoved = false } = {},
) =>
  client.clinicalNoteActivity.findMany({
    where: {
      clinicalNoteId: noteId,
      ...(includeRemoved ? {} : { removedAt: null }),
    },
    orderBy: { createdAt: "asc" },
  });

export const attachActivitiesToNote = async (
  client,
  { noteId, specialistId, activityIds, specialistNotes },
) => {
  if (!Array.isArray(activityIds) || activityIds.length === 0) {
    throw new AppError(400, "VALIDATION_ERROR");
  }

  const ids = activityIds.map(String);
  if (new Set(ids).size !== ids.length) {
    throw new AppError(400, "DUPLICATE_ACTIVITY");
  }

  const notesByActivity = normalizeSpecialistNotes(specialistNotes, ids);
  const byId = await resolveSelectedActivities(client, ids, specialistId);

  const existing = await client.clinicalNoteActivity.findMany({
    where: { clinicalNoteId: noteId, activityId: { in: ids } },
  });
  const existingById = new Map(existing.map((link) => [link.activityId, link]));

  if (existing.some((link) => link.removedAt === null)) {
    throw new AppError(409, "ACTIVITY_ALREADY_ATTACHED");
  }

  const data = ids.map((activityId) => {
    const activity = byId.get(activityId);
    const previous = existingById.get(activityId);
    const hasNote = Object.prototype.hasOwnProperty.call(notesByActivity, activityId);
    const noteValue = hasNote ? notesByActivity[activityId] || null : previous?.specialistNotes || null;

    return {
      clinicalNoteId: noteId,
      activityId,
      ...buildSnapshotData(activity, noteValue),
      removedAt: null,
    };
  });

  const reactivated = data.filter((item) => existingById.has(item.activityId));
  const created = data.filter((item) => !existingById.has(item.activityId));

  for (const item of reactivated) {
    const { clinicalNoteId, activityId, ...snapshot } = item;
    await client.clinicalNoteActivity.update({
      where: { clinicalNoteId_activityId: { clinicalNoteId, activityId } },
      data: snapshot,
    });
  }

  if (created.length > 0) {
    await client.clinicalNoteActivity.createMany({ data: created });
  }

  return listClinicalNoteActivities(client, noteId);
};

const toIdArray = (value, field) => {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new AppError(400, "VALIDATION_ERROR");
  return value.map(String);
};

const assertUniqueIds = (ids) => {
  if (new Set(ids).size !== ids.length) {
    throw new AppError(400, "DUPLICATE_ACTIVITY");
  }
};

const softRemoveNoteActivities = async (client, noteId, activityIds) => {
  if (activityIds.length === 0) return;
  await client.clinicalNoteActivity.updateMany({
    where: {
      clinicalNoteId: noteId,
      activityId: { in: activityIds },
      removedAt: null,
    },
    data: { removedAt: new Date() },
  });
};

export const syncClinicalNoteActivities = async (
  client,
  {
    noteId,
    specialistId,
    activityIds,
    addActivityIds,
    removeActivityIds,
    newActivities,
    specialistNotes,
  },
) => {
  const replaceIds = activityIds === undefined ? null : toIdArray(activityIds, "activityIds");
  const addIds = toIdArray(addActivityIds, "addActivityIds");
  const removeIds = toIdArray(removeActivityIds, "removeActivityIds");
  const newActivityPayloads =
    newActivities === undefined ? [] : newActivities;

  if (!Array.isArray(newActivityPayloads)) {
    throw new AppError(400, "VALIDATION_ERROR");
  }

  [replaceIds || [], addIds, removeIds].forEach(assertUniqueIds);

  const overlap = (left, right) => left.some((id) => right.includes(id));
  if (overlap(addIds, removeIds) || (replaceIds && (overlap(replaceIds, addIds) || overlap(replaceIds, removeIds)))) {
    throw new AppError(400, "VALIDATION_ERROR");
  }

  if (replaceIds !== null) {
    const current = await listClinicalNoteActivities(client, noteId);
    const currentIds = current.map((link) => link.activityId);
    const desired = new Set(replaceIds);

    await softRemoveNoteActivities(
      client,
      noteId,
      currentIds.filter((id) => !desired.has(id)),
    );

    const toAdd = replaceIds.filter((id) => !currentIds.includes(id));
    if (toAdd.length > 0) {
      await attachActivitiesToNote(client, {
        noteId,
        specialistId,
        activityIds: toAdd,
        specialistNotes,
      });
    }

    const notesByActivity = normalizeSpecialistNotes(specialistNotes, replaceIds);
    for (const activityId of replaceIds) {
      if (!currentIds.includes(activityId)) continue;
      if (!Object.prototype.hasOwnProperty.call(notesByActivity, activityId)) continue;
      await client.clinicalNoteActivity.updateMany({
        where: { clinicalNoteId: noteId, activityId, removedAt: null },
        data: { specialistNotes: notesByActivity[activityId] || null },
      });
    }
  }

  if (addIds.length > 0) {
    await attachActivitiesToNote(client, {
      noteId,
      specialistId,
      activityIds: addIds,
      specialistNotes,
    });
  }

  if (removeIds.length > 0) {
    const currentIds = (
      await listClinicalNoteActivities(client, noteId)
    ).map((link) => link.activityId);
    const missing = removeIds.filter((id) => !currentIds.includes(id));
    if (missing.length > 0) throw new AppError(404, "ACTIVITY_NOT_ATTACHED");
    await softRemoveNoteActivities(client, noteId, removeIds);
  }

  for (const payload of newActivityPayloads) {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      throw new AppError(400, "VALIDATION_ERROR");
    }
    if (
      payload.specialistNotes !== undefined &&
      payload.specialistNotes !== null &&
      typeof payload.specialistNotes !== "string"
    ) {
      throw new AppError(400, "VALIDATION_ERROR");
    }

    const activity = await createOwnedActivity(client, specialistId, payload);
    await attachActivitiesToNote(client, {
      noteId,
      specialistId,
      activityIds: [activity.id],
      specialistNotes: payload.specialistNotes || null,
    });
  }

  return listClinicalNoteActivities(client, noteId);
};

export const requireOwnedClinicalNote = async (noteId, specialistId, client = prisma) => {
  const note = await client.clinicalNote.findFirst({
    where: { id: noteId, specialistId, deletedAt: null },
    select: {
      id: true,
      childId: true,
      specialistId: true,
      bookingId: true,
      treatmentPlanSessionId: true,
      deletedAt: true,
    },
  });
  if (!note) throw new AppError(404, "NOT_FOUND");
  return note;
};
