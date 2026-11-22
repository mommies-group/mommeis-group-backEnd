export const BOOKING_STATUS_ENUM = [
  "PENDING",
  "CONFIRMED",
  "REJECTED",
  "RESCHEDULE_PENDING",
  "COMPLETED",
  "CANCELLED",
  "NO_SHOW",
];

export const PROPOSAL_STATUS_ENUM = ["PENDING", "ACCEPTED", "DECLINED"];

export const ACTIVITY_STATUS_ENUM = [
  "ASSIGNED",
  "IN_PROGRESS",
  "COMPLETED",
  "RETRACTED",
];

export const ACTIVITY_SOURCE_ENUM = ["GLOBAL", "CUSTOM"];

export const ACTIVITY_DIFFICULTY_ENUM = ["EASY", "MEDIUM", "HARD"];

export const ACTIVITY_CATEGORY_ENUM = [
  "COMMUNICATION_LANGUAGE",
  "COGNITIVE_SKILLS",
  "FINE_MOTOR",
  "GROSS_MOTOR",
  "SOCIAL_EMOTIONAL",
  "SENSORY",
  "DAILY_LIVING",
  "GENERAL",
];

export const AVAILABILITY_STATUS_ENUM = ["ACTIVE", "INACTIVE"];

export const CONSULTATION_TYPE_ENUM = ["ONLINE", "IN_PERSON"];

export const VERIFICATION_STATUS_ENUM = ["PENDING", "VERIFIED", "REJECTED"];

export const GENDER_ENUM = ["MALE", "FEMALE", "OTHER"];

export const ACTIVE_BOOKING_STATUSES = [
  "PENDING",
  "CONFIRMED",
  "RESCHEDULE_PENDING",
];

export const HISTORY_BOOKING_STATUSES = [
  "COMPLETED",
  "CANCELLED",
  "REJECTED",
  "NO_SHOW",
];

export const TREATMENT_PLAN_STATUS_ENUM = [
  "DRAFT",
  "PENDING_MOTHER_APPROVAL",
  "MODIFICATION_REQUESTED",
  "APPROVED",
  "PENDING_PAYMENT",
  "ACTIVE",
  "COMPLETED",
  "CANCELLED",
  "DECLINED",
];

export const TREATMENT_SESSION_STATUS_ENUM = [
  "SCHEDULED",
  "COMPLETED",
  "CANCELLED",
  "RESCHEDULED",
  "NO_SHOW",
];

export const INVOICE_STATUS_ENUM = ["ISSUED", "PAID", "CANCELLED", "REFUNDED"];

export const PAYMENT_STATUS_ENUM = [
  "UNPAID",
  "PENDING",
  "PAID",
  "FAILED",
  "REFUNDED",
];

export const withBookingStatus = (booking) => {
  if (!booking) return booking;

  const result = {
    ...booking,
    statusEnum: BOOKING_STATUS_ENUM,
    consultationTypeEnum: CONSULTATION_TYPE_ENUM,
  };

  if (Array.isArray(booking.proposals)) {
    result.proposals = booking.proposals.map((proposal) => ({
      ...proposal,
      statusEnum: PROPOSAL_STATUS_ENUM,
    }));
  }

  if (booking.slot) {
    result.slot = { ...booking.slot, statusEnum: AVAILABILITY_STATUS_ENUM };
  }

  if (booking.specialist) {
    result.specialist = {
      ...booking.specialist,
      verificationStatusEnum: VERIFICATION_STATUS_ENUM,
    };
  }

  return result;
};

export const withActivityAssignmentStatus = (assignment) => {
  if (!assignment) return assignment;

  const flat = assignment.activity
    ? {
        ...assignment,
        activityId: assignment.activity.id,
        title: assignment.activity.title,
        instructions: assignment.activity.instructions,
        category: assignment.activity.category,
        mediaReference: assignment.activity.mediaReference,
        durationMinutes: assignment.activity.durationMinutes,
      }
    : assignment;

  return { ...flat, statusEnum: ACTIVITY_STATUS_ENUM };
};

export const withActivityStatus = withActivityAssignmentStatus;

export const withAvailabilityStatus = (slot) =>
  slot ? { ...slot, statusEnum: AVAILABILITY_STATUS_ENUM } : slot;

export const withNoteStatuses = (note) => {
  if (!note) return note;
  return {
    ...note,
    ...(note.booking ? { booking: withBookingStatus(note.booking) } : {}),
  };
};

export const withChildProfile = (child) => {
  if (!child) return child;

  const birthDate = child.dateOfBirth;
  const now = new Date();
  let years = now.getFullYear() - new Date(birthDate).getFullYear();
  let months = now.getMonth() - new Date(birthDate).getMonth();
  let days = now.getDate() - new Date(birthDate).getDate();

  if (days < 0) {
    months -= 1;
    days += new Date(now.getFullYear(), now.getMonth(), 0).getDate();
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }

  return {
    ...child,
    fullName: `${child.firstName} ${child.lastName}`.trim(),
    birthDate,
    age: { years, months, days, totalMonths: years * 12 + months },
    genderEnum: GENDER_ENUM,
  };
};

export const withTreatmentSessionStatus = (session) => {
  if (!session) return session;
  return {
    ...session,
    statusEnum: TREATMENT_SESSION_STATUS_ENUM,
  };
};

export const withInvoiceStatus = (invoice) => {
  if (!invoice) return invoice;
  return {
    ...invoice,
    statusEnum: INVOICE_STATUS_ENUM,
    paymentStatusEnum: PAYMENT_STATUS_ENUM,
    ...(Array.isArray(invoice.payments)
      ? {
          payments: invoice.payments.map((p) => ({
            ...p,
            statusEnum: PAYMENT_STATUS_ENUM,
          })),
        }
      : {}),
  };
};

export const withTreatmentPlanStatus = (plan) => {
  if (!plan) return plan;

  const sessions = Array.isArray(plan.sessions)
    ? plan.sessions.map((s) => ({
        ...withTreatmentSessionStatus(s),
        ...(s.booking ? { booking: withBookingStatus(s.booking) } : {}),
      }))
    : undefined;

  const invoices = Array.isArray(plan.invoices)
    ? plan.invoices.map(withInvoiceStatus)
    : undefined;

  let progress;
  if (Array.isArray(plan.sessions)) {
    const total = plan.totalSessions || plan.sessions.length;
    const completed = plan.sessions.filter((s) => s.status === "COMPLETED").length;
    const cancelled = plan.sessions.filter((s) => s.status === "CANCELLED").length;
    const upcoming = plan.sessions.filter(
      (s) => s.status === "SCHEDULED" && new Date(s.scheduledAt) >= new Date(),
    ).length;
    const remaining = total - completed - cancelled;

    progress = {
      totalSessions: total,
      completedSessions: completed,
      upcomingSessions: upcoming,
      cancelledSessions: cancelled,
      remainingSessions: Math.max(0, remaining),
      progressPercentage: total > 0 ? Math.round((completed / total) * 100) : 0,
    };
  }

  return {
    ...plan,
    statusEnum: TREATMENT_PLAN_STATUS_ENUM,
    ...(sessions !== undefined ? { sessions } : {}),
    ...(invoices !== undefined ? { invoices } : {}),
    ...(progress ? { progress } : {}),
    ...(plan.child ? { child: withChildProfile(plan.child) } : {}),
    ...(plan.specialist
      ? {
          specialist: {
            ...plan.specialist,
            verificationStatusEnum: VERIFICATION_STATUS_ENUM,
          },
        }
      : {}),
  };
};
