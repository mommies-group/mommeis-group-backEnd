import prisma from "../config/database.js";
import {
  cancelTreatmentPlan,
  completeTreatmentSession,
  createTreatmentPlan,
  noShowTreatmentSession,
  submitPlanToMother,
  treatmentPlanInclude,
  updateDraftPlan,
} from "../services/treatmentPlan.service.js";
import {
  TREATMENT_PLAN_STATUS_ENUM,
  withInvoiceStatus,
  withTreatmentPlanStatus,
  withTreatmentSessionStatus,
} from "../utils/enums.js";
import { paginationMeta, parsePagination } from "../utils/mother.js";
import { AppError, asyncHandler, sendSuccess } from "../utils/response.js";

export const createPlan = asyncHandler(async (req, res) => {
  const plan = await createTreatmentPlan({
    specialistId: req.specialist.id,
    childId: req.body.childId,
    consultationBookingId: req.body.consultationBookingId,
    title: req.body.title,
    description: req.body.description,
    treatmentGoals: req.body.treatmentGoals || req.body.goals,
    totalSessions: req.body.totalSessions,
    sessionDurationMinutes: req.body.sessionDurationMinutes,
    sessionFee: req.body.sessionFee,
    currency: req.body.currency,
    discount: req.body.discount,
    sessions: req.body.sessions || [],
  });

  sendSuccess(res, withTreatmentPlanStatus(plan), 201);
});

export const listPlans = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const { childId, status } = req.query;

  if (status && !TREATMENT_PLAN_STATUS_ENUM.includes(status)) {
    throw new AppError(400, "VALIDATION_ERROR");
  }

  const where = {
    specialistId: req.specialist.id,
    ...(childId ? { childId } : {}),
    ...(status ? { status } : {}),
  };

  const [total, plans] = await Promise.all([
    prisma.treatmentPlan.count({ where }),
    prisma.treatmentPlan.findMany({
      where,
      include: treatmentPlanInclude,
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
    }),
  ]);

  sendSuccess(res, {
    items: plans.map(withTreatmentPlanStatus),
    pagination: paginationMeta(total, page, limit),
  });
});

export const getPlan = asyncHandler(async (req, res) => {
  const plan = await prisma.treatmentPlan.findFirst({
    where: { id: req.params.id, specialistId: req.specialist.id },
    include: treatmentPlanInclude,
  });

  if (!plan) throw new AppError(404, "NOT_FOUND");

  sendSuccess(res, withTreatmentPlanStatus(plan));
});

export const updatePlan = asyncHandler(async (req, res) => {
  const updated = await updateDraftPlan({
    planId: req.params.id,
    specialistId: req.specialist.id,
    data: req.body,
  });

  sendSuccess(res, withTreatmentPlanStatus(updated));
});

export const submitPlan = asyncHandler(async (req, res) => {
  const updated = await submitPlanToMother({
    planId: req.params.id,
    specialistId: req.specialist.id,
  });

  sendSuccess(res, withTreatmentPlanStatus(updated));
});

export const cancelPlan = asyncHandler(async (req, res) => {
  const updated = await cancelTreatmentPlan({
    planId: req.params.id,
    actorRole: "SPECIALIST",
    actorId: req.specialist.id,
    reason: req.body.reason,
  });

  sendSuccess(res, withTreatmentPlanStatus(updated));
});

export const listSessions = asyncHandler(async (req, res) => {
  const plan = await prisma.treatmentPlan.findFirst({
    where: { id: req.params.id, specialistId: req.specialist.id },
    include: {
      sessions: {
        orderBy: { sessionNumber: "asc" },
        include: {
          booking: {
            select: {
              id: true,
              status: true,
              scheduledAt: true,
              meetingUrl: true,
              jitsiRoom: true,
            },
          },
        },
      },
    },
  });

  if (!plan) throw new AppError(404, "NOT_FOUND");

  sendSuccess(res, plan.sessions.map(withTreatmentSessionStatus));
});

export const getSession = asyncHandler(async (req, res) => {
  const session = await prisma.treatmentPlanSession.findFirst({
    where: {
      id: req.params.sessionId,
      treatmentPlanId: req.params.id,
      specialistId: req.specialist.id,
    },
    include: {
      booking: {
        select: {
          id: true,
          status: true,
          scheduledAt: true,
          meetingUrl: true,
          jitsiRoom: true,
        },
      },
      treatmentPlan: {
        select: {
          id: true,
          title: true,
          status: true,
        },
      },
    },
  });

  if (!session) throw new AppError(404, "NOT_FOUND");

  sendSuccess(res, withTreatmentSessionStatus(session));
});

export const completeSession = asyncHandler(async (req, res) => {
  const result = await completeTreatmentSession({
    sessionId: req.params.sessionId || req.params.id,
    specialistId: req.specialist.id,
    completionNote: req.body.note,
  });

  sendSuccess(res, {
    session: withTreatmentSessionStatus(result.session),
    plan: withTreatmentPlanStatus(result.plan),
  });
});

export const noShowSession = asyncHandler(async (req, res) => {
  const result = await noShowTreatmentSession({
    sessionId: req.params.sessionId || req.params.id,
    specialistId: req.specialist.id,
    note: req.body.note,
  });

  sendSuccess(res, {
    session: withTreatmentSessionStatus(result.session),
    plan: withTreatmentPlanStatus(result.plan),
  });
});

export const getPlanInvoice = asyncHandler(async (req, res) => {
  const invoice = await prisma.invoice.findFirst({
    where: {
      treatmentPlanId: req.params.id,
      specialistId: req.specialist.id,
    },
    include: {
      payments: { orderBy: { createdAt: "desc" } },
    },
  });

  if (!invoice) throw new AppError(404, "NOT_FOUND");

  sendSuccess(res, withInvoiceStatus(invoice));
});
