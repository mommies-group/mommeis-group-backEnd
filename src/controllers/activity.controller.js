import prisma from "../config/database.js";
import {
  assertOwnedCustomActivity,
  buildActivityData,
  createOwnedActivity,
  getAccessibleActivity,
} from "../services/activity.service.js";
import { getAuthorizedChildIds, requirePatientAccess } from "../utils/access.js";
import { withActivityAssignmentStatus } from "../utils/enums.js";
import { AppError, asyncHandler, sendSuccess } from "../utils/response.js";

const CATALOG_FIELDS = [
  "title",
  "instructions",
  "category",
  "mediaReference",
  "durationMinutes",
];
const ASSIGNMENT_FIELDS = ["frequency", "dueDate", "source"];

const assignmentInclude = {
  activity: true,
  child: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      dateOfBirth: true,
      gender: true,
      photoUrl: true,
    },
  },
};

const buildCatalogData = (body) => {
  const data = {};
  for (const field of CATALOG_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(body, field)) {
      data[field] = body[field];
    }
  }

  if ("durationMinutes" in data) data.durationMinutes = Number(data.durationMinutes);
  if ("mediaReference" in data && !data.mediaReference) data.mediaReference = null;

  return data;
};

const buildAssignmentData = (body) => {
  const data = {};
  for (const field of ASSIGNMENT_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(body, field)) {
      data[field] = body[field];
    }
  }

  if ("dueDate" in data) data.dueDate = data.dueDate ? new Date(data.dueDate) : null;

  const wantsCompleted =
    body.status === "COMPLETED" || body.completed === true || body.completed === "true";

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

const findAssignment = (id, specialistId) =>
  prisma.activityAssignment.findFirst({
    where: { id, specialistId },
    include: assignmentInclude,
  });

const assertNotRetracted = (assignment) => {
  if (assignment.retractedAt) throw new AppError(409, "INVALID_ACTIVITY_STATE");
};

export const listActivities = asyncHandler(async (req, res) => {
  const authorizedChildIds = await getAuthorizedChildIds(req.specialist.id);

  const assignments = await prisma.activityAssignment.findMany({
    where: {
      specialistId: req.specialist.id,
      childId: { in: authorizedChildIds },
      retractedAt: null,
    },
    include: assignmentInclude,
    orderBy: { createdAt: "desc" },
  });

  sendSuccess(res, assignments.map(withActivityAssignmentStatus));
});

export const createActivity = asyncHandler(async (req, res) => {
  await requirePatientAccess(req.specialist.id, req.params.childId);

  const catalogData = buildCatalogData(req.body);
  if (!catalogData.title || !catalogData.instructions || !catalogData.durationMinutes) {
    throw new AppError(400, "VALIDATION_ERROR");
  }

  const assignmentData = buildAssignmentData(req.body);

  const assignment = await prisma.$transaction(async (tx) => {
    let activityId = req.body.activityId || null;

    if (activityId) {
      const catalog = await getAccessibleActivity(activityId, req.specialist.id, tx);
      if (!catalog.isActive) throw new AppError(409, "INACTIVE_ACTIVITY");
    } else {
      const activity = await createOwnedActivity(
        tx,
        req.specialist.id,
        catalogData,
      );
      activityId = activity.id;
    }

    return tx.activityAssignment.create({
      data: {
        activityId,
        childId: req.params.childId,
        specialistId: req.specialist.id,
        frequency: req.body.frequency,
        source: assignmentData.source || "SPECIALIST",
        ...assignmentData,
      },
      include: assignmentInclude,
    });
  });

  sendSuccess(res, withActivityAssignmentStatus(assignment), 201);
});

export const updateActivity = asyncHandler(async (req, res) => {
  const assignment = await findAssignment(req.params.id, req.specialist.id);
  if (!assignment) throw new AppError(404, "NOT_FOUND");
  assertNotRetracted(assignment);
  await requirePatientAccess(req.specialist.id, assignment.childId);

  const catalogData = buildCatalogData(req.body);
  const assignmentData = buildAssignmentData(req.body);

  if (
    Object.keys(catalogData).length === 0 &&
    Object.keys(assignmentData).length === 0
  ) {
    throw new AppError(400, "VALIDATION_ERROR");
  }

  const updated = await prisma.$transaction(async (tx) => {
    if (Object.keys(catalogData).length > 0) {
      const catalog = await getAccessibleActivity(
        assignment.activityId,
        req.specialist.id,
        tx,
      );
      assertOwnedCustomActivity(catalog, req.specialist.id);
      await tx.activity.update({
        where: { id: assignment.activityId },
        data: buildActivityData(catalogData, { partial: true }),
      });
    }

    if (Object.keys(assignmentData).length > 0) {
      return tx.activityAssignment.update({
        where: { id: assignment.id },
        data: assignmentData,
        include: assignmentInclude,
      });
    }

    return tx.activityAssignment.findUnique({
      where: { id: assignment.id },
      include: assignmentInclude,
    });
  });

  sendSuccess(res, withActivityAssignmentStatus(updated));
});

export const retractActivity = asyncHandler(async (req, res) => {
  const assignment = await findAssignment(req.params.id, req.specialist.id);
  if (!assignment) throw new AppError(404, "NOT_FOUND");
  assertNotRetracted(assignment);
  await requirePatientAccess(req.specialist.id, assignment.childId);

  const updated = await prisma.activityAssignment.update({
    where: { id: assignment.id },
    data: { retractedAt: new Date(), status: "RETRACTED" },
    include: assignmentInclude,
  });

  sendSuccess(res, withActivityAssignmentStatus(updated));
});

export const getActivityAssignment = asyncHandler(async (req, res) => {
  const assignment = await findAssignment(req.params.id, req.specialist.id);
  if (!assignment) throw new AppError(404, "NOT_FOUND");
  await requirePatientAccess(req.specialist.id, assignment.childId);
  sendSuccess(res, withActivityAssignmentStatus(assignment));
});

export const completeActivityAssignment = asyncHandler(async (req, res) => {
  const assignment = await findAssignment(req.params.id, req.specialist.id);
  if (!assignment) throw new AppError(404, "NOT_FOUND");
  assertNotRetracted(assignment);
  await requirePatientAccess(req.specialist.id, assignment.childId);

  if (assignment.status === "COMPLETED" && assignment.completed) {
    sendSuccess(res, withActivityAssignmentStatus(assignment));
    return;
  }

  const updated = await prisma.activityAssignment.update({
    where: { id: assignment.id },
    data: { status: "COMPLETED", completed: true, completedAt: new Date() },
    include: assignmentInclude,
  });

  sendSuccess(res, withActivityAssignmentStatus(updated));
});
