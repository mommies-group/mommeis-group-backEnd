-- Specialist pricing, Treatment Plans, Doctor-Scheduled Sessions, Invoices and Payments Migration

-- ---------------------------------------------------------------------------
-- 1. Enums
-- ---------------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE "TreatmentPlanStatus" AS ENUM (
    'DRAFT',
    'PENDING_MOTHER_APPROVAL',
    'MODIFICATION_REQUESTED',
    'APPROVED',
    'PENDING_PAYMENT',
    'ACTIVE',
    'COMPLETED',
    'CANCELLED',
    'DECLINED'
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "TreatmentSessionStatus" AS ENUM (
    'SCHEDULED',
    'COMPLETED',
    'CANCELLED',
    'RESCHEDULED',
    'NO_SHOW'
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "InvoiceStatus" AS ENUM (
    'ISSUED',
    'PAID',
    'CANCELLED',
    'REFUNDED'
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "PaymentStatus" AS ENUM (
    'UNPAID',
    'PENDING',
    'PAID',
    'FAILED',
    'REFUNDED'
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- ---------------------------------------------------------------------------
-- 2. Specialist Profile Pricing Fields
-- ---------------------------------------------------------------------------
ALTER TABLE "Specialist"
  ADD COLUMN IF NOT EXISTS "sessionFee" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "currency" TEXT NOT NULL DEFAULT 'EGP';

-- ---------------------------------------------------------------------------
-- 3. TreatmentPlan Table
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "TreatmentPlan" (
  "id" TEXT NOT NULL,
  "specialistId" TEXT NOT NULL,
  "childId" TEXT NOT NULL,
  "parentId" TEXT NOT NULL,
  "consultationBookingId" TEXT,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "treatmentGoals" TEXT,
  "totalSessions" INTEGER NOT NULL,
  "sessionDurationMinutes" INTEGER NOT NULL DEFAULT 30,
  "sessionFee" INTEGER NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'EGP',
  "subtotal" INTEGER NOT NULL,
  "discount" INTEGER NOT NULL DEFAULT 0,
  "totalAmount" INTEGER NOT NULL,
  "startDate" TIMESTAMP(3),
  "endDate" TIMESTAMP(3),
  "status" "TreatmentPlanStatus" NOT NULL DEFAULT 'DRAFT',
  "motherModificationRequest" TEXT,
  "modificationRequestedAt" TIMESTAMP(3),
  "approvedAt" TIMESTAMP(3),
  "activatedAt" TIMESTAMP(3),
  "completedAt" TIMESTAMP(3),
  "cancelledAt" TIMESTAMP(3),
  "cancellationReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "TreatmentPlan_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "TreatmentPlan_specialistId_status_idx" ON "TreatmentPlan"("specialistId", "status");
CREATE INDEX IF NOT EXISTS "TreatmentPlan_childId_specialistId_idx" ON "TreatmentPlan"("childId", "specialistId");
CREATE INDEX IF NOT EXISTS "TreatmentPlan_parentId_status_idx" ON "TreatmentPlan"("parentId", "status");

-- ---------------------------------------------------------------------------
-- 4. TreatmentPlanSession Table
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "TreatmentPlanSession" (
  "id" TEXT NOT NULL,
  "treatmentPlanId" TEXT NOT NULL,
  "sessionNumber" INTEGER NOT NULL,
  "specialistId" TEXT NOT NULL,
  "childId" TEXT NOT NULL,
  "scheduledAt" TIMESTAMP(3) NOT NULL,
  "durationMinutes" INTEGER NOT NULL DEFAULT 30,
  "sessionFee" INTEGER NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'EGP',
  "status" "TreatmentSessionStatus" NOT NULL DEFAULT 'SCHEDULED',
  "notes" TEXT,
  "completedAt" TIMESTAMP(3),
  "completionNote" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "TreatmentPlanSession_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "TreatmentPlanSession_treatmentPlanId_sessionNumber_key" ON "TreatmentPlanSession"("treatmentPlanId", "sessionNumber");
CREATE INDEX IF NOT EXISTS "TreatmentPlanSession_treatmentPlanId_status_idx" ON "TreatmentPlanSession"("treatmentPlanId", "status");
CREATE INDEX IF NOT EXISTS "TreatmentPlanSession_specialistId_scheduledAt_idx" ON "TreatmentPlanSession"("specialistId", "scheduledAt");
CREATE INDEX IF NOT EXISTS "TreatmentPlanSession_childId_scheduledAt_idx" ON "TreatmentPlanSession"("childId", "scheduledAt");

-- ---------------------------------------------------------------------------
-- 5. Booking Table Extensions
-- ---------------------------------------------------------------------------
ALTER TABLE "Booking"
  ADD COLUMN IF NOT EXISTS "priceSnapshot" INTEGER,
  ADD COLUMN IF NOT EXISTS "currency" TEXT DEFAULT 'EGP',
  ADD COLUMN IF NOT EXISTS "treatmentPlanId" TEXT,
  ADD COLUMN IF NOT EXISTS "treatmentPlanSessionId" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "Booking_treatmentPlanSessionId_key" ON "Booking"("treatmentPlanSessionId");
CREATE INDEX IF NOT EXISTS "Booking_treatmentPlanId_idx" ON "Booking"("treatmentPlanId");

-- ---------------------------------------------------------------------------
-- 6. ClinicalNote Table Extensions
-- ---------------------------------------------------------------------------
ALTER TABLE "ClinicalNote"
  ADD COLUMN IF NOT EXISTS "treatmentPlanSessionId" TEXT;

CREATE INDEX IF NOT EXISTS "ClinicalNote_treatmentPlanSessionId_idx" ON "ClinicalNote"("treatmentPlanSessionId");

-- ---------------------------------------------------------------------------
-- 7. TreatmentPlanHistory Table
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "TreatmentPlanHistory" (
  "id" TEXT NOT NULL,
  "treatmentPlanId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "fromStatus" "TreatmentPlanStatus",
  "toStatus" "TreatmentPlanStatus" NOT NULL,
  "actorRole" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "note" TEXT,
  "snapshot" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "TreatmentPlanHistory_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "TreatmentPlanHistory_treatmentPlanId_createdAt_idx" ON "TreatmentPlanHistory"("treatmentPlanId", "createdAt");

-- ---------------------------------------------------------------------------
-- 8. Invoice Table
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "Invoice" (
  "id" TEXT NOT NULL,
  "invoiceNumber" TEXT NOT NULL,
  "treatmentPlanId" TEXT NOT NULL,
  "parentId" TEXT NOT NULL,
  "childId" TEXT NOT NULL,
  "specialistId" TEXT NOT NULL,
  "sessionCount" INTEGER NOT NULL,
  "sessionFee" INTEGER NOT NULL,
  "subtotal" INTEGER NOT NULL,
  "discount" INTEGER NOT NULL DEFAULT 0,
  "totalAmount" INTEGER NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'EGP',
  "status" "InvoiceStatus" NOT NULL DEFAULT 'ISSUED',
  "paymentStatus" "PaymentStatus" NOT NULL DEFAULT 'UNPAID',
  "dueDate" TIMESTAMP(3),
  "paidAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "Invoice_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "Invoice_invoiceNumber_key" ON "Invoice"("invoiceNumber");
CREATE INDEX IF NOT EXISTS "Invoice_treatmentPlanId_idx" ON "Invoice"("treatmentPlanId");
CREATE INDEX IF NOT EXISTS "Invoice_parentId_paymentStatus_idx" ON "Invoice"("parentId", "paymentStatus");
CREATE INDEX IF NOT EXISTS "Invoice_specialistId_idx" ON "Invoice"("specialistId");

-- ---------------------------------------------------------------------------
-- 9. Payment Table
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "Payment" (
  "id" TEXT NOT NULL,
  "invoiceId" TEXT NOT NULL,
  "treatmentPlanId" TEXT NOT NULL,
  "parentId" TEXT NOT NULL,
  "amount" INTEGER NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'EGP',
  "paymentMethod" TEXT NOT NULL DEFAULT 'MOCK_GATEWAY',
  "transactionReference" TEXT,
  "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
  "paidAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "Payment_invoiceId_idx" ON "Payment"("invoiceId");
CREATE INDEX IF NOT EXISTS "Payment_treatmentPlanId_idx" ON "Payment"("treatmentPlanId");

-- ---------------------------------------------------------------------------
-- 10. Foreign Key Constraints
-- ---------------------------------------------------------------------------
DO $$ BEGIN
  ALTER TABLE "Booking" ADD CONSTRAINT "Booking_treatmentPlanId_fkey"
    FOREIGN KEY ("treatmentPlanId") REFERENCES "TreatmentPlan"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "Booking" ADD CONSTRAINT "Booking_treatmentPlanSessionId_fkey"
    FOREIGN KEY ("treatmentPlanSessionId") REFERENCES "TreatmentPlanSession"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "ClinicalNote" ADD CONSTRAINT "ClinicalNote_treatmentPlanSessionId_fkey"
    FOREIGN KEY ("treatmentPlanSessionId") REFERENCES "TreatmentPlanSession"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "TreatmentPlan" ADD CONSTRAINT "TreatmentPlan_specialistId_fkey"
    FOREIGN KEY ("specialistId") REFERENCES "Specialist"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "TreatmentPlan" ADD CONSTRAINT "TreatmentPlan_childId_fkey"
    FOREIGN KEY ("childId") REFERENCES "Child"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "TreatmentPlan" ADD CONSTRAINT "TreatmentPlan_parentId_fkey"
    FOREIGN KEY ("parentId") REFERENCES "Parent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "TreatmentPlan" ADD CONSTRAINT "TreatmentPlan_consultationBookingId_fkey"
    FOREIGN KEY ("consultationBookingId") REFERENCES "Booking"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "TreatmentPlanSession" ADD CONSTRAINT "TreatmentPlanSession_treatmentPlanId_fkey"
    FOREIGN KEY ("treatmentPlanId") REFERENCES "TreatmentPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "TreatmentPlanSession" ADD CONSTRAINT "TreatmentPlanSession_childId_fkey"
    FOREIGN KEY ("childId") REFERENCES "Child"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "TreatmentPlanHistory" ADD CONSTRAINT "TreatmentPlanHistory_treatmentPlanId_fkey"
    FOREIGN KEY ("treatmentPlanId") REFERENCES "TreatmentPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_treatmentPlanId_fkey"
    FOREIGN KEY ("treatmentPlanId") REFERENCES "TreatmentPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_parentId_fkey"
    FOREIGN KEY ("parentId") REFERENCES "Parent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_childId_fkey"
    FOREIGN KEY ("childId") REFERENCES "Child"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_specialistId_fkey"
    FOREIGN KEY ("specialistId") REFERENCES "Specialist"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "Payment" ADD CONSTRAINT "Payment_invoiceId_fkey"
    FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
