import prisma from "../config/database.js";
import {
  assertOwnedCustomActivity,
  buildActivityData,
  buildActivityWhere,
  createOwnedActivity,
  getAccessibleActivity,
  serializeActivity,
} from "../services/activity.service.js";
import { asyncHandler, sendSuccess } from "../utils/response.js";

export const listActivityLibrary = asyncHandler(async (req, res) => {
  const activities = await prisma.activity.findMany({
    where: buildActivityWhere(req),
    orderBy: [{ isGlobal: "desc" }, { title: "asc" }],
  });

  sendSuccess(res, activities.map(serializeActivity));
});

export const getActivityLibraryItem = asyncHandler(async (req, res) => {
  const activity = await getAccessibleActivity(req.params.id, req.specialist.id);
  sendSuccess(res, serializeActivity(activity));
});

export const createCustomActivity = asyncHandler(async (req, res) => {
  const activity = await createOwnedActivity(
    prisma,
    req.specialist.id,
    req.body,
  );

  sendSuccess(res, serializeActivity(activity), 201);
});

export const updateCustomActivity = asyncHandler(async (req, res) => {
  const activity = await getAccessibleActivity(req.params.id, req.specialist.id);
  assertOwnedCustomActivity(activity, req.specialist.id);

  const data = buildActivityData(req.body, { partial: true });
  if (Object.keys(data).length === 0) {
    sendSuccess(res, serializeActivity(activity));
    return;
  }

  const updated = await prisma.activity.update({
    where: { id: activity.id },
    data,
  });

  sendSuccess(res, serializeActivity(updated));
});

export const deactivateCustomActivity = asyncHandler(async (req, res) => {
  const activity = await getAccessibleActivity(req.params.id, req.specialist.id);
  assertOwnedCustomActivity(activity, req.specialist.id);

  const updated = await prisma.activity.update({
    where: { id: activity.id },
    data: { isActive: false },
  });

  sendSuccess(res, serializeActivity(updated));
});
