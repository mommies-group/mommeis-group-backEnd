import prisma from "../config/database.js";
import {
  confirmPlanPayment,
  motherApprovePlan,
  motherDeclinePlan,
  motherRequestModification,
  treatmentPlanInclude,
} from "../services/treatmentPlan.service.js";
import {
  TREATMENT_PLAN_STATUS_ENUM,
  withInvoiceStatus,
  withTreatmentPlanStatus,
} from "../utils/enums.js";
import { paginationMeta, parsePagination } from "../utils/mother.js";
import { AppError, asyncHandler, sendSuccess } from "../utils/response.js";

export const listMotherPlans = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const { childId, status } = req.query;

  if (status && !TREATMENT_PLAN_STATUS_ENUM.includes(status)) {
    throw new AppError(400, "VALIDATION_ERROR");
  }

  const where = {
    parentId: req.mother.id,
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

export const getMotherPlan = asyncHandler(async (req, res) => {
  const plan = await prisma.treatmentPlan.findFirst({
    where: { id: req.params.id, parentId: req.mother.id },
    include: treatmentPlanInclude,
  });

  if (!plan) throw new AppError(404, "NOT_FOUND");

  sendSuccess(res, withTreatmentPlanStatus(plan));
});

export const approveMotherPlan = asyncHandler(async (req, res) => {
  const updated = await motherApprovePlan({
    planId: req.params.id,
    motherId: req.mother.id,
  });

  sendSuccess(res, withTreatmentPlanStatus(updated));
});

export const requestModification = asyncHandler(async (req, res) => {
  const { reason, requestedChanges } = req.body;
  if (!reason && !requestedChanges) {
    throw new AppError(400, "VALIDATION_ERROR");
  }

  const updated = await motherRequestModification({
    planId: req.params.id,
    motherId: req.mother.id,
    reason,
    requestedChanges,
  });

  sendSuccess(res, withTreatmentPlanStatus(updated));
});

export const declineMotherPlan = asyncHandler(async (req, res) => {
  const updated = await motherDeclinePlan({
    planId: req.params.id,
    motherId: req.mother.id,
    reason: req.body.reason,
  });

  sendSuccess(res, withTreatmentPlanStatus(updated));
});

export const getMotherPlanInvoice = asyncHandler(async (req, res) => {
  const invoice = await prisma.invoice.findFirst({
    where: {
      treatmentPlanId: req.params.id,
      parentId: req.mother.id,
    },
    include: {
      payments: { orderBy: { createdAt: "desc" } },
    },
  });

  if (!invoice) throw new AppError(404, "NOT_FOUND");

  sendSuccess(res, withInvoiceStatus(invoice));
});

export const payMotherPlan = asyncHandler(async (req, res) => {
  const { paymentMethod, transactionReference } = req.body;

  const result = await confirmPlanPayment({
    planId: req.params.id,
    motherId: req.mother.id,
    paymentMethod: paymentMethod || "MOCK_GATEWAY",
    transactionReference,
  });

  sendSuccess(res, {
    plan: withTreatmentPlanStatus(result.plan),
    payment: result.payment,
  });
});
