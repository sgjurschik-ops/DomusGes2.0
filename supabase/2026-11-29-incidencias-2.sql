-- Nexo · Incidencias: tipo libre ("Otra") y responsable (29/11/2026)
ALTER TABLE "Incident" ADD COLUMN IF NOT EXISTS "typeOther" TEXT;
ALTER TABLE "Incident" ADD COLUMN IF NOT EXISTS "responsible" TEXT;
