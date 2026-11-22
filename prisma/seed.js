import { PrismaClient } from "../src/prisma-client/index.js";
import bcrypt from "bcryptjs";
import "../src/config/env.js";
import { seedSystemActivities } from "./systemActivities.js";

const prisma = new PrismaClient();

const at = (dayOffset, hour, minute = 0) => {
  const date = new Date();
  date.setDate(date.getDate() + dayOffset);
  date.setHours(hour, minute, 0, 0);
  return date;
};

async function main() {
  await prisma.$transaction([
    prisma.payment.deleteMany(),
    prisma.invoice.deleteMany(),
    prisma.treatmentPlanHistory.deleteMany(),
    prisma.clinicalNote.deleteMany(),
    prisma.bookingProposal.deleteMany(),
    prisma.booking.deleteMany(),
    prisma.treatmentPlanSession.deleteMany(),
    prisma.treatmentPlan.deleteMany(),
    prisma.activityAssignment.deleteMany(),
    prisma.activity.deleteMany(),
    prisma.childMilestone.deleteMany(),
    prisma.milestone.deleteMany(),
    prisma.behaviorObservation.deleteMany(),
    prisma.assessmentScore.deleteMany(),
    prisma.triageRecord.deleteMany(),
    prisma.consent.deleteMany(),
    prisma.availabilitySlot.deleteMany(),
    prisma.child.deleteMany(),
    prisma.parent.deleteMany(),
    prisma.specialist.deleteMany(),
  ]);

  const specialistPasswordHash = await bcrypt.hash("Password123!", 10);
  const motherPasswordHash = await bcrypt.hash("Password123!", 10);

  await prisma.specialist.createMany({
    data: [
      {
        id: "spec-1",
        email: "specialist@mindbloom.test",
        passwordHash: specialistPasswordHash,
        fullName: "Dr. Amelia Grant",
        specialty: "Pediatric Psychology",
        specialties: ["Pediatric Psychology", "Child Development"],
        licenseNumber: "PSY-48291",
        phone: "555-0101",
        bio: "Child development specialist focused on early assessment and family support.",
        profileImageUrl: "https://i.pravatar.cc/150?img=47",
        yearsExperience: 12,
        consultationFee: 250,
        sessionFee: 200,
        currency: "EGP",
        verificationStatus: "VERIFIED",
      },
      {
        id: "spec-2",
        email: "omar.haddad@mindbloom.test",
        passwordHash: specialistPasswordHash,
        fullName: "Dr. Omar Haddad",
        specialty: "Speech Therapy",
        specialties: ["Speech Therapy", "Language Development"],
        licenseNumber: "SLP-19374",
        phone: "555-0102",
        bio: "Speech and language therapist supporting early communication and expressive language.",
        profileImageUrl: "https://i.pravatar.cc/150?img=12",
        yearsExperience: 8,
        consultationFee: 180,
        sessionFee: 150,
        currency: "EGP",
        verificationStatus: "VERIFIED",
      },
      {
        id: "spec-3",
        email: "lina.farouk@mindbloom.test",
        passwordHash: specialistPasswordHash,
        fullName: "Dr. Lina Farouk",
        specialty: "Occupational Therapy",
        specialties: ["Occupational Therapy", "Sensory Integration"],
        licenseNumber: "OT-77120",
        phone: "555-0103",
        bio: "Occupational therapist helping children build daily living and sensory regulation skills.",
        profileImageUrl: "https://i.pravatar.cc/150?img=32",
        yearsExperience: 10,
        consultationFee: 220,
        sessionFee: 190,
        currency: "EGP",
        verificationStatus: "VERIFIED",
      },
      {
        id: "spec-4",
        email: "samir.nour@mindbloom.test",
        passwordHash: specialistPasswordHash,
        fullName: "Dr. Samir Nour",
        specialty: "Child Psychiatry",
        specialties: ["Child Psychiatry", "Behavioral Therapy"],
        licenseNumber: "PSY-90551",
        phone: "555-0104",
        bio: "Child psychiatrist with a family-centred approach to behavioral and emotional wellbeing.",
        profileImageUrl: "https://i.pravatar.cc/150?img=15",
        yearsExperience: 15,
        consultationFee: 300,
        sessionFee: 260,
        currency: "EGP",
        verificationStatus: "PENDING",
      },
    ],
  });

  await prisma.parent.createMany({
    data: [
      {
        id: "parent-1",
        fullName: "Nora Bennett",
        email: "nora.bennett@example.test",
        passwordHash: motherPasswordHash,
        phone: "555-0201",
      },
      {
        id: "parent-2",
        fullName: "Elena Carter",
        email: "elena.carter@example.test",
        passwordHash: motherPasswordHash,
        phone: "555-0202",
      },
      {
        id: "parent-3",
        fullName: "Priya Shah",
        email: "priya.shah@example.test",
        passwordHash: motherPasswordHash,
        phone: "555-0203",
      },
      {
        id: "parent-4",
        fullName: "Dana Fielding",
        email: "dana.fielding@example.test",
        passwordHash: motherPasswordHash,
        phone: "555-0204",
      },
    ],
  });

  await prisma.child.createMany({
    data: [
      {
        id: "child-1",
        firstName: "Liam",
        lastName: "Bennett",
        dateOfBirth: new Date("2019-04-12"),
        gender: "MALE",
        photoUrl: "https://i.pravatar.cc/150?img=5",
        parentId: "parent-1",
      },
      {
        id: "child-2",
        firstName: "Mia",
        lastName: "Carter",
        dateOfBirth: new Date("2020-08-03"),
        gender: "FEMALE",
        photoUrl: "https://i.pravatar.cc/150?img=9",
        parentId: "parent-2",
      },
      {
        id: "child-3",
        firstName: "Noah",
        lastName: "Shah",
        dateOfBirth: new Date("2018-11-21"),
        gender: "MALE",
        photoUrl: "https://i.pravatar.cc/150?img=8",
        parentId: "parent-3",
      },
      {
        id: "child-4",
        firstName: "Ava",
        lastName: "Fielding",
        dateOfBirth: new Date("2021-02-14"),
        gender: "FEMALE",
        photoUrl: "https://i.pravatar.cc/150?img=10",
        parentId: "parent-4",
      },
      {
        id: "child-5",
        firstName: "Zain",
        lastName: "Bennett",
        dateOfBirth: new Date("2022-06-10"),
        gender: "MALE",
        photoUrl: null,
        parentId: "parent-1",
      },
    ],
  });

  await prisma.milestone.createMany({
    data: [
      { id: "ms-1", title: "First words", description: "Says at least three recognizable words.", domain: "LANGUAGE", minAgeMonths: 10, maxAgeMonths: 18 },
      { id: "ms-2", title: "Two-word phrases", description: "Combines two words such as 'more milk'.", domain: "LANGUAGE", minAgeMonths: 18, maxAgeMonths: 30 },
      { id: "ms-3", title: "Independent walking", description: "Walks without holding on.", domain: "MOTOR", minAgeMonths: 12, maxAgeMonths: 18 },
      { id: "ms-4", title: "Runs steadily", description: "Runs without frequently falling.", domain: "MOTOR", minAgeMonths: 18, maxAgeMonths: 36 },
      { id: "ms-5", title: "Shape sorting", description: "Matches basic shapes in a sorter.", domain: "COGNITIVE", minAgeMonths: 24, maxAgeMonths: 48 },
      { id: "ms-6", title: "Names colors", description: "Names at least four common colors.", domain: "COGNITIVE", minAgeMonths: 30, maxAgeMonths: 48 },
      { id: "ms-7", title: "Parallel play", description: "Plays alongside other children.", domain: "SOCIAL", minAgeMonths: 24, maxAgeMonths: 48 },
      { id: "ms-8", title: "Shares toys", description: "Takes turns and shares with guidance.", domain: "SOCIAL", minAgeMonths: 36, maxAgeMonths: 60 },
      { id: "ms-9", title: "Follows two-step instructions", description: "Completes two related directions in order.", domain: "COGNITIVE", minAgeMonths: 24, maxAgeMonths: 48 },
      { id: "ms-10", title: "Uses spoon independently", description: "Feeds self with a spoon with little spilling.", domain: "SELF_CARE", minAgeMonths: 18, maxAgeMonths: 36 },
      { id: "ms-11", title: "Toilet training", description: "Stays dry during the day with reminders.", domain: "SELF_CARE", minAgeMonths: 24, maxAgeMonths: 48 },
      { id: "ms-12", title: "Expresses emotions with words", description: "Names feelings such as happy, sad or angry.", domain: "EMOTIONAL", minAgeMonths: 30, maxAgeMonths: 60 },
      { id: "ms-13", title: "Pretend play", description: "Uses toys to act out simple everyday scenes.", domain: "COGNITIVE", minAgeMonths: 36, maxAgeMonths: 60 },
      { id: "ms-14", title: "Recognizes own name", description: "Turns or responds when their name is called.", domain: "LANGUAGE", minAgeMonths: 6, maxAgeMonths: 12 },
      { id: "ms-15", title: "Walks up stairs", description: "Climbs stairs with support or alternating feet.", domain: "MOTOR", minAgeMonths: 18, maxAgeMonths: 36 },
    ],
  });

  await prisma.childMilestone.createMany({
    data: [
      { id: "child-ms-1", childId: "child-1", milestoneId: "ms-1", achieved: true, achievedAt: at(-200, 9), notes: "Said ten words by 18 months." },
      { id: "child-ms-2", childId: "child-1", milestoneId: "ms-3", achieved: true, achievedAt: at(-150, 9) },
      { id: "child-ms-3", childId: "child-1", milestoneId: "ms-5", achieved: true, achievedAt: at(-30, 9) },
      { id: "child-ms-4", childId: "child-1", milestoneId: "ms-12", achieved: true, achievedAt: at(-10, 9), notes: "Now says 'I am frustrated' instead of shouting." },
      { id: "child-ms-5", childId: "child-2", milestoneId: "ms-1", achieved: true, achievedAt: at(-120, 9) },
      { id: "child-ms-6", childId: "child-2", milestoneId: "ms-7", achieved: true, achievedAt: at(-40, 9) },
      { id: "child-ms-7", childId: "child-2", milestoneId: "ms-9", achieved: true, achievedAt: at(-15, 9) },
      { id: "child-ms-8", childId: "child-3", milestoneId: "ms-2", achieved: true, achievedAt: at(-90, 9) },
      { id: "child-ms-9", childId: "child-3", milestoneId: "ms-8", achieved: true, achievedAt: at(-20, 9) },
      { id: "child-ms-10", childId: "child-4", milestoneId: "ms-14", achieved: true, achievedAt: at(-60, 9) },
      { id: "child-ms-11", childId: "child-4", milestoneId: "ms-11", achieved: true, achievedAt: at(-8, 9) },
    ],
  });

  await prisma.behaviorObservation.createMany({
    data: [
      { id: "observation-1", childId: "child-1", category: "LANGUAGE", content: "Liam is more confident starting conversations at preschool.", observedAt: at(-6, 16) },
      { id: "observation-2", childId: "child-1", category: "SLEEP", content: "Bedtime routine is calmer this week.", observedAt: at(-2, 20) },
      { id: "observation-3", childId: "child-2", category: "SOCIAL", content: "Mia enjoys sorting games and asks for them daily.", observedAt: at(-4, 15) },
      { id: "observation-4", childId: "child-3", category: "EMOTIONAL", content: "Noah gets frustrated when tasks change unexpectedly.", observedAt: at(-3, 17) },
      { id: "observation-5", childId: "child-4", category: "SOCIAL", content: "Ava is shy in new groups but warms up quickly.", observedAt: at(-5, 14) },
      { id: "observation-6", childId: "child-1", category: "BEHAVIOR", content: "Used the visual timer independently before dinner.", observedAt: at(-1, 18) },
    ],
  });

  await prisma.assessmentScore.createMany({
    data: [
      { id: "assessment-1", childId: "child-1", gameName: "Memory Match", score: 82, maxScore: 100, playedAt: at(-8, 11) },
      { id: "assessment-2", childId: "child-1", gameName: "Word Builder", score: 74, maxScore: 100, playedAt: at(-3, 11) },
      { id: "assessment-3", childId: "child-2", gameName: "Shape Quest", score: 91, maxScore: 100, playedAt: at(-5, 11) },
      { id: "assessment-4", childId: "child-3", gameName: "Attention Trail", score: 58, maxScore: 100, playedAt: at(-7, 11) },
      { id: "assessment-5", childId: "child-4", gameName: "Color Hunt", score: 68, maxScore: 100, playedAt: at(-2, 11) },
    ],
  });

  await prisma.triageRecord.createMany({
    data: [
      { id: "triage-1", childId: "child-1", riskLevel: "LOW", summary: "No immediate concerns; continue routine monitoring.", createdAt: at(-9, 10) },
      { id: "triage-2", childId: "child-2", riskLevel: "LOW", summary: "Age-appropriate progress across observed domains.", createdAt: at(-6, 10) },
      { id: "triage-3", childId: "child-3", riskLevel: "MODERATE", summary: "Recommended follow-up for attention and transitions.", createdAt: at(-4, 10) },
      { id: "triage-4", childId: "child-4", riskLevel: "LOW", summary: "Initial screening complete; monitor social confidence.", createdAt: at(-2, 10) },
    ],
  });

  await prisma.consent.createMany({
    data: [
      { id: "consent-1", childId: "child-1", specialistId: "spec-1", isActive: true, createdAt: at(-60, 9) },
      { id: "consent-2", childId: "child-2", specialistId: "spec-1", isActive: true, createdAt: at(-40, 9) },
      { id: "consent-3", childId: "child-3", specialistId: "spec-1", isActive: false, revokedAt: at(-2, 12), createdAt: at(-50, 9) },
      { id: "consent-4", childId: "child-4", specialistId: "spec-1", isActive: true, createdAt: at(-1, 10) },
      { id: "consent-5", childId: "child-1", specialistId: "spec-2", isActive: false, revokedAt: at(-14, 10), createdAt: at(-30, 10) },
      { id: "consent-6", childId: "child-1", specialistId: "spec-3", isActive: true, createdAt: at(-20, 10) },
      { id: "consent-7", childId: "child-2", specialistId: "spec-2", isActive: true, createdAt: at(-18, 10) },
    ],
  });

  await prisma.booking.createMany({
    data: [
      { id: "booking-1", specialistId: "spec-1", childId: "child-1", parentId: "parent-1", status: "CONFIRMED", requestedAt: at(-3, 9), scheduledAt: at(2, 10), durationMinutes: 30, consultationType: "ONLINE", meetingUrl: "https://meet.jit.si/mindbloom-booking-1", reason: "Follow-up session", priceSnapshot: 250, currency: "EGP" },
      { id: "booking-2", specialistId: "spec-1", childId: "child-2", parentId: "parent-2", status: "COMPLETED", requestedAt: at(-10, 11), scheduledAt: at(-1, 14), durationMinutes: 30, consultationType: "IN_PERSON", reason: "Assessment review", completedAt: at(-1, 14, 30), completionNote: "Assessment reviewed with parent.", priceSnapshot: 250, currency: "EGP" },
      { id: "booking-3", specialistId: "spec-1", childId: "child-4", parentId: "parent-4", status: "PENDING", requestedAt: at(-1, 9), scheduledAt: at(3, 11), durationMinutes: 30, consultationType: "ONLINE", reason: "Initial consultation request", priceSnapshot: 250, currency: "EGP" },
      { id: "booking-4", specialistId: "spec-1", childId: "child-1", parentId: "parent-1", status: "RESCHEDULE_PENDING", requestedAt: at(-2, 13), scheduledAt: at(4, 15), durationMinutes: 30, consultationType: "ONLINE", reason: "Reschedule request", priceSnapshot: 250, currency: "EGP" },
      { id: "booking-5", specialistId: "spec-1", childId: "child-3", parentId: "parent-3", status: "CONFIRMED", requestedAt: at(-5, 10), scheduledAt: at(2, 15, 30), durationMinutes: 30, consultationType: "ONLINE", reason: "Progress review", priceSnapshot: 250, currency: "EGP" },
      { id: "booking-6", specialistId: "spec-1", childId: "child-2", parentId: "parent-2", status: "REJECTED", requestedAt: at(-12, 8), scheduledAt: at(-7, 10), durationMinutes: 30, consultationType: "IN_PERSON", reason: "Additional session", rejectionReason: "Specialist unavailable that week", priceSnapshot: 250, currency: "EGP" },
      { id: "booking-7", specialistId: "spec-2", childId: "child-1", parentId: "parent-1", status: "CANCELLED", requestedAt: at(-14, 9), scheduledAt: at(-10, 10), durationMinutes: 30, consultationType: "ONLINE", reason: "Speech screening", cancelledAt: at(-12, 9), cancellationReason: "Family schedule changed", priceSnapshot: 180, currency: "EGP" },
      { id: "booking-8", specialistId: "spec-2", childId: "child-2", parentId: "parent-2", status: "NO_SHOW", requestedAt: at(-8, 9), scheduledAt: at(-3, 11), durationMinutes: 30, consultationType: "ONLINE", reason: "Language review", priceSnapshot: 180, currency: "EGP" },
      { id: "booking-9", specialistId: "spec-1", childId: "child-2", parentId: "parent-2", status: "CANCELLED", requestedAt: at(-2, 9), scheduledAt: at(3, 14), durationMinutes: 30, consultationType: "ONLINE", reason: "Occupational screening", cancelledAt: at(-1, 9), cancellationReason: "Child unwell", priceSnapshot: 250, currency: "EGP" },
      { id: "booking-10", specialistId: "spec-1", childId: "child-1", parentId: "parent-1", status: "PENDING", requestedAt: at(-1, 11), scheduledAt: at(6, 11), durationMinutes: 30, consultationType: "IN_PERSON", reason: "Parent requested a school-readiness review", priceSnapshot: 250, currency: "EGP" },
    ],
  });

  await prisma.bookingProposal.createMany({
    data: [
      { id: "proposal-1", bookingId: "booking-4", proposedAt: at(4, 15), note: "Would Wednesday afternoon work?", status: "PENDING", createdAt: at(-1, 12) },
      { id: "proposal-2", bookingId: "booking-3", proposedAt: at(3, 11), note: "Alternative slot offered", status: "PENDING", createdAt: at(-1, 15) },
    ],
  });

  await prisma.clinicalNote.createMany({
    data: [
      { id: "note-1", childId: "child-1", specialistId: "spec-1", bookingId: "booking-1", content: "Liam showed steady progress in expressive language. Parent reports improved confidence at preschool.", recommendation: "Continue daily reading practice.", createdAt: at(-2, 16) },
      { id: "note-2", childId: "child-2", specialistId: "spec-1", bookingId: "booking-2", content: "Mia completed the assessment calmly. Fine motor skills are within expected range.", recommendation: "Repeat the shape-sorting warm-up twice weekly.", createdAt: at(-4, 16) },
      { id: "note-3", childId: "child-3", specialistId: "spec-1", bookingId: "booking-5", content: "Noah required extra transitions support during the session.", createdAt: at(-1, 16) },
    ],
  });

  await prisma.activity.createMany({
    data: [
      { id: "act-1", title: "Daily reading practice", instructions: "Read together for 10 minutes and discuss two pictures.", category: "LANGUAGE", mediaReference: "storybook.pdf", durationMinutes: 10 },
      { id: "act-2", title: "Emotion cards", instructions: "Name the feeling shown on each card and describe a time you felt that way.", category: "SOCIAL_EMOTIONAL", mediaReference: null, durationMinutes: 15 },
      { id: "act-3", title: "Shape sorting warm-up", instructions: "Sort the shapes into matching groups without hints.", category: "COGNITIVE", mediaReference: "shapes.png", durationMinutes: 12 },
      { id: "act-4", title: "Transition timer", instructions: "Use a visual timer before each activity change.", category: "BEHAVIOR", mediaReference: null, durationMinutes: 5 },
      { id: "act-5", title: "Old breathing exercise", instructions: "Superseded by the emotion cards activity.", category: "WELLBEING", mediaReference: null, durationMinutes: 5 },
      { id: "act-6", title: "Bedtime routine chart", instructions: "Follow the picture chart for the last three steps before bed.", category: "SELF_CARE", mediaReference: "bedtime-chart.pdf", durationMinutes: 10 },
      { id: "act-7", title: "Color hunt", instructions: "Find three objects of each requested color around the room.", category: "COGNITIVE", mediaReference: null, durationMinutes: 10 },
      { id: "act-8", title: "Mirror play", instructions: "Copy simple facial expressions in the mirror and name each feeling.", category: "SOCIAL_EMOTIONAL", mediaReference: null, durationMinutes: 8 },
    ],
  });

  await prisma.activityAssignment.createMany({
    data: [
      { id: "assignment-1", activityId: "act-1", childId: "child-1", specialistId: "spec-1", frequency: "Daily", dueDate: at(7, 18), status: "COMPLETED", completed: true, completedAt: at(-2, 12), source: "SPECIALIST", assignedAt: at(-3, 12), createdAt: at(-3, 12) },
      { id: "assignment-2", activityId: "act-2", childId: "child-1", specialistId: "spec-1", frequency: "3 times per week", dueDate: at(5, 18), status: "ASSIGNED", completed: false, source: "SPECIALIST", assignedAt: at(-1, 12), createdAt: at(-1, 12) },
      { id: "assignment-3", activityId: "act-3", childId: "child-2", specialistId: "spec-1", frequency: "Twice weekly", dueDate: at(6, 18), status: "IN_PROGRESS", completed: false, source: "SPECIALIST", assignedAt: at(-2, 12), createdAt: at(-2, 12) },
      { id: "assignment-4", activityId: "act-4", childId: "child-3", specialistId: "spec-1", frequency: "Daily", dueDate: at(4, 18), status: "ASSIGNED", completed: false, source: "SPECIALIST", assignedAt: at(-1, 13), createdAt: at(-1, 13) },
      { id: "assignment-5", activityId: "act-5", childId: "child-1", specialistId: "spec-1", frequency: "Daily", dueDate: at(-1, 18), status: "RETRACTED", completed: false, source: "SPECIALIST", assignedAt: at(-5, 12), retractedAt: at(-1, 14), createdAt: at(-5, 12) },
      { id: "assignment-6", activityId: "act-6", childId: "child-4", specialistId: "spec-1", frequency: "Daily", dueDate: at(10, 18), status: "ASSIGNED", completed: false, source: "SPECIALIST", assignedAt: at(-2, 14), createdAt: at(-2, 14) },
      { id: "assignment-7", activityId: "act-7", childId: "child-2", specialistId: "spec-1", frequency: "Weekly", dueDate: at(8, 18), status: "ASSIGNED", completed: false, source: "SPECIALIST", assignedAt: at(-1, 15), createdAt: at(-1, 15) },
      { id: "assignment-8", activityId: "act-8", childId: "child-2", specialistId: "spec-1", frequency: "Twice weekly", dueDate: at(3, 18), status: "COMPLETED", completed: true, completedAt: at(-1, 10), source: "SPECIALIST", assignedAt: at(-6, 10), createdAt: at(-6, 10) },
    ],
  });

  await prisma.availabilitySlot.createMany({
    data: [
      ...[1, 2, 3, 4, 5].map((dayOfWeek) => ({
        id: `slot-${dayOfWeek}`,
        specialistId: "spec-1",
        dayOfWeek,
        startTime: "09:00",
        endTime: "17:00",
      })),
      { id: "slot-1b", specialistId: "spec-1", dayOfWeek: 1, startTime: "17:30", endTime: "19:00" },
      { id: "slot-6", specialistId: "spec-1", dayOfWeek: 6, startTime: "10:00", endTime: "14:00" },
      { id: "slot-s2-1", specialistId: "spec-2", dayOfWeek: 1, startTime: "10:00", endTime: "16:00" },
      { id: "slot-s2-2", specialistId: "spec-2", dayOfWeek: 3, startTime: "10:00", endTime: "16:00" },
      { id: "slot-s2-3", specialistId: "spec-2", dayOfWeek: 5, startTime: "10:00", endTime: "16:00" },
      { id: "slot-s2-4", specialistId: "spec-2", dayOfWeek: 2, startTime: "12:00", endTime: "18:00" },
      { id: "slot-s2-5", specialistId: "spec-2", dayOfWeek: 4, startTime: "12:00", endTime: "18:00" },
      { id: "slot-s3-1", specialistId: "spec-3", dayOfWeek: 1, startTime: "09:00", endTime: "13:00" },
      { id: "slot-s3-2", specialistId: "spec-3", dayOfWeek: 2, startTime: "09:00", endTime: "13:00" },
      { id: "slot-s3-3", specialistId: "spec-3", dayOfWeek: 4, startTime: "09:00", endTime: "13:00" },
      { id: "slot-s3-4", specialistId: "spec-3", dayOfWeek: 6, startTime: "09:00", endTime: "12:00" },
      { id: "slot-s4-1", specialistId: "spec-4", dayOfWeek: 3, startTime: "14:00", endTime: "18:00" },
      { id: "slot-s4-2", specialistId: "spec-4", dayOfWeek: 5, startTime: "14:00", endTime: "18:00" },
    ],
  });

  // ---------------------------------------------------------------------------
  // Treatment Plans, Sessions, Invoices & Payments Seeding
  // ---------------------------------------------------------------------------
  await prisma.treatmentPlan.create({
    data: {
      id: "plan-1",
      specialistId: "spec-1",
      childId: "child-1",
      parentId: "parent-1",
      consultationBookingId: "booking-1",
      title: "Speech & Language Development Plan",
      description: "Structured multi-session intervention to support expressive fluency and vocabulary growth.",
      treatmentGoals: "Child will formulate 3-word sentences and respond to open questions with prompting.",
      totalSessions: 4,
      sessionDurationMinutes: 30,
      sessionFee: 250,
      currency: "EGP",
      subtotal: 1000,
      discount: 0,
      totalAmount: 1000,
      startDate: at(7, 10),
      endDate: at(21, 10),
      status: "PENDING_MOTHER_APPROVAL",
      sessions: {
        create: [
          {
            id: "plan-1-session-1",
            sessionNumber: 1,
            specialistId: "spec-1",
            childId: "child-1",
            scheduledAt: at(7, 10),
            durationMinutes: 30,
            sessionFee: 250,
            currency: "EGP",
            status: "SCHEDULED",
            notes: "Initial focus on word-pair combinations.",
          },
          {
            id: "plan-1-session-2",
            sessionNumber: 2,
            specialistId: "spec-1",
            childId: "child-1",
            scheduledAt: at(11, 10),
            durationMinutes: 30,
            sessionFee: 250,
            currency: "EGP",
            status: "SCHEDULED",
            notes: "Storytelling and picture card naming.",
          },
          {
            id: "plan-1-session-3",
            sessionNumber: 3,
            specialistId: "spec-1",
            childId: "child-1",
            scheduledAt: at(15, 10),
            durationMinutes: 30,
            sessionFee: 250,
            currency: "EGP",
            status: "SCHEDULED",
            notes: "Turn-taking dialogue practice.",
          },
          {
            id: "plan-1-session-4",
            sessionNumber: 4,
            specialistId: "spec-1",
            childId: "child-1",
            scheduledAt: at(21, 10),
            durationMinutes: 30,
            sessionFee: 250,
            currency: "EGP",
            status: "SCHEDULED",
            notes: "Review progress and parent home coaching.",
          },
        ],
      },
      revisionHistory: {
        create: [
          {
            action: "CREATE_PLAN",
            fromStatus: null,
            toStatus: "DRAFT",
            actorRole: "SPECIALIST",
            actorId: "spec-1",
            note: "Plan drafted with 4 sessions",
          },
          {
            action: "SUBMIT_TO_MOTHER",
            fromStatus: "DRAFT",
            toStatus: "PENDING_MOTHER_APPROVAL",
            actorRole: "SPECIALIST",
            actorId: "spec-1",
            note: "Submitted to mother for schedule review",
          },
        ],
      },
    },
  });

  // Seed an active plan with paid invoice and linked bookings
  const activePlan = await prisma.treatmentPlan.create({
    data: {
      id: "plan-2",
      specialistId: "spec-1",
      childId: "child-2",
      parentId: "parent-2",
      consultationBookingId: "booking-2",
      title: "Sensory Regulation & Daily Motor Skills",
      description: "Comprehensive occupational program addressing fine motor precision and sensory pacing.",
      treatmentGoals: "Independence in self-feeding and calm transition between high and low energy tasks.",
      totalSessions: 3,
      sessionDurationMinutes: 30,
      sessionFee: 250,
      currency: "EGP",
      subtotal: 750,
      discount: 0,
      totalAmount: 750,
      startDate: at(-2, 10),
      endDate: at(12, 10),
      status: "ACTIVE",
      approvedAt: at(-3, 10),
      activatedAt: at(-3, 11),
      sessions: {
        create: [
          {
            id: "plan-2-session-1",
            sessionNumber: 1,
            specialistId: "spec-1",
            childId: "child-2",
            scheduledAt: at(-2, 10),
            durationMinutes: 30,
            sessionFee: 250,
            currency: "EGP",
            status: "COMPLETED",
            completedAt: at(-2, 10, 30),
            completionNote: "Fine motor baseline established.",
          },
          {
            id: "plan-2-session-2",
            sessionNumber: 2,
            specialistId: "spec-1",
            childId: "child-2",
            scheduledAt: at(5, 10),
            durationMinutes: 30,
            sessionFee: 250,
            currency: "EGP",
            status: "SCHEDULED",
            notes: "Bilateral hand coordination exercises.",
          },
          {
            id: "plan-2-session-3",
            sessionNumber: 3,
            specialistId: "spec-1",
            childId: "child-2",
            scheduledAt: at(12, 10),
            durationMinutes: 30,
            sessionFee: 250,
            currency: "EGP",
            status: "SCHEDULED",
            notes: "Home sensory circuit review.",
          },
        ],
      },
      invoices: {
        create: {
          id: "invoice-plan-2",
          invoiceNumber: "INV-202611-001",
          parentId: "parent-2",
          childId: "child-2",
          specialistId: "spec-1",
          sessionCount: 3,
          sessionFee: 250,
          subtotal: 750,
          discount: 0,
          totalAmount: 750,
          currency: "EGP",
          status: "PAID",
          paymentStatus: "PAID",
          paidAt: at(-3, 11),
          payments: {
            create: {
              id: "pmt-plan-2",
              treatmentPlanId: "plan-2",
              parentId: "parent-2",
              amount: 750,
              currency: "EGP",
              paymentMethod: "MOCK_GATEWAY",
              transactionReference: "TX-SEEDED-001",
              status: "PAID",
              paidAt: at(-3, 11),
            },
          },
        },
      },
      revisionHistory: {
        create: [
          {
            action: "CREATE_PLAN",
            fromStatus: null,
            toStatus: "DRAFT",
            actorRole: "SPECIALIST",
            actorId: "spec-1",
            note: "Plan drafted",
          },
          {
            action: "MOTHER_APPROVED",
            fromStatus: "PENDING_MOTHER_APPROVAL",
            toStatus: "PENDING_PAYMENT",
            actorRole: "MOTHER",
            actorId: "parent-2",
            note: "Approved by mother",
          },
          {
            action: "PAYMENT_CONFIRMED_ACTIVATED",
            fromStatus: "PENDING_PAYMENT",
            toStatus: "ACTIVE",
            actorRole: "MOTHER",
            actorId: "parent-2",
            note: "Full package invoice paid",
          },
        ],
      },
    },
  });

  // Link bookings for active plan sessions
  await prisma.booking.createMany({
    data: [
      {
        id: "booking-plan-2-s1",
        specialistId: "spec-1",
        childId: "child-2",
        parentId: "parent-2",
        status: "COMPLETED",
        scheduledAt: at(-2, 10),
        durationMinutes: 30,
        consultationType: "ONLINE",
        reason: "Treatment Plan: Sensory Regulation & Daily Motor Skills - Session 1",
        completedAt: at(-2, 10, 30),
        completionNote: "Fine motor baseline established.",
        priceSnapshot: 250,
        currency: "EGP",
        treatmentPlanId: "plan-2",
        treatmentPlanSessionId: "plan-2-session-1",
      },
      {
        id: "booking-plan-2-s2",
        specialistId: "spec-1",
        childId: "child-2",
        parentId: "parent-2",
        status: "CONFIRMED",
        scheduledAt: at(5, 10),
        durationMinutes: 30,
        consultationType: "ONLINE",
        reason: "Treatment Plan: Sensory Regulation & Daily Motor Skills - Session 2",
        priceSnapshot: 250,
        currency: "EGP",
        treatmentPlanId: "plan-2",
        treatmentPlanSessionId: "plan-2-session-2",
      },
      {
        id: "booking-plan-2-s3",
        specialistId: "spec-1",
        childId: "child-2",
        parentId: "parent-2",
        status: "CONFIRMED",
        scheduledAt: at(12, 10),
        durationMinutes: 30,
        consultationType: "ONLINE",
        reason: "Treatment Plan: Sensory Regulation & Daily Motor Skills - Session 3",
        priceSnapshot: 250,
        currency: "EGP",
        treatmentPlanId: "plan-2",
        treatmentPlanSessionId: "plan-2-session-3",
      },
    ],
  });

  // Seed a draft plan
  await seedSystemActivities(prisma);

  await prisma.treatmentPlan.create({
    data: {
      id: "plan-3",
      specialistId: "spec-1",
      childId: "child-1",
      parentId: "parent-1",
      title: "Social Communication & Peer Play Draft",
      description: "Upcoming intervention plan to be finalized after next evaluation.",
      treatmentGoals: "Improve peer interaction skills and turn-taking in small group play.",
      totalSessions: 6,
      sessionDurationMinutes: 30,
      sessionFee: 200,
      currency: "EGP",
      subtotal: 1200,
      discount: 0,
      totalAmount: 1200,
      status: "DRAFT",
    },
  });

  console.log("Seed complete.");
  console.log("Specialist login: specialist@mindbloom.test / Password123!");
  console.log("Mother login:     nora.bennett@example.test / Password123!");
  console.log("Second mother:    elena.carter@example.test / Password123!");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
