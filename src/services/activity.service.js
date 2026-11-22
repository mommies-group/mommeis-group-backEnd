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

  const activities = await client.activity.findMany({
    where: { id: { in: ids } },
  });

  const byId = new Map(activities.map((activity) => [activity.id, activity]));
  for (const activityId of ids) {
    const activity = byId.get(activityId);
    if (!activity || (!activity.isGlobal && activity.createdBySpecialistId !== specialistId)) {
      throw new AppError(404, "ACTIVITY_NOT_ACCESSIBLE");
    }
    if (!activity.isActive) {
      throw new AppError(409, "INACTIVE_ACTIVITY");
    }
  }

  const existing = await client.clinicalNoteActivity.findMany({
    where: { clinicalNoteId: noteId, activityId: { in: ids } },
    select: { activityId: true },
  });
  if (existing.length > 0) {
    throw new AppError(409, "ACTIVITY_ALREADY_ATTACHED");
  }

  await client.clinicalNoteActivity.createMany({
    data: ids.map((activityId) => {
      const activity = byId.get(activityId);
      return {
        clinicalNoteId: noteId,
        activityId,
        title: activity.title,
        description: activity.description,
        instructions: activity.instructions,
        category: activity.category,
        developmentalArea: activity.developmentalArea,
        durationMinutes: activity.durationMinutes,
        difficultyLevel: activity.difficultyLevel,
        materials: activity.materials,
        mediaReference: activity.mediaReference,
        specialistNotes: notesByActivity[activityId] || null,
      };
    }),
  });

  return client.clinicalNoteActivity.findMany({
    where: { clinicalNoteId: noteId, activityId: { in: ids } },
    orderBy: { createdAt: "asc" },
  });
};

export const requireOwnedClinicalNote = async (noteId, specialistId, client = prisma) => {
  const note = await client.clinicalNote.findFirst({
    where: { id: noteId, specialistId },
    select: { id: true, childId: true, specialistId: true },
  });
  if (!note) throw new AppError(404, "NOT_FOUND");
  return note;
};
