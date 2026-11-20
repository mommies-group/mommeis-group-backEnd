export const BOOKING_STATUS_ENUM = [
  "PENDING",
  "CONFIRMED",
  "REJECTED",
  "RESCHEDULE_PENDING",
  "COMPLETED",
];

export const PROPOSAL_STATUS_ENUM = ["PENDING", "ACCEPTED", "DECLINED"];

export const ACTIVITY_STATUS_ENUM = [
  "ASSIGNED",
  "IN_PROGRESS",
  "COMPLETED",
  "RETRACTED",
];

export const AVAILABILITY_STATUS_ENUM = ["ACTIVE", "INACTIVE"];

export const withBookingStatus = (booking) => {
  if (!booking) return booking;

  const result = { ...booking, statusEnum: BOOKING_STATUS_ENUM };

  if (Array.isArray(booking.proposals)) {
    result.proposals = booking.proposals.map((proposal) => ({
      ...proposal,
      statusEnum: PROPOSAL_STATUS_ENUM,
    }));
  }

  if (booking.slot) {
    result.slot = { ...booking.slot, statusEnum: AVAILABILITY_STATUS_ENUM };
  }

  return result;
};

export const withActivityStatus = (activity) =>
  activity ? { ...activity, statusEnum: ACTIVITY_STATUS_ENUM } : activity;

export const withAvailabilityStatus = (slot) =>
  slot ? { ...slot, statusEnum: AVAILABILITY_STATUS_ENUM } : slot;

export const withNoteStatuses = (note) => {
  if (!note) return note;
  return {
    ...note,
    ...(note.booking ? { booking: withBookingStatus(note.booking) } : {}),
  };
};
