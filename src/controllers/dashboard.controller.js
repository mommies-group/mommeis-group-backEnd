import prisma from "../config/database.js";
import { getAuthorizedChildIds } from "../utils/access.js";
import { BOOKING_STATUS_ENUM } from "../utils/enums.js";
import { asyncHandler, sendSuccess } from "../utils/response.js";

export const getDashboard = asyncHandler(async (req, res) => {
  const specialistId = req.specialist.id;
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const startOfTomorrow = new Date(startOfToday);
  startOfTomorrow.setDate(startOfTomorrow.getDate() + 1);

  const authorizedChildIds = await getAuthorizedChildIds(specialistId);

  const [todaySessions, pendingBookingRequests, upcomingAppointments, notes, activities] =
    await Promise.all([
      prisma.booking.count({
        where: {
          specialistId,
          status: "CONFIRMED",
          scheduledAt: { gte: startOfToday, lt: startOfTomorrow },
        },
      }),
      prisma.booking.count({ where: { specialistId, status: "PENDING" } }),
      prisma.booking.findMany({
        where: {
          specialistId,
          childId: { in: authorizedChildIds },
          status: { in: ["CONFIRMED", "RESCHEDULE_PENDING"] },
          scheduledAt: { gte: new Date() },
        },
        include: {
          child: { select: { id: true, firstName: true, lastName: true } },
        },
        orderBy: { scheduledAt: "asc" },
        take: 5,
      }),
      prisma.clinicalNote.findMany({
        where: { specialistId, childId: { in: authorizedChildIds } },
        select: {
          id: true,
          createdAt: true,
          child: { select: { firstName: true, lastName: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 5,
      }),
      prisma.activityAssignment.findMany({
        where: {
          specialistId,
          childId: { in: authorizedChildIds },
          retractedAt: null,
        },
        select: {
          id: true,
          activity: { select: { title: true } },
          createdAt: true,
          child: { select: { firstName: true, lastName: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 5,
      }),
    ]);

  const recentActivities = [
    ...notes.map((note) => ({
      id: note.id,
      type: "NOTE",
      title: `Clinical note - ${note.child.firstName} ${note.child.lastName}`,
      createdAt: note.createdAt,
    })),
    ...activities.map((activity) => ({
      id: activity.id,
      type: "ACTIVITY",
      title: activity.activity.title,
      createdAt: activity.createdAt,
    })),
  ]
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 5);

  sendSuccess(res, {
    todaySessions,
    pendingBookingRequests,
    activePatients: authorizedChildIds.length,
    upcomingAppointments: upcomingAppointments.map((booking) => ({
      id: booking.id,
      status: booking.status,
      statusEnum: BOOKING_STATUS_ENUM,
      scheduledAt: booking.scheduledAt,
      child: booking.child,
    })),
    recentActivities,
  });
});
