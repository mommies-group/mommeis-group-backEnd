-- Clinical Notes CRUD: soft deletion and removable activity snapshots

-- ---------------------------------------------------------------------------
-- 1. Soft-delete clinical notes
-- ---------------------------------------------------------------------------
ALTER TABLE "ClinicalNote"
  ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "ClinicalNote_specialistId_deletedAt_idx" ON "ClinicalNote"("specialistId", "deletedAt");
CREATE INDEX IF NOT EXISTS "ClinicalNote_childId_deletedAt_idx" ON "ClinicalNote"("childId", "deletedAt");

-- ---------------------------------------------------------------------------
-- 2. Keep historical activity snapshots when a specialist removes an activity
--    from the current clinical note selection.
-- ---------------------------------------------------------------------------
ALTER TABLE "ClinicalNoteActivity"
  ADD COLUMN IF NOT EXISTS "removedAt" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "ClinicalNoteActivity_clinicalNoteId_removedAt_idx" ON "ClinicalNoteActivity"("clinicalNoteId", "removedAt");
