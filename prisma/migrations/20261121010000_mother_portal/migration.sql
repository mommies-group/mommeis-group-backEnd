-- Mother Portal MVP migration.
-- Adds mother accounts, child profile fields, booking history/cancellation,
-- separates milestone and activity catalogs from per-child records, and adds
-- behavior observation categories. Existing rows are renamed/backfilled rather
-- than dropped.

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
ALTER TYPE "BookingStatus" ADD VALUE IF NOT EXISTS 'CANCELLED';
ALTER TYPE "BookingStatus" ADD VALUE IF NOT EXISTS 'NO_SHOW';

CREATE TYPE "ConsultationType" AS ENUM ('ONLINE', 'IN_PERSON');
CREATE TYPE "VerificationStatus" AS ENUM ('PENDING', 'VERIFIED', 'REJECTED');
CREATE TYPE "Gender" AS ENUM ('MALE', 'FEMALE', 'OTHER');

-- ---------------------------------------------------------------------------
-- Specialist directory fields
-- ---------------------------------------------------------------------------
ALTER TABLE "Specialist"
    ADD COLUMN "specialties" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    ADD COLUMN "profileImageUrl" TEXT,
    ADD COLUMN "yearsExperience" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "consultationFee" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "verificationStatus" "VerificationStatus" NOT NULL DEFAULT 'VERIFIED';

UPDATE "Specialist"
SET "specialties" = ARRAY["specialty"]
WHERE cardinality("specialties") = 0;

-- ---------------------------------------------------------------------------
-- Mother account fields on Parent
-- ---------------------------------------------------------------------------
ALTER TABLE "Parent"
    ADD COLUMN "passwordHash" TEXT,
    ADD COLUMN "phone" TEXT,
    ADD COLUMN "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE "Parent" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- ---------------------------------------------------------------------------
-- Child profile fields
-- ---------------------------------------------------------------------------
ALTER TABLE "Child"
    ADD COLUMN "gender" "Gender",
    ADD COLUMN "photoUrl" TEXT,
    ADD COLUMN "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE "Child" ALTER COLUMN "updatedAt" DROP DEFAULT;

CREATE INDEX "Child_parentId_idx" ON "Child"("parentId");

-- ---------------------------------------------------------------------------
-- Booking: consultation metadata, cancellation and mother-history indexes
-- ---------------------------------------------------------------------------
ALTER TABLE "Booking"
    ADD COLUMN "durationMinutes" INTEGER NOT NULL DEFAULT 30,
    ADD COLUMN "consultationType" "ConsultationType" NOT NULL DEFAULT 'ONLINE',
    ADD COLUMN "meetingUrl" TEXT,
    ADD COLUMN "cancelledAt" TIMESTAMP(3),
    ADD COLUMN "cancellationReason" TEXT;

CREATE INDEX "Booking_parentId_status_idx" ON "Booking"("parentId", "status");
CREATE INDEX "Booking_parentId_scheduledAt_idx" ON "Booking"("parentId", "scheduledAt");

-- ---------------------------------------------------------------------------
-- Consent: sharing is disabled unless explicitly granted
-- ---------------------------------------------------------------------------
ALTER TABLE "Consent" ALTER COLUMN "isActive" SET DEFAULT false;

CREATE INDEX "Consent_specialistId_isActive_idx" ON "Consent"("specialistId", "isActive");

-- ---------------------------------------------------------------------------
-- MotherObservation -> BehaviorObservation
-- ---------------------------------------------------------------------------
ALTER TABLE "MotherObservation" RENAME TO "BehaviorObservation";
ALTER TABLE "BehaviorObservation" RENAME CONSTRAINT "MotherObservation_pkey" TO "BehaviorObservation_pkey";
ALTER TABLE "BehaviorObservation" RENAME CONSTRAINT "MotherObservation_childId_fkey" TO "BehaviorObservation_childId_fkey";

ALTER TABLE "BehaviorObservation"
    ADD COLUMN "category" TEXT NOT NULL DEFAULT 'GENERAL',
    ADD COLUMN "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE INDEX "BehaviorObservation_childId_observedAt_idx" ON "BehaviorObservation"("childId", "observedAt");
CREATE INDEX "BehaviorObservation_childId_category_idx" ON "BehaviorObservation"("childId", "category");

-- ---------------------------------------------------------------------------
-- Milestone (catalog) + ChildMilestone (per-child achievement)
-- ---------------------------------------------------------------------------
ALTER TABLE "Milestone" RENAME TO "ChildMilestone";
ALTER TABLE "ChildMilestone" RENAME CONSTRAINT "Milestone_pkey" TO "ChildMilestone_pkey";
ALTER TABLE "ChildMilestone" RENAME CONSTRAINT "Milestone_childId_fkey" TO "ChildMilestone_childId_fkey";

CREATE TABLE "Milestone" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "domain" TEXT NOT NULL DEFAULT 'GENERAL',
    "minAgeMonths" INTEGER,
    "maxAgeMonths" INTEGER,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Milestone_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Milestone_domain_idx" ON "Milestone"("domain");

ALTER TABLE "ChildMilestone"
    ADD COLUMN "milestoneId" TEXT,
    ADD COLUMN "achieved" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "notes" TEXT,
    ADD COLUMN "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- Backfill one catalog row per distinct legacy title, then link every old row.
INSERT INTO "Milestone" ("id", "title", "description", "domain", "isActive", "createdAt")
SELECT
    'ms-' || md5("title"),
    MIN("title"),
    MIN("description"),
    'GENERAL',
    true,
    CURRENT_TIMESTAMP
FROM "ChildMilestone"
GROUP BY "title";

UPDATE "ChildMilestone"
SET
    "milestoneId" = 'ms-' || md5("title"),
    "achieved" = ("achievedAt" IS NOT NULL);

ALTER TABLE "ChildMilestone" ALTER COLUMN "milestoneId" SET NOT NULL;
ALTER TABLE "ChildMilestone" ALTER COLUMN "updatedAt" DROP DEFAULT;

ALTER TABLE "ChildMilestone"
    DROP COLUMN "title",
    DROP COLUMN "description";

CREATE UNIQUE INDEX "ChildMilestone_childId_milestoneId_key"
    ON "ChildMilestone"("childId", "milestoneId");
CREATE INDEX "ChildMilestone_childId_achieved_idx"
    ON "ChildMilestone"("childId", "achieved");

ALTER TABLE "ChildMilestone" ADD CONSTRAINT "ChildMilestone_milestoneId_fkey"
    FOREIGN KEY ("milestoneId") REFERENCES "Milestone"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Activity (catalog) + ActivityAssignment (per-child assignment)
-- ---------------------------------------------------------------------------
ALTER TABLE "Activity" RENAME TO "ActivityAssignment";
ALTER TABLE "ActivityAssignment" RENAME CONSTRAINT "Activity_pkey" TO "ActivityAssignment_pkey";
ALTER TABLE "ActivityAssignment" RENAME CONSTRAINT "Activity_childId_fkey" TO "ActivityAssignment_childId_fkey";
ALTER TABLE "ActivityAssignment" RENAME CONSTRAINT "Activity_specialistId_fkey" TO "ActivityAssignment_specialistId_fkey";
ALTER INDEX "Activity_specialistId_childId_idx" RENAME TO "ActivityAssignment_specialistId_childId_idx";
ALTER INDEX "Activity_childId_status_idx" RENAME TO "ActivityAssignment_childId_status_idx";

CREATE TABLE "Activity" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "instructions" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'GENERAL',
    "mediaReference" TEXT,
    "durationMinutes" INTEGER NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Activity_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Activity_category_idx" ON "Activity"("category");

ALTER TABLE "ActivityAssignment" ADD COLUMN "activityId" TEXT;

-- Backfill one catalog row per distinct legacy activity definition.
INSERT INTO "Activity" (
    "id", "title", "instructions", "category", "mediaReference",
    "durationMinutes", "isActive", "createdAt", "updatedAt"
)
SELECT
    'act-' || md5("title" || '|' || "instructions" || '|' || "category" || '|' || "durationMinutes"::text),
    MIN("title"),
    MIN("instructions"),
    MIN("category"),
    MIN("mediaReference"),
    MIN("durationMinutes"),
    true,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM "ActivityAssignment"
GROUP BY ("title", "instructions", "category", "durationMinutes");

UPDATE "ActivityAssignment"
SET "activityId" = 'act-' || md5("title" || '|' || "instructions" || '|' || "category" || '|' || "durationMinutes"::text);

ALTER TABLE "ActivityAssignment" ALTER COLUMN "activityId" SET NOT NULL;

ALTER TABLE "ActivityAssignment"
    DROP COLUMN "title",
    DROP COLUMN "instructions",
    DROP COLUMN "category",
    DROP COLUMN "mediaReference",
    DROP COLUMN "durationMinutes";

CREATE INDEX "ActivityAssignment_activityId_idx" ON "ActivityAssignment"("activityId");

ALTER TABLE "ActivityAssignment" ADD CONSTRAINT "ActivityAssignment_activityId_fkey"
    FOREIGN KEY ("activityId") REFERENCES "Activity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
