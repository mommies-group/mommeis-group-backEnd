-- MVP core migration: booking completion + Jitsi room, appointment-linked notes,
-- activity assignment fields, and multiple availability slots per weekday.

-- CreateEnum
CREATE TYPE "ActivityStatus" AS ENUM ('ASSIGNED', 'IN_PROGRESS', 'COMPLETED', 'RETRACTED');

-- Booking: completion info and Jitsi room
ALTER TABLE "Booking"
    ADD COLUMN "completedAt" TIMESTAMP(3),
    ADD COLUMN "completionNote" TEXT,
    ADD COLUMN "jitsiRoom" TEXT;

UPDATE "Booking" SET "completedAt" = "updatedAt" WHERE "status" = 'COMPLETED';

CREATE UNIQUE INDEX "Booking_jitsiRoom_key" ON "Booking"("jitsiRoom");
CREATE INDEX "Booking_specialistId_scheduledAt_idx" ON "Booking"("specialistId", "scheduledAt");

-- Clinical note: link to the appointment it documents
ALTER TABLE "ClinicalNote"
    ADD COLUMN "bookingId" TEXT,
    ADD COLUMN "recommendation" TEXT;

UPDATE "ClinicalNote" n SET "bookingId" = (
    SELECT b."id" FROM "Booking" b
    WHERE b."childId" = n."childId"
      AND b."specialistId" = n."specialistId"
      AND b."status" IN ('CONFIRMED', 'COMPLETED')
    ORDER BY b."scheduledAt" DESC NULLS LAST, b."requestedAt" DESC
    LIMIT 1
);

CREATE INDEX "ClinicalNote_bookingId_idx" ON "ClinicalNote"("bookingId");

ALTER TABLE "ClinicalNote" ADD CONSTRAINT "ClinicalNote_bookingId_fkey"
    FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Activity: explicit assignment status, category, source and completion timestamp
ALTER TABLE "Activity"
    ADD COLUMN "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ADD COLUMN "category" TEXT NOT NULL DEFAULT 'GENERAL',
    ADD COLUMN "completedAt" TIMESTAMP(3),
    ADD COLUMN "source" TEXT NOT NULL DEFAULT 'SPECIALIST',
    ADD COLUMN "status" "ActivityStatus" NOT NULL DEFAULT 'ASSIGNED';

UPDATE "Activity"
SET "status" = CASE
    WHEN "retractedAt" IS NOT NULL THEN 'RETRACTED'::"ActivityStatus"
    WHEN "completed" = true THEN 'COMPLETED'::"ActivityStatus"
    ELSE 'ASSIGNED'::"ActivityStatus"
END;

UPDATE "Activity" SET "completedAt" = "updatedAt"
WHERE "completed" = true AND "completedAt" IS NULL;

CREATE INDEX "Activity_childId_status_idx" ON "Activity"("childId", "status");

-- Availability: allow multiple windows per weekday, with status/lock metadata
DROP INDEX "AvailabilitySlot_specialistId_dayOfWeek_key";

ALTER TABLE "AvailabilitySlot"
    ADD COLUMN "lockedUntil" TIMESTAMP(3),
    ADD COLUMN "status" TEXT NOT NULL DEFAULT 'ACTIVE';

CREATE INDEX "AvailabilitySlot_specialistId_dayOfWeek_idx"
    ON "AvailabilitySlot"("specialistId", "dayOfWeek");
