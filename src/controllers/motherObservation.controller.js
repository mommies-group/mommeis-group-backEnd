import prisma from "../config/database.js";
import {
  paginationMeta,
  parseDateTime,
  parsePagination,
  requireOwnedChild,
} from "../utils/mother.js";
import { AppError, asyncHandler, sendSuccess } from "../utils/response.js";

const parseBoundary = (value, isEnd) => {
  if (!value) return undefined;

  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split("-").map(Number);
    return new Date(year, month - 1, day, isEnd ? 23 : 0, isEnd ? 59 : 0, isEnd ? 59 : 0, isEnd ? 999 : 0);
  }

  return parseDateTime(value);
};

export const createObservation = asyncHandler(async (req, res) => {
  const child = await requireOwnedChild(req.mother.id, req.params.childId);

  const content = (req.body.content ?? req.body.notes ?? "").trim();
  if (!content) throw new AppError(400, "VALIDATION_ERROR");

  const observedAt = req.body.observedAt
    ? parseDateTime(req.body.observedAt)
    : new Date();

  if (observedAt.getTime() > Date.now()) {
    throw new AppError(400, "VALIDATION_ERROR");
  }

  const observation = await prisma.behaviorObservation.create({
    data: {
      childId: child.id,
      category: req.body.category?.trim().toUpperCase() || "GENERAL",
      content,
      observedAt,
    },
  });

  sendSuccess(res, observation, 201);
});

export const listObservations = asyncHandler(async (req, res) => {
  const child = await requireOwnedChild(req.mother.id, req.params.childId);
  const { page, limit, skip } = parsePagination(req.query);

  const where = { childId: child.id };

  if (req.query.category) {
    where.category = { equals: req.query.category, mode: "insensitive" };
  }

  const from = parseBoundary(req.query.from, false);
  const to = parseBoundary(req.query.to, true);
  if (from || to) {
    where.observedAt = {
      ...(from ? { gte: from } : {}),
      ...(to ? { lte: to } : {}),
    };
  }

  const [total, items] = await Promise.all([
    prisma.behaviorObservation.count({ where }),
    prisma.behaviorObservation.findMany({
      where,
      orderBy: [{ observedAt: "desc" }, { createdAt: "desc" }],
      skip,
      take: limit,
    }),
  ]);

  sendSuccess(res, {
    childId: child.id,
    items,
    pagination: paginationMeta(total, page, limit),
  });
});

export const getObservation = asyncHandler(async (req, res) => {
  const observation = await prisma.behaviorObservation.findFirst({
    where: {
      id: req.params.observationId,
      child: { parentId: req.mother.id },
    },
    include: {
      child: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          dateOfBirth: true,
        },
      },
    },
  });

  if (!observation) throw new AppError(404, "NOT_FOUND");
  sendSuccess(res, observation);
});
