import prisma from "../config/database.js";
import {
  parseDateTime,
  requireOwnedChild,
  splitFullName,
} from "../utils/mother.js";
import { withChildProfile } from "../utils/enums.js";
import { AppError, asyncHandler, sendSuccess } from "../utils/response.js";

const childDetailInclude = {
  parent: { select: { id: true, fullName: true, email: true, phone: true } },
  _count: {
    select: {
      childMilestones: true,
      observations: true,
      bookings: true,
      consents: true,
      activityAssignments: true,
    },
  },
};

const parseBirthDate = (value) => {
  let date;
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split("-").map(Number);
    date = new Date(year, month - 1, day);
  } else {
    date = parseDateTime(value);
  }

  const today = new Date();
  if (date > today) throw new AppError(400, "VALIDATION_ERROR");
  if (date < new Date("1900-01-01")) throw new AppError(400, "VALIDATION_ERROR");
  return date;
};

const resolveName = (body) => {
  if (body.fullName && body.fullName.trim()) return splitFullName(body.fullName);
  if (body.firstName && body.firstName.trim()) {
    return {
      firstName: body.firstName.trim(),
      lastName: (body.lastName || "").trim(),
    };
  }
  throw new AppError(400, "VALIDATION_ERROR");
};

export const createChild = asyncHandler(async (req, res) => {
  const name = resolveName(req.body);
  const birthDateValue = req.body.birthDate ?? req.body.dateOfBirth;
  if (!birthDateValue) throw new AppError(400, "VALIDATION_ERROR");

  const child = await prisma.child.create({
    data: {
      ...name,
      dateOfBirth: parseBirthDate(birthDateValue),
      gender: req.body.gender || null,
      photoUrl: req.body.photoUrl || null,
      parentId: req.mother.id,
    },
    include: childDetailInclude,
  });

  sendSuccess(res, withChildProfile(child), 201);
});

export const listChildren = asyncHandler(async (req, res) => {
  const children = await prisma.child.findMany({
    where: { parentId: req.mother.id },
    include: childDetailInclude,
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
  });

  sendSuccess(res, children.map(withChildProfile));
});

export const getChild = asyncHandler(async (req, res) => {
  const child = await prisma.child.findFirst({
    where: { id: req.params.childId, parentId: req.mother.id },
    include: childDetailInclude,
  });
  if (!child) throw new AppError(404, "NOT_FOUND");

  sendSuccess(res, withChildProfile(child));
});

export const updateChild = asyncHandler(async (req, res) => {
  const child = await requireOwnedChild(req.mother.id, req.params.childId);

  const data = {};

  if (req.body.fullName !== undefined) {
    Object.assign(data, resolveName(req.body));
  } else {
    if (req.body.firstName !== undefined) data.firstName = req.body.firstName.trim();
    if (req.body.lastName !== undefined) data.lastName = req.body.lastName.trim();
  }

  const birthDateValue = req.body.birthDate ?? req.body.dateOfBirth;
  if (birthDateValue !== undefined) data.dateOfBirth = parseBirthDate(birthDateValue);
  if (req.body.gender !== undefined) data.gender = req.body.gender || null;
  if (req.body.photoUrl !== undefined) data.photoUrl = req.body.photoUrl || null;

  if (Object.keys(data).length === 0) throw new AppError(400, "VALIDATION_ERROR");

  const updated = await prisma.child.update({
    where: { id: child.id },
    data,
    include: childDetailInclude,
  });

  sendSuccess(res, withChildProfile(updated));
});

export const deleteChild = asyncHandler(async (req, res) => {
  const child = await requireOwnedChild(req.mother.id, req.params.childId);

  const [bookings, consents, notes, assignments] = await Promise.all([
    prisma.booking.count({ where: { childId: child.id } }),
    prisma.consent.count({ where: { childId: child.id } }),
    prisma.clinicalNote.count({ where: { childId: child.id } }),
    prisma.activityAssignment.count({ where: { childId: child.id } }),
  ]);

  if (bookings + consents + notes + assignments > 0) {
    throw new AppError(409, "CHILD_HAS_DEPENDENCIES");
  }

  await prisma.$transaction([
    prisma.childMilestone.deleteMany({ where: { childId: child.id } }),
    prisma.behaviorObservation.deleteMany({ where: { childId: child.id } }),
    prisma.assessmentScore.deleteMany({ where: { childId: child.id } }),
    prisma.triageRecord.deleteMany({ where: { childId: child.id } }),
    prisma.child.delete({ where: { id: child.id } }),
  ]);

  sendSuccess(res, { id: child.id, deleted: true });
});
