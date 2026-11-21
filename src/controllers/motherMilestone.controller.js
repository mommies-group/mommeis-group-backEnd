import prisma from "../config/database.js";
import { parseDateTime, requireOwnedChild } from "../utils/mother.js";
import { AppError, asyncHandler, sendSuccess } from "../utils/response.js";

const catalogWhere = (query) => {
  const where = { isActive: true };

  if (query.domain) where.domain = { equals: query.domain, mode: "insensitive" };
  if (query.search) {
    where.OR = [
      { title: { contains: query.search, mode: "insensitive" } },
      { description: { contains: query.search, mode: "insensitive" } },
    ];
  }

  if (query.ageMonths !== undefined) {
    const ageMonths = Number(query.ageMonths);
    if (!Number.isInteger(ageMonths) || ageMonths < 0 || ageMonths > 216) {
      throw new AppError(400, "VALIDATION_ERROR");
    }
    where.AND = [
      { OR: [{ minAgeMonths: null }, { minAgeMonths: { lte: ageMonths } }] },
      { OR: [{ maxAgeMonths: null }, { maxAgeMonths: { gte: ageMonths } }] },
    ];
  }

  return where;
};

const flattenChildMilestone = (record) => ({
  id: record.id,
  childMilestoneId: record.id,
  milestoneId: record.milestoneId,
  title: record.milestone.title,
  description: record.milestone.description,
  domain: record.milestone.domain,
  minAgeMonths: record.milestone.minAgeMonths,
  maxAgeMonths: record.milestone.maxAgeMonths,
  achieved: record.achieved,
  achievedAt: record.achievedAt,
  notes: record.notes,
});

export const listMilestoneCatalog = asyncHandler(async (req, res) => {
  const milestones = await prisma.milestone.findMany({
    where: catalogWhere(req.query),
    orderBy: [
      { domain: "asc" },
      { minAgeMonths: { sort: "asc", nulls: "first" } },
      { title: "asc" },
    ],
  });

  sendSuccess(res, milestones);
});

export const getChildMilestones = asyncHandler(async (req, res) => {
  const child = await requireOwnedChild(req.mother.id, req.params.childId);

  const [catalog, records] = await Promise.all([
    prisma.milestone.findMany({
      where: catalogWhere(req.query),
      orderBy: [
        { domain: "asc" },
        { minAgeMonths: { sort: "asc", nulls: "first" } },
        { title: "asc" },
      ],
    }),
    prisma.childMilestone.findMany({
      where: { childId: child.id },
      include: { milestone: true },
    }),
  ]);

  const byMilestone = new Map(records.map((record) => [record.milestoneId, record]));

  let milestones = catalog.map((milestone) => {
    const record = byMilestone.get(milestone.id);
    return {
      childMilestoneId: record?.id || null,
      milestoneId: milestone.id,
      title: milestone.title,
      description: milestone.description,
      domain: milestone.domain,
      minAgeMonths: milestone.minAgeMonths,
      maxAgeMonths: milestone.maxAgeMonths,
      achieved: record?.achieved || false,
      achievedAt: record?.achievedAt || null,
      notes: record?.notes || null,
    };
  });

  if (req.query.status === "achieved") {
    milestones = milestones.filter((milestone) => milestone.achieved);
  } else if (req.query.status === "pending") {
    milestones = milestones.filter((milestone) => !milestone.achieved);
  }

  const achieved = milestones.filter((milestone) => milestone.achieved).length;

  sendSuccess(res, {
    childId: child.id,
    summary: {
      total: milestones.length,
      achieved,
      pending: milestones.length - achieved,
    },
    milestones,
  });
});

export const upsertChildMilestone = asyncHandler(async (req, res) => {
  const child = await requireOwnedChild(req.mother.id, req.params.childId);

  const milestone = await prisma.milestone.findFirst({
    where: { id: req.params.milestoneId, isActive: true },
  });
  if (!milestone) throw new AppError(404, "NOT_FOUND");

  const existing = await prisma.childMilestone.findUnique({
    where: {
      childId_milestoneId: {
        childId: child.id,
        milestoneId: milestone.id,
      },
    },
  });

  const now = new Date();
  let achieved = true;
  if (req.body.achieved !== undefined) achieved = req.body.achieved === true;
  else if (req.body.achievedAt !== undefined) achieved = req.body.achievedAt !== null;

  let achievedAt = null;
  if (achieved) {
    if (req.body.achievedAt !== undefined && req.body.achievedAt !== null) {
      achievedAt = parseDateTime(req.body.achievedAt);
    } else if (existing?.achievedAt) {
      achievedAt = existing.achievedAt;
    } else {
      achievedAt = now;
    }

    if (achievedAt.getTime() > now.getTime()) {
      throw new AppError(400, "VALIDATION_ERROR");
    }
  }

  const notes =
    req.body.notes !== undefined
      ? req.body.notes
        ? req.body.notes.trim()
        : null
      : existing?.notes || null;

  const record = await prisma.childMilestone.upsert({
    where: {
      childId_milestoneId: {
        childId: child.id,
        milestoneId: milestone.id,
      },
    },
    create: {
      childId: child.id,
      milestoneId: milestone.id,
      achieved,
      achievedAt,
      notes,
    },
    update: { achieved, achievedAt, notes },
    include: { milestone: true },
  });

  sendSuccess(res, flattenChildMilestone(record));
});
