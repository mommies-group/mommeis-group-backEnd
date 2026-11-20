import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import "../src/config/env.js";

const prisma = new PrismaClient();

const at = (dayOffset, hour, minute = 0) => {
  const date = new Date();
  date.setDate(date.getDate() + dayOffset);
  date.setHours(hour, minute, 0, 0);
  return date;
};

async function main() {
  await prisma.$transaction([
    prisma.bookingProposal.deleteMany(),
    prisma.booking.deleteMany(),
    prisma.clinicalNote.deleteMany(),
    prisma.activity.deleteMany(),
    prisma.milestone.deleteMany(),
    prisma.motherObservation.deleteMany(),
    prisma.assessmentScore.deleteMany(),
    prisma.triageRecord.deleteMany(),
    prisma.consent.deleteMany(),
    prisma.availabilitySlot.deleteMany(),
    prisma.child.deleteMany(),
    prisma.parent.deleteMany(),
    prisma.specialist.deleteMany(),
  ]);

  await prisma.specialist.create({
    data: {
      id: "spec-1",
      email: "specialist@mindbloom.test",
      passwordHash: await bcrypt.hash("Password123!", 10),
      fullName: "Dr. Amelia Grant",
      specialty: "Pediatric Psychology",
      licenseNumber: "PSY-48291",
      phone: "555-0101",
      bio: "Child development specialist focused on early assessment and family support.",
    },
  });

  await prisma.parent.createMany({
    data: [
      { id: "parent-1", fullName: "Nora Bennett", email: "nora.bennett@example.test" },
      { id: "parent-2", fullName: "Elliot Carter", email: "elliot.carter@example.test" },
      { id: "parent-3", fullName: "Priya Shah", email: "priya.shah@example.test" },
      { id: "parent-4", fullName: "Dana Fielding", email: "dana.fielding@example.test" },
    ],
  });

  await prisma.child.createMany({
    data: [
      { id: "child-1", firstName: "Liam", lastName: "Bennett", dateOfBirth: new Date("2019-04-12"), parentId: "parent-1" },
      { id: "child-2", firstName: "Mia", lastName: "Carter", dateOfBirth: new Date("2020-08-03"), parentId: "parent-2" },
      { id: "child-3", firstName: "Noah", lastName: "Shah", dateOfBirth: new Date("2018-11-21"), parentId: "parent-3" },
      { id: "child-4", firstName: "Ava", lastName: "Fielding", dateOfBirth: new Date("2021-02-14"), parentId: "parent-4" },
    ],
  });

  await prisma.consent.createMany({
    data: [
      { id: "consent-1", childId: "child-1", specialistId: "spec-1", isActive: true, createdAt: at(-60, 9) },
      { id: "consent-2", childId: "child-2", specialistId: "spec-1", isActive: true, createdAt: at(-40, 9) },
      { id: "consent-3", childId: "child-3", specialistId: "spec-1", isActive: false, revokedAt: at(-2, 12), createdAt: at(-50, 9) },
      { id: "consent-4", childId: "child-4", specialistId: "spec-1", isActive: true, createdAt: at(-1, 10) },
    ],
  });

  await prisma.booking.createMany({
    data: [
      { id: "booking-1", specialistId: "spec-1", childId: "child-1", parentId: "parent-1", status: "CONFIRMED", requestedAt: at(-3, 9), scheduledAt: at(0, 10), reason: "Follow-up session" },
      { id: "booking-2", specialistId: "spec-1", childId: "child-2", parentId: "parent-2", status: "COMPLETED", requestedAt: at(-10, 11), scheduledAt: at(-1, 14), reason: "Assessment review", completedAt: at(-1, 14, 30), completionNote: "Assessment reviewed with parent." },
      { id: "booking-3", specialistId: "spec-1", childId: "child-4", parentId: "parent-4", status: "PENDING", requestedAt: at(-1, 9), scheduledAt: at(4, 11), reason: "Initial consultation request" },
      { id: "booking-4", specialistId: "spec-1", childId: "child-1", parentId: "parent-1", status: "RESCHEDULE_PENDING", requestedAt: at(-2, 13), scheduledAt: at(3, 15), reason: "Reschedule request" },
      { id: "booking-5", specialistId: "spec-1", childId: "child-3", parentId: "parent-3", status: "CONFIRMED", requestedAt: at(-5, 10), scheduledAt: at(0, 15, 30), reason: "Progress review" },
      { id: "booking-6", specialistId: "spec-1", childId: "child-2", parentId: "parent-2", status: "REJECTED", requestedAt: at(-12, 8), scheduledAt: at(-7, 10), reason: "Additional session", rejectionReason: "Specialist unavailable that week" },
    ],
  });

  await prisma.bookingProposal.createMany({
    data: [
      { id: "proposal-1", bookingId: "booking-4", proposedAt: at(3, 15), note: "Would Thursday afternoon work?", status: "PENDING", createdAt: at(-1, 12) },
      { id: "proposal-2", bookingId: "booking-3", proposedAt: at(4, 11), note: "Alternative slot offered", status: "PENDING", createdAt: at(-1, 15) },
    ],
  });

  await prisma.milestone.createMany({
    data: [
      { id: "milestone-1", childId: "child-1", title: "First words", description: "Said 10 recognizable words", achievedAt: at(-200, 9) },
      { id: "milestone-2", childId: "child-1", title: "Independent walking", description: "Walked without support", achievedAt: at(-150, 9) },
      { id: "milestone-3", childId: "child-2", title: "Shape sorting", description: "Matched basic shapes", achievedAt: at(-120, 9) },
      { id: "milestone-4", childId: "child-3", title: "Sentence building", description: "Used three-word phrases", achievedAt: at(-90, 9) },
      { id: "milestone-5", childId: "child-4", title: "Naming colors", description: "Named four colors", achievedAt: at(-60, 9) },
    ],
  });

  await prisma.motherObservation.createMany({
    data: [
      { id: "observation-1", childId: "child-1", content: "Liam is more confident starting conversations at preschool.", observedAt: at(-6, 16) },
      { id: "observation-2", childId: "child-1", content: "Bedtime routine is calmer this week.", observedAt: at(-2, 20) },
      { id: "observation-3", childId: "child-2", content: "Mia enjoys sorting games and asks for them daily.", observedAt: at(-4, 15) },
      { id: "observation-4", childId: "child-3", content: "Noah gets frustrated when tasks change unexpectedly.", observedAt: at(-3, 17) },
      { id: "observation-5", childId: "child-4", content: "Ava is shy in new groups but warms up quickly.", observedAt: at(-5, 14) },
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

  await prisma.clinicalNote.createMany({
    data: [
      { id: "note-1", childId: "child-1", specialistId: "spec-1", bookingId: "booking-1", content: "Liam showed steady progress in expressive language. Parent reports improved confidence at preschool.", recommendation: "Continue daily reading practice.", createdAt: at(-2, 16) },
      { id: "note-2", childId: "child-2", specialistId: "spec-1", bookingId: "booking-2", content: "Mia completed the assessment calmly. Fine motor skills are within expected range.", recommendation: "Repeat the shape-sorting warm-up twice weekly.", createdAt: at(-4, 16) },
      { id: "note-3", childId: "child-3", specialistId: "spec-1", bookingId: "booking-5", content: "Noah required extra transitions support during the session.", createdAt: at(-1, 16) },
    ],
  });

  await prisma.activity.createMany({
    data: [
      { id: "activity-1", childId: "child-1", specialistId: "spec-1", title: "Daily reading practice", instructions: "Read together for 10 minutes and discuss two pictures.", category: "LANGUAGE", mediaReference: "storybook.pdf", durationMinutes: 10, frequency: "Daily", dueDate: at(7, 18), status: "COMPLETED", completed: true, completedAt: at(-2, 12), source: "SPECIALIST", createdAt: at(-3, 12) },
      { id: "activity-2", childId: "child-1", specialistId: "spec-1", title: "Emotion cards", instructions: "Name the feeling shown on each card and describe a time you felt that way.", category: "SOCIAL_EMOTIONAL", mediaReference: null, durationMinutes: 15, frequency: "3 times per week", dueDate: at(5, 18), status: "ASSIGNED", completed: false, source: "SPECIALIST", createdAt: at(-1, 12) },
      { id: "activity-3", childId: "child-2", specialistId: "spec-1", title: "Shape sorting warm-up", instructions: "Sort the shapes into matching groups without hints.", category: "COGNITIVE", mediaReference: "shapes.png", durationMinutes: 12, frequency: "Twice weekly", dueDate: at(6, 18), status: "IN_PROGRESS", completed: false, source: "SPECIALIST", createdAt: at(-2, 12) },
      { id: "activity-4", childId: "child-3", specialistId: "spec-1", title: "Transition timer", instructions: "Use a visual timer before each activity change.", category: "BEHAVIOR", mediaReference: null, durationMinutes: 5, frequency: "Daily", dueDate: at(4, 18), status: "ASSIGNED", completed: false, source: "SPECIALIST", createdAt: at(-1, 13) },
      { id: "activity-5", childId: "child-1", specialistId: "spec-1", title: "Old breathing exercise", instructions: "Superseded by emotion cards.", category: "WELLBEING", mediaReference: null, durationMinutes: 5, frequency: "Daily", dueDate: at(-1, 18), status: "RETRACTED", completed: false, source: "SPECIALIST", retractedAt: at(-1, 14), createdAt: at(-5, 12) },
    ],
  });

  await prisma.availabilitySlot.createMany({
    data: [
      ...[1, 2, 3, 4, 5].map((dayOfWeek) => ({ id: `slot-${dayOfWeek}`, specialistId: "spec-1", dayOfWeek, startTime: "09:00", endTime: "17:00" })),
      { id: "slot-1b", specialistId: "spec-1", dayOfWeek: 1, startTime: "17:30", endTime: "19:00" },
      { id: "slot-6", specialistId: "spec-1", dayOfWeek: 6, startTime: "10:00", endTime: "14:00" },
    ],
  });

  console.log("Seed complete. Login: specialist@mindbloom.test / Password123!");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
