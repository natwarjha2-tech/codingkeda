-- Live classes page: demo registrations from the public /live-classes form.
-- ADDITIVE ONLY: creates one new, empty table and two indexes. No existing table
-- or row is changed or deleted.
CREATE TABLE "LiveClassDemoRegistration" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL DEFAULT '',
    "subject" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LiveClassDemoRegistration_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "LiveClassDemoRegistration_email_idx" ON "LiveClassDemoRegistration"("email");
CREATE INDEX "LiveClassDemoRegistration_createdAt_idx" ON "LiveClassDemoRegistration"("createdAt");
