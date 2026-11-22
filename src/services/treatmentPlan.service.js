import { Prisma } from "../config/database.js";
import prisma from "../config/database.js";
import { assertSlotIsBookable, normalizeDuration } from "./slots.service.js";
import { requirePatientAccess } from "../utils/access.js";
import {
  ACTIVE_BOOKING_STATUSES,
  TREATMENT_PLAN_STATUS_ENUM,
} from "../utils/enums.js";
import { AppError } from "../utils/response.js";
import { requireOwnedChild } from "../utils/mother.js";

const DEFAULT_DURATION = 30;
const TX_OPTIONS = { timeout: 30000, maxWait: 15000 };

// Bookings that can legitimately be linked as the plan's consultation.
// Plan-session bookings are excluded because they are generated after the plan.
const CONSULTATION_BOOKING_STATUSES = ["COMPLETED", "CONFIRMED"];

/**
 * Resolve the booking a treatment plan should be linked to.
 *
 * - An explicit consultationBookingId wins when it belongs to this
 *   specialist/child relationship and is not a generated plan-session booking.
 * - Otherwise the first COMPLETED consultation booking is selected (oldest
 *   completion first), which represents the initial consultation that led to
 *   the plan.
 */
export const resolveConsultationBookingId = async (
  client,
  { specialistId, childId, consultationBookingId },
) => {
  const consultationScope = {
    specialistId,
    childId,
    treatmentPlanId: null,
    treatmentPlanSessionId: null,
  };

  const provided =
    consultationBookingId !== undefined &&
    consultationBookingId !== null &&
    consultationBookingId !== "";

  if (provided) {
    const booking = await client.booking.findFirst({
      where: {
        ...consultationScope,
        id: consultationBookingId,
        status: { in: CONSULTATION_BOOKING_STATUSES },
      },
      select: { id: true },
    });
    if (!booking) throw new AppError(403, "NO_ELIGIBLE_CONSULTATION");
    return booking.id;
  }

  const firstCompleted = await client.booking.findFirst({
    where: { ...consultationScope, status: "COMPLETED" },
    select: { id: true },
    orderBy: [
      { completedAt: "asc" },
      { requestedAt: "asc" },
      { createdAt: "asc" },
    ],
  });

  return firstCompleted?.id || null;
};

export const treatmentPlanInclude = {
  consultationBooking: {
    select: {
      id: true,
      status: true,
      requestedAt: true,
      scheduledAt: true,
      completedAt: true,
    },
  },
  specialist: {
    select: {
      id: true,
      fullName: true,
      specialty: true,
      bio: true,
      profileImageUrl: true,
      phone: true,
      email: true,
      consultationFee: true,
      sessionFee: true,
      currency: true,
      verificationStatus: true,
    },
  },
  child: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      dateOfBirth: true,
      gender: true,
      photoUrl: true,
      parentId: true,
    },
  },
  parent: {
    select: {
      id: true,
      fullName: true,
      email: true,
      phone: true,
    },
  },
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
  invoices: {
    orderBy: { createdAt: "desc" },
    include: {
      payments: {
        orderBy: { createdAt: "desc" },
      },
    },
  },
  revisionHistory: {
    orderBy: { createdAt: "desc" },
    take: 20,
  },
};

const overlaps = (aStart, aEnd, bStart, bEnd) =>
  aStart.getTime() < bEnd.getTime() && bStart.getTime() < aEnd.getTime();

export const calculatePlanTotals = ({
  sessionFee,
  totalSessions,
  discount = 0,
}) => {
  const fee = Number(sessionFee);
  const count = Number(totalSessions);
  const disc = Number(discount || 0);

  if (!Number.isInteger(fee) || fee < 0) {
    throw new AppError(400, "INVALID_SESSION_FEE");
  }
  if (!Number.isInteger(count) || count < 1) {
    throw new AppError(400, "INVALID_SESSION_COUNT");
  }
  if (!Number.isInteger(disc) || disc < 0) {
    throw new AppError(400, "INVALID_DISCOUNT");
  }

  const subtotal = fee * count;
  if (disc > subtotal) {
    throw new AppError(400, "DISCOUNT_EXCEEDS_SUBTOTAL");
  }

  const totalAmount = subtotal - disc;
  return { sessionFee: fee, totalSessions: count, subtotal, discount: disc, totalAmount };
};

export const assertValidSessionsSchedule = async ({
  specialistId,
  childId,
  sessions,
  sessionDurationMinutes = DEFAULT_DURATION,
  db = prisma,
}) => {
  if (!Array.isArray(sessions) || sessions.length === 0) {
    throw new AppError(400, "VALIDATION_ERROR");
  }

  const duration = normalizeDuration(sessionDurationMinutes);
  const seenNumbers = new Set();
  const parsedSessions = [];

  for (const item of sessions) {
    const sessionNum = Number(item.sessionNumber);
    if (!Number.isInteger(sessionNum) || sessionNum < 1) {
      throw new AppError(400, "INVALID_SESSION_NUMBER");
    }
    if (seenNumbers.has(sessionNum)) {
      throw new AppError(409, "DUPLICATE_SESSION_NUMBER");
    }
    seenNumbers.add(sessionNum);

    const scheduledAt = new Date(item.scheduledAt);
    if (Number.isNaN(scheduledAt.getTime())) {
      throw new AppError(400, "INVALID_SESSION_DATE");
    }
    if (scheduledAt <= new Date()) {
      throw new AppError(409, "SLOT_IN_PAST");
    }

    const sessionDuration = item.durationMinutes
      ? normalizeDuration(item.durationMinutes)
      : duration;
    const end = new Date(scheduledAt.getTime() + sessionDuration * 60 * 1000);

    parsedSessions.push({
      sessionNumber: sessionNum,
      scheduledAt,
      durationMinutes: sessionDuration,
      end,
      notes: item.notes?.trim() || null,
    });
  }

  // Check internal overlaps within the proposed plan
  for (let i = 0; i < parsedSessions.length; i++) {
    for (let j = i + 1; j < parsedSessions.length; j++) {
      if (
        overlaps(
          parsedSessions[i].scheduledAt,
          parsedSessions[i].end,
          parsedSessions[j].scheduledAt,
          parsedSessions[j].end,
        )
      ) {
        throw new AppError(409, "INTERNAL_SCHEDULE_CONFLICT");
      }
    }
  }

  // The specialist may schedule outside their own availability window; only
  // real booking conflicts are rejected here.
  for (const session of parsedSessions) {
    await assertSlotIsBookable({
      db,
      specialistId,
      childId,
      scheduledAt: session.scheduledAt,
      durationMinutes: session.durationMinutes,
      enforceAvailability: false,
    });
  }

  // Sort by sessionNumber
  parsedSessions.sort((a, b) => a.sessionNumber - b.sessionNumber);

  return parsedSessions;
};

export const createTreatmentPlan = async ({
  specialistId,
  childId,
  consultationBookingId,
  title,
  description,
  treatmentGoals,
  totalSessions,
  sessionDurationMinutes = DEFAULT_DURATION,
  sessionFee,
  currency,
  discount = 0,
  sessions = [],
}) => {
  // Validate specialist has patient access (consent check)
  const child = await requirePatientAccess(specialistId, childId);
  const parentId = child.parentId;

  // Link to the explicit consultation booking when valid, otherwise to the
  // first COMPLETED consultation booking for this specialist/child pair.
  const linkedConsultationBookingId = await resolveConsultationBookingId(
    prisma,
    { specialistId, childId, consultationBookingId },
  );

  const specialist = await prisma.specialist.findUnique({
    where: { id: specialistId },
    select: { sessionFee: true, consultationFee: true, currency: true },
  });
  if (!specialist) throw new AppError(404, "NOT_FOUND");

  const effectiveFee =
    sessionFee !== undefined
      ? Number(sessionFee)
      : specialist.sessionFee > 0
      ? specialist.sessionFee
      : specialist.consultationFee;

  const effectiveCurrency = currency?.trim().toUpperCase() || specialist.currency || "EGP";

  const totals = calculatePlanTotals({
    sessionFee: effectiveFee,
    totalSessions,
    discount,
  });

  const duration = normalizeDuration(sessionDurationMinutes);

  let validatedSessions = [];
  if (sessions && sessions.length > 0) {
    if (sessions.length > totals.totalSessions) {
      throw new AppError(400, "TOO_MANY_SESSIONS");
    }
    validatedSessions = await assertValidSessionsSchedule({
      specialistId,
      childId,
      sessions,
      sessionDurationMinutes: duration,
      db: prisma,
    });
  }

  const startDate = validatedSessions.length > 0 ? validatedSessions[0].scheduledAt : null;
  const endDate =
    validatedSessions.length > 0
      ? validatedSessions[validatedSessions.length - 1].scheduledAt
      : null;

  return prisma.$transaction(async (tx) => {
    const plan = await tx.treatmentPlan.create({
      data: {
        specialistId,
        childId,
        parentId,
        consultationBookingId: linkedConsultationBookingId,
        title: title.trim(),
        description: description?.trim() || null,
        treatmentGoals: treatmentGoals?.trim() || null,
        totalSessions: totals.totalSessions,
        sessionDurationMinutes: duration,
        sessionFee: totals.sessionFee,
        currency: effectiveCurrency,
        subtotal: totals.subtotal,
        discount: totals.discount,
        totalAmount: totals.totalAmount,
        startDate,
        endDate,
        status: "DRAFT",
        sessions: {
          create: validatedSessions.map((s) => ({
            sessionNumber: s.sessionNumber,
            specialistId,
            childId,
            scheduledAt: s.scheduledAt,
            durationMinutes: s.durationMinutes,
            sessionFee: totals.sessionFee,
            currency: effectiveCurrency,
            status: "SCHEDULED",
            notes: s.notes,
          })),
        },
        revisionHistory: {
          create: {
            action: "CREATE_PLAN",
            fromStatus: null,
            toStatus: "DRAFT",
            actorRole: "SPECIALIST",
            actorId: specialistId,
            note: "Treatment plan created in draft",
          },
        },
      },
      include: treatmentPlanInclude,
    });

    return plan;
  }, TX_OPTIONS);
};

export const updateDraftPlan = async ({
  planId,
  specialistId,
  data,
}) => {
  const plan = await prisma.treatmentPlan.findFirst({
    where: { id: planId, specialistId },
    include: { sessions: true },
  });
  if (!plan) throw new AppError(404, "NOT_FOUND");

  if (!["DRAFT", "MODIFICATION_REQUESTED"].includes(plan.status)) {
    throw new AppError(409, "CANNOT_EDIT_SUBMITTED_PLAN");
  }

  const totalSessions = data.totalSessions ? Number(data.totalSessions) : plan.totalSessions;
  const sessionFee = data.sessionFee !== undefined ? Number(data.sessionFee) : plan.sessionFee;
  const discount = data.discount !== undefined ? Number(data.discount) : plan.discount;
  const duration = data.sessionDurationMinutes
    ? normalizeDuration(data.sessionDurationMinutes)
    : plan.sessionDurationMinutes;
  const currency = data.currency ? data.currency.trim().toUpperCase() : plan.currency;

  // `goals` is accepted as a legacy alias of `treatmentGoals`.
  const treatmentGoals =
    data.treatmentGoals !== undefined ? data.treatmentGoals : data.goals;

  const nextStatus = data.status !== undefined ? data.status : plan.status;
  if (!TREATMENT_PLAN_STATUS_ENUM.includes(nextStatus)) {
    throw new AppError(400, "VALIDATION_ERROR");
  }

  const totals = calculatePlanTotals({ sessionFee, totalSessions, discount });

  let validatedSessions = null;
  if (data.sessions !== undefined) {
    if (data.sessions.length > totals.totalSessions) {
      throw new AppError(400, "TOO_MANY_SESSIONS");
    }
    validatedSessions = await assertValidSessionsSchedule({
      specialistId,
      childId: plan.childId,
      sessions: data.sessions,
      sessionDurationMinutes: duration,
      db: prisma,
    });
  }

  return prisma.$transaction(async (tx) => {
    if (validatedSessions !== null) {
      await tx.treatmentPlanSession.deleteMany({
        where: { treatmentPlanId: plan.id },
      });

      await tx.treatmentPlanSession.createMany({
        data: validatedSessions.map((s) => ({
          treatmentPlanId: plan.id,
          sessionNumber: s.sessionNumber,
          specialistId,
          childId: plan.childId,
          scheduledAt: s.scheduledAt,
          durationMinutes: s.durationMinutes,
          sessionFee: totals.sessionFee,
          currency,
          status: "SCHEDULED",
          notes: s.notes,
        })),
      });
    }

    const startDate =
      validatedSessions !== null && validatedSessions.length > 0
        ? validatedSessions[0].scheduledAt
        : plan.startDate;
    const endDate =
      validatedSessions !== null && validatedSessions.length > 0
        ? validatedSessions[validatedSessions.length - 1].scheduledAt
        : plan.endDate;

    const updated = await tx.treatmentPlan.update({
      where: { id: plan.id },
      data: {
        ...(data.title ? { title: data.title.trim() } : {}),
        ...(data.description !== undefined ? { description: data.description?.trim() || null } : {}),
        ...(treatmentGoals !== undefined
          ? { treatmentGoals: treatmentGoals?.trim() || null }
          : {}),
        status: nextStatus,
        totalSessions: totals.totalSessions,
        sessionDurationMinutes: duration,
        sessionFee: totals.sessionFee,
        currency,
        subtotal: totals.subtotal,
        discount: totals.discount,
        totalAmount: totals.totalAmount,
        startDate,
        endDate,
        revisionHistory: {
          create: {
            action: "UPDATE_PLAN",
            fromStatus: plan.status,
            toStatus: nextStatus,
            actorRole: "SPECIALIST",
            actorId: specialistId,
            note: "Specialist updated draft details or schedule",
          },
        },
      },
      include: treatmentPlanInclude,
    });

    return updated;
  }, TX_OPTIONS);
};

export const submitPlanToMother = async ({ planId, specialistId }) => {
  const plan = await prisma.treatmentPlan.findFirst({
    where: { id: planId, specialistId },
    include: { sessions: true },
  });
  if (!plan) throw new AppError(404, "NOT_FOUND");

  if (!["DRAFT", "MODIFICATION_REQUESTED"].includes(plan.status)) {
    throw new AppError(409, "INVALID_PLAN_STATE");
  }

  // Doctor must manually schedule ALL sessions before submitting to mother
  if (plan.sessions.length !== plan.totalSessions) {
    throw new AppError(400, "ALL_SESSIONS_REQUIRED");
  }

  // Only re-check conflicts and the future date; availability windows are
  // informational for the specialist and must not block submission.
  for (const session of plan.sessions) {
    await assertSlotIsBookable({
      db: prisma,
      specialistId,
      childId: plan.childId,
      scheduledAt: session.scheduledAt,
      durationMinutes: session.durationMinutes,
      enforceAvailability: false,
    });
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.treatmentPlan.update({
      where: { id: plan.id },
      data: {
        status: "PENDING_MOTHER_APPROVAL",
        revisionHistory: {
          create: {
            action: "SUBMIT_TO_MOTHER",
            fromStatus: plan.status,
            toStatus: "PENDING_MOTHER_APPROVAL",
            actorRole: "SPECIALIST",
            actorId: specialistId,
            note: "Plan submitted to mother for approval",
          },
        },
      },
      include: treatmentPlanInclude,
    });

    return updated;
  }, TX_OPTIONS);
};

export const motherApprovePlan = async ({ planId, motherId }) => {
  const plan = await prisma.treatmentPlan.findFirst({
    where: { id: planId, parentId: motherId },
    include: { sessions: true, invoices: true },
  });
  if (!plan) throw new AppError(404, "NOT_FOUND");

  if (plan.status !== "PENDING_MOTHER_APPROVAL") {
    throw new AppError(409, "INVALID_PLAN_STATE");
  }

  return prisma.$transaction(async (tx) => {
    // Generate invoice if not already generated
    let invoice = plan.invoices.find((inv) => inv.status !== "CANCELLED");
    if (!invoice) {
      const invoiceNumber = `INV-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;
      invoice = await tx.invoice.create({
        data: {
          invoiceNumber,
          treatmentPlanId: plan.id,
          parentId: plan.parentId,
          childId: plan.childId,
          specialistId: plan.specialistId,
          sessionCount: plan.totalSessions,
          sessionFee: plan.sessionFee,
          subtotal: plan.subtotal,
          discount: plan.discount,
          totalAmount: plan.totalAmount,
          currency: plan.currency,
          status: "ISSUED",
          paymentStatus: "UNPAID",
        },
      });
    }

    const updated = await tx.treatmentPlan.update({
      where: { id: plan.id },
      data: {
        status: "PENDING_PAYMENT",
        approvedAt: new Date(),
        revisionHistory: {
          create: {
            action: "MOTHER_APPROVED",
            fromStatus: "PENDING_MOTHER_APPROVAL",
            toStatus: "PENDING_PAYMENT",
            actorRole: "MOTHER",
            actorId: motherId,
            note: "Mother approved treatment plan schedule and pricing",
          },
        },
      },
      include: treatmentPlanInclude,
    });

    return updated;
  }, TX_OPTIONS);
};

export const motherRequestModification = async ({
  planId,
  motherId,
  reason,
  requestedChanges,
}) => {
  const plan = await prisma.treatmentPlan.findFirst({
    where: { id: planId, parentId: motherId },
  });
  if (!plan) throw new AppError(404, "NOT_FOUND");

  if (plan.status !== "PENDING_MOTHER_APPROVAL") {
    throw new AppError(409, "INVALID_PLAN_STATE");
  }

  const message = [reason, requestedChanges].filter(Boolean).join(" - ") || "Modification requested";

  return prisma.$transaction(async (tx) => {
    const updated = await tx.treatmentPlan.update({
      where: { id: plan.id },
      data: {
        status: "MODIFICATION_REQUESTED",
        motherModificationRequest: message,
        modificationRequestedAt: new Date(),
        revisionHistory: {
          create: {
            action: "MOTHER_REQUESTED_MODIFICATION",
            fromStatus: "PENDING_MOTHER_APPROVAL",
            toStatus: "MODIFICATION_REQUESTED",
            actorRole: "MOTHER",
            actorId: motherId,
            note: message,
          },
        },
      },
      include: treatmentPlanInclude,
    });

    return updated;
  }, TX_OPTIONS);
};

export const motherDeclinePlan = async ({ planId, motherId, reason }) => {
  const plan = await prisma.treatmentPlan.findFirst({
    where: { id: planId, parentId: motherId },
  });
  if (!plan) throw new AppError(404, "NOT_FOUND");

  if (plan.status !== "PENDING_MOTHER_APPROVAL") {
    throw new AppError(409, "INVALID_PLAN_STATE");
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.treatmentPlan.update({
      where: { id: plan.id },
      data: {
        status: "DECLINED",
        cancellationReason: reason || "Declined by mother",
        cancelledAt: new Date(),
        revisionHistory: {
          create: {
            action: "MOTHER_DECLINED",
            fromStatus: "PENDING_MOTHER_APPROVAL",
            toStatus: "DECLINED",
            actorRole: "MOTHER",
            actorId: motherId,
            note: reason || "Mother declined treatment plan",
          },
        },
      },
      include: treatmentPlanInclude,
    });

    return updated;
  }, TX_OPTIONS);
};

export const cancelTreatmentPlan = async ({
  planId,
  actorRole,
  actorId,
  reason,
}) => {
  const where =
    actorRole === "SPECIALIST"
      ? { id: planId, specialistId: actorId }
      : { id: planId, parentId: actorId };

  const plan = await prisma.treatmentPlan.findFirst({
    where,
    include: { sessions: true },
  });
  if (!plan) throw new AppError(404, "NOT_FOUND");

  if (["COMPLETED", "CANCELLED", "DECLINED"].includes(plan.status)) {
    throw new AppError(409, "CANNOT_CANCEL_FINISHED_PLAN");
  }

  return prisma.$transaction(async (tx) => {
    // Cancel any active bookings tied to this plan
    await tx.booking.updateMany({
      where: {
        treatmentPlanId: plan.id,
        status: { in: ACTIVE_BOOKING_STATUSES },
      },
      data: {
        status: "CANCELLED",
        cancelledAt: new Date(),
        cancellationReason: reason || "Treatment plan cancelled",
      },
    });

    await tx.treatmentPlanSession.updateMany({
      where: {
        treatmentPlanId: plan.id,
        status: "SCHEDULED",
      },
      data: {
        status: "CANCELLED",
      },
    });

    const updated = await tx.treatmentPlan.update({
      where: { id: plan.id },
      data: {
        status: "CANCELLED",
        cancelledAt: new Date(),
        cancellationReason: reason || null,
        revisionHistory: {
          create: {
            action: "CANCEL_PLAN",
            fromStatus: plan.status,
            toStatus: "CANCELLED",
            actorRole,
            actorId,
            note: reason || "Treatment plan cancelled",
          },
        },
      },
      include: treatmentPlanInclude,
    });

    return updated;
  }, TX_OPTIONS);
};

export const confirmPlanPayment = async ({
  planId,
  motherId,
  paymentMethod = "MOCK_GATEWAY",
  transactionReference,
}) => {
  const plan = await prisma.treatmentPlan.findFirst({
    where: { id: planId, parentId: motherId },
    include: {
      sessions: { orderBy: { sessionNumber: "asc" } },
      invoices: { where: { paymentStatus: "UNPAID" }, take: 1 },
      specialist: true,
      child: true,
    },
  });
  if (!plan) throw new AppError(404, "NOT_FOUND");

  if (plan.status !== "PENDING_PAYMENT" && plan.status !== "APPROVED") {
    throw new AppError(409, "PLAN_NOT_READY_FOR_PAYMENT");
  }

  const invoice =
    plan.invoices[0] ||
    (await prisma.invoice.findFirst({
      where: { treatmentPlanId: plan.id, status: "ISSUED" },
    }));

  if (!invoice) {
    throw new AppError(404, "INVOICE_NOT_FOUND");
  }

  return prisma.$transaction(async (tx) => {
    const txRef =
      transactionReference ||
      `TX-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;

    // Create payment record
    const payment = await tx.payment.create({
      data: {
        invoiceId: invoice.id,
        treatmentPlanId: plan.id,
        parentId: motherId,
        amount: invoice.totalAmount,
        currency: invoice.currency,
        paymentMethod,
        transactionReference: txRef,
        status: "PAID",
        paidAt: new Date(),
      },
    });

    // Mark invoice as PAID
    await tx.invoice.update({
      where: { id: invoice.id },
      data: {
        status: "PAID",
        paymentStatus: "PAID",
        paidAt: new Date(),
      },
    });

    // Create Booking records for every planned session so they integrate
    // into the Specialist Calendar, Mother Portal, Telehealth and double-booking logic
    for (const session of plan.sessions) {
      const existingBooking = await tx.booking.findUnique({
        where: { treatmentPlanSessionId: session.id },
      });

      if (!existingBooking) {
        await tx.booking.create({
          data: {
            specialistId: plan.specialistId,
            childId: plan.childId,
            parentId: plan.parentId,
            status: "CONFIRMED",
            scheduledAt: session.scheduledAt,
            durationMinutes: session.durationMinutes,
            consultationType: "ONLINE",
            reason: `Treatment Plan: ${plan.title} - Session ${session.sessionNumber}`,
            priceSnapshot: session.sessionFee,
            currency: session.currency,
            treatmentPlanId: plan.id,
            treatmentPlanSessionId: session.id,
          },
        });
      }
    }

    // Activate the Treatment Plan
    const activated = await tx.treatmentPlan.update({
      where: { id: plan.id },
      data: {
        status: "ACTIVE",
        activatedAt: new Date(),
        revisionHistory: {
          create: {
            action: "PAYMENT_CONFIRMED_ACTIVATED",
            fromStatus: plan.status,
            toStatus: "ACTIVE",
            actorRole: "MOTHER",
            actorId: motherId,
            note: `Payment of ${invoice.totalAmount} ${invoice.currency} confirmed via ${paymentMethod}`,
          },
        },
      },
      include: treatmentPlanInclude,
    });

    return { plan: activated, payment };
  }, TX_OPTIONS);
};

export const completeTreatmentSession = async ({
  sessionId,
  specialistId,
  completionNote,
}) => {
  const session = await prisma.treatmentPlanSession.findFirst({
    where: { id: sessionId, specialistId },
    include: { treatmentPlan: { include: { sessions: true } } },
  });
  if (!session) throw new AppError(404, "NOT_FOUND");

  if (session.treatmentPlan.status !== "ACTIVE") {
    throw new AppError(409, "PLAN_NOT_ACTIVE");
  }

  if (session.status === "COMPLETED") {
    throw new AppError(409, "SESSION_ALREADY_COMPLETED");
  }

  return prisma.$transaction(async (tx) => {
    const now = new Date();
    const note = completionNote?.trim() || null;

    // Update session
    const updatedSession = await tx.treatmentPlanSession.update({
      where: { id: session.id },
      data: {
        status: "COMPLETED",
        completedAt: now,
        completionNote: note,
      },
    });

    // Update linked Booking if present
    await tx.booking.updateMany({
      where: { treatmentPlanSessionId: session.id },
      data: {
        status: "COMPLETED",
        completedAt: now,
        completionNote: note,
      },
    });

    // Check if all sessions in this plan are now completed
    const allSessions = await tx.treatmentPlanSession.findMany({
      where: { treatmentPlanId: session.treatmentPlanId },
    });

    const isAllCompleted = allSessions.every((s) => s.status === "COMPLETED");

    if (isAllCompleted) {
      await tx.treatmentPlan.update({
        where: { id: session.treatmentPlanId },
        data: {
          status: "COMPLETED",
          completedAt: now,
          revisionHistory: {
            create: {
              action: "PLAN_COMPLETED",
              fromStatus: "ACTIVE",
              toStatus: "COMPLETED",
              actorRole: "SPECIALIST",
              actorId: specialistId,
              note: "All planned sessions successfully completed",
            },
          },
        },
      });
    }

    const plan = await tx.treatmentPlan.findUnique({
      where: { id: session.treatmentPlanId },
      include: treatmentPlanInclude,
    });

    return { session: updatedSession, plan };
  }, TX_OPTIONS);
};

export const noShowTreatmentSession = async ({
  sessionId,
  specialistId,
  note,
}) => {
  const session = await prisma.treatmentPlanSession.findFirst({
    where: { id: sessionId, specialistId },
    include: { treatmentPlan: true },
  });
  if (!session) throw new AppError(404, "NOT_FOUND");

  if (session.treatmentPlan.status !== "ACTIVE") {
    throw new AppError(409, "PLAN_NOT_ACTIVE");
  }

  if (session.status === "COMPLETED") {
    throw new AppError(409, "SESSION_ALREADY_COMPLETED");
  }

  return prisma.$transaction(async (tx) => {
    const trimmedNote = note?.trim() || null;

    const updatedSession = await tx.treatmentPlanSession.update({
      where: { id: session.id },
      data: {
        status: "NO_SHOW",
        completionNote: trimmedNote,
      },
    });

    await tx.booking.updateMany({
      where: { treatmentPlanSessionId: session.id },
      data: {
        status: "NO_SHOW",
        completionNote: trimmedNote,
      },
    });

    const plan = await tx.treatmentPlan.findUnique({
      where: { id: session.treatmentPlanId },
      include: treatmentPlanInclude,
    });

    return { session: updatedSession, plan };
  }, TX_OPTIONS);
};
