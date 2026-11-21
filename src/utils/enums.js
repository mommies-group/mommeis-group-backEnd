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
