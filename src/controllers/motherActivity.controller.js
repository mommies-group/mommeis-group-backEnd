import prisma from "../config/database.js";
import {
  ACTIVITY_STATUS_ENUM,
  withActivityAssignmentStatus,
  withChildProfile,
} from "../utils/enums.js";
import {
  childSummarySelect,
  paginationMeta,
  parsePagination,
  requireOwnedChild,
  specialistDirectorySelect,
} from "../utils/mother.js";
import { AppError, asyncHandler, sendSuccess } from "../utils/response.js";

const assignmentInclude = {
  activity: true,
  child: { select: childSummarySelect },
  specialist: { select: specialistDirectorySelect },
};

const serializeAssignment = (assignment) => {
  const result = withActivityAssignmentStatus(assignment);
  if (result.child) result.child = withChildProfile(result.child);
  return result;
};

const buildWhere = (req, extra = {}) => {
  const where = {
    retractedAt: null,
    child: { parentId: req.mother.id },
    ...extra,
  };

  if (req.query.status) {
    if (!ACTIVITY_STATUS_ENUM.includes(req.query.status)) {
      throw new AppError(400, "VALIDATION_ERROR");
    }
    where.status = req.query.status;
  }

  if (req.query.category) {
    where.activity = {
      category: { equals: req.query.category, mode: "insensitive" },
    };
  }

  return where;
};

export const listAssignedActivities = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const where = buildWhere(req, req.query.childId ? { childId: req.query.childId } : {});

  const [total, items] = await Promise.all([
    prisma.activityAssignment.count({ where }),
    prisma.activityAssignment.findMany({
      where,
      include: assignmentInclude,
      orderBy: [{ assignedAt: "desc" }, { createdAt: "desc" }],
      skip,
      take: limit,
    }),
  ]);

  sendSuccess(res, {
    items: items.map(serializeAssignment),
    pagination: paginationMeta(total, page, limit),
  });
});

export const listChildActivities = asyncHandler(async (req, res) => {
  const child = await requireOwnedChild(req.mother.id, req.params.childId);
  const { page, limit, skip } = parsePagination(req.query);
  const where = buildWhere(req, { childId: child.id });

  const [total, items] = await Promise.all([
    prisma.activityAssignment.count({ where }),
    prisma.activityAssignment.findMany({
      where,
      include: assignmentInclude,
      orderBy: [{ assignedAt: "desc" }, { createdAt: "desc" }],
      skip,
      take: limit,
    }),
  ]);

  sendSuccess(res, {
    childId: child.id,
    items: items.map(serializeAssignment),
    pagination: paginationMeta(total, page, limit),
  });
});

export const getAssignedActivity = asyncHandler(async (req, res) => {
  const assignment = await prisma.activityAssignment.findFirst({
    where: {
      id: req.params.id,
      child: { parentId: req.mother.id },
    },
    include: assignmentInclude,
  });

  if (!assignment) throw new AppError(404, "NOT_FOUND");
  sendSuccess(res, serializeAssignment(assignment));
});

export const completeAssignedActivity = asyncHandler(async (req, res) => {
  const assignment = await prisma.activityAssignment.findFirst({
    where: {
      id: req.params.id,
      child: { parentId: req.mother.id },
    },
    include: assignmentInclude,
  });

  if (!assignment) throw new AppError(404, "NOT_FOUND");
  if (assignment.retractedAt) throw new AppError(409, "INVALID_ACTIVITY_STATE");

  if (assignment.status === "COMPLETED" && assignment.completed) {
    sendSuccess(res, serializeAssignment(assignment));
    return;
  }

  const updated = await prisma.activityAssignment.update({
    where: { id: assignment.id },
    data: {
      status: "COMPLETED",
      completed: true,
      completedAt: new Date(),
    },
    include: assignmentInclude,
  });

  sendSuccess(res, serializeAssignment(updated));
});
