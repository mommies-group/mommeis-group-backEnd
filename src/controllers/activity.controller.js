import prisma from "../config/database.js";
import { getAuthorizedChildIds, requirePatientAccess } from "../utils/access.js";
import { withActivityStatus } from "../utils/enums.js";
import { AppError, asyncHandler, sendSuccess } from "../utils/response.js";

const ACTIVITY_FIELDS = [
  "title",
  "instructions",
  "category",
  "mediaReference",
  "durationMinutes",
  "frequency",
  "dueDate",
  "source",
];

const buildActivityData = (body) => {
  const data = {};
  for (const field of ACTIVITY_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(body, field)) {
      data[field] = body[field];
    }
  }

  if ("durationMinutes" in data) data.durationMinutes = Number(data.durationMinutes);
  if ("dueDate" in data) data.dueDate = data.dueDate ? new Date(data.dueDate) : null;
  if ("mediaReference" in data && !data.mediaReference) data.mediaReference = null;

  const wantsCompleted =
    body.status === "COMPLETED" || (body.completed === true || body.completed === "true");

  if (body.status === "IN_PROGRESS") {
    data.status = "IN_PROGRESS";
    data.completed = false;
    data.completedAt = null;
  } else if (wantsCompleted) {
    data.status = "COMPLETED";
    data.completed = true;
    data.completedAt = new Date();
  } else if (body.completed === false || body.completed === "false") {
    data.status = data.status || "ASSIGNED";
    data.completed = false;
    data.completedAt = null;
  } else if (body.status && body.status !== "COMPLETED") {
    data.status = body.status;
  }

  return data;
};

const findActivity = (id, specialistId) =>
  prisma.activity.findFirst({ where: { id, specialistId } });

const assertNotRetracted = (activity) => {
  if (activity.retractedAt) throw new AppError(409, "INVALID_ACTIVITY_STATE");
};

export const listActivities = asyncHandler(async (req, res) => {
  const authorizedChildIds = await getAuthorizedChildIds(req.specialist.id);

  const activities = await prisma.activity.findMany({
    where: {
      specialistId: req.specialist.id,
      childId: { in: authorizedChildIds },
      retractedAt: null,
    },
    include: {
      child: { select: { id: true, firstName: true, lastName: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  sendSuccess(res, activities.map(withActivityStatus));
});

export const createActivity = asyncHandler(async (req, res) => {
  await requirePatientAccess(req.specialist.id, req.params.childId);

  const data = buildActivityData(req.body);
  const activity = await prisma.activity.create({
    data: {
      ...data,
      category: data.category || "GENERAL",
      source: data.source || "SPECIALIST",
      childId: req.params.childId,
      specialistId: req.specialist.id,
    },
  });

  sendSuccess(res, withActivityStatus(activity), 201);
});

export const updateActivity = asyncHandler(async (req, res) => {
  const activity = await findActivity(req.params.id, req.specialist.id);
  if (!activity) throw new AppError(404, "NOT_FOUND");
  assertNotRetracted(activity);
  await requirePatientAccess(req.specialist.id, activity.childId);

  const data = buildActivityData(req.body);
  if (Object.keys(data).length === 0) {
    throw new AppError(400, "VALIDATION_ERROR");
  }

  sendSuccess(
    res,
    withActivityStatus(await prisma.activity.update({ where: { id: activity.id }, data })),
  );
});

export const retractActivity = asyncHandler(async (req, res) => {
  const activity = await findActivity(req.params.id, req.specialist.id);
  if (!activity) throw new AppError(404, "NOT_FOUND");
  assertNotRetracted(activity);
  await requirePatientAccess(req.specialist.id, activity.childId);

  sendSuccess(
    res,
    withActivityStatus(
      await prisma.activity.update({
        where: { id: activity.id },
        data: { retractedAt: new Date(), status: "RETRACTED" },
      }),
    ),
  );
});
