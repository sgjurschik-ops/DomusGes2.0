-- Nexo · Registro de incidencias (29/11/2026)
-- Pegar entero en Supabase → SQL Editor → Run.

CREATE TABLE IF NOT EXISTS "Incident" (
  "id"          TEXT         NOT NULL,
  "patientId"   TEXT         NOT NULL,
  "authorId"    TEXT,
  "occurredAt"  TIMESTAMP(3) NOT NULL,
  "type"        TEXT         NOT NULL,
  "place"       TEXT,
  "description" TEXT         NOT NULL DEFAULT '',
  "injury"      TEXT,
  "actions"     TEXT         NOT NULL DEFAULT '[]',
  "status"      TEXT         NOT NULL DEFAULT 'abierta',
  "createdAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"   TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Incident_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "Incident_patientId_occurredAt_idx" ON "Incident"("patientId", "occurredAt");
CREATE INDEX IF NOT EXISTS "Incident_status_occurredAt_idx" ON "Incident"("status", "occurredAt");
ALTER TABLE "Incident" ADD CONSTRAINT "Incident_patientId_fkey"
  FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Incident" ADD CONSTRAINT "Incident_authorId_fkey"
  FOREIGN KEY ("authorId") REFERENCES "Professional"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Incident" ENABLE ROW LEVEL SECURITY;

-- Comprobación: debe salir una fila con rowsecurity = true.
SELECT tablename, rowsecurity FROM pg_tables WHERE tablename = 'Incident';
