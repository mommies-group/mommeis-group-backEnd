-- Activity Management System: catalog ownership, metadata and clinical note snapshots

-- ---------------------------------------------------------------------------
-- 1. Activity catalog extensions
-- ---------------------------------------------------------------------------
ALTER TABLE "Activity"
  ADD COLUMN IF NOT EXISTS "description" TEXT,
  ADD COLUMN IF NOT EXISTS "developmentalArea" TEXT NOT NULL DEFAULT 'GENERAL',
  ADD COLUMN IF NOT EXISTS "minAge" INTEGER,
  ADD COLUMN IF NOT EXISTS "maxAge" INTEGER,
  ADD COLUMN IF NOT EXISTS "difficultyLevel" TEXT NOT NULL DEFAULT 'EASY',
  ADD COLUMN IF NOT EXISTS "materials" TEXT,
  ADD COLUMN IF NOT EXISTS "createdBySpecialistId" TEXT,
  ADD COLUMN IF NOT EXISTS "isGlobal" BOOLEAN NOT NULL DEFAULT false;

-- Existing catalog rows are reusable system activities and remain available to
-- every specialist. They keep their IDs and assignment history unchanged.
UPDATE "Activity"
SET "isGlobal" = true,
    "createdBySpecialistId" = NULL
WHERE "createdBySpecialistId" IS NULL;

CREATE INDEX IF NOT EXISTS "Activity_createdBySpecialistId_isActive_idx" ON "Activity"("createdBySpecialistId", "isActive");
CREATE INDEX IF NOT EXISTS "Activity_isGlobal_isActive_idx" ON "Activity"("isGlobal", "isActive");
CREATE INDEX IF NOT EXISTS "Activity_developmentalArea_idx" ON "Activity"("developmentalArea");

DO $$ BEGIN
  ALTER TABLE "Activity" ADD CONSTRAINT "Activity_createdBySpecialistId_fkey"
    FOREIGN KEY ("createdBySpecialistId") REFERENCES "Specialist"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- ---------------------------------------------------------------------------
-- 2. Clinical note activity snapshots
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "ClinicalNoteActivity" (
  "id" TEXT NOT NULL,
  "clinicalNoteId" TEXT NOT NULL,
  "activityId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "instructions" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "developmentalArea" TEXT NOT NULL,
  "durationMinutes" INTEGER NOT NULL,
  "difficultyLevel" TEXT NOT NULL,
  "materials" TEXT,
  "mediaReference" TEXT,
  "specialistNotes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "ClinicalNoteActivity_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ClinicalNoteActivity_clinicalNoteId_activityId_key" ON "ClinicalNoteActivity"("clinicalNoteId", "activityId");
CREATE INDEX IF NOT EXISTS "ClinicalNoteActivity_activityId_idx" ON "ClinicalNoteActivity"("activityId");
CREATE INDEX IF NOT EXISTS "ClinicalNoteActivity_clinicalNoteId_createdAt_idx" ON "ClinicalNoteActivity"("clinicalNoteId", "createdAt");

DO $$ BEGIN
  ALTER TABLE "ClinicalNoteActivity" ADD CONSTRAINT "ClinicalNoteActivity_clinicalNoteId_fkey"
    FOREIGN KEY ("clinicalNoteId") REFERENCES "ClinicalNote"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "ClinicalNoteActivity" ADD CONSTRAINT "ClinicalNoteActivity_activityId_fkey"
    FOREIGN KEY ("activityId") REFERENCES "Activity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
