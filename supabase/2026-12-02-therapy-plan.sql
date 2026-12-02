BEGIN;
CREATE TABLE "TherapyPlan" (
  "id" TEXT PRIMARY KEY,
  "patientId" TEXT NOT NULL REFERENCES "Patient"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "professionalId" TEXT NOT NULL REFERENCES "Professional"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "payload" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "TherapyPlan_patientId_professionalId_updatedAt_idx" ON "TherapyPlan"("patientId","professionalId","updatedAt");
ALTER TABLE "TherapyPlan" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "TherapyPlan" FROM PUBLIC, anon, authenticated;
COMMIT;
