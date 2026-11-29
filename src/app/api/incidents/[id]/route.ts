// PATCH  /api/incidents/[id] — corrige o completa una incidencia.
// DELETE /api/incidents/[id] — la elimina.

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireProfessional, canEditClinical, audit } from "@/lib/server";
import { cleanIncidentInput } from "@/lib/incidents";
import { INCIDENT_INCLUDE, mapIncident, errorResponse } from "../shared";

type Ctx = { params: Promise<{ id: string }> };

async function loadEditable(id: string) {
  const prof = await requireProfessional();
  const row = await db.incident.findUnique({ where: { id }, select: { patientId: true } });
  if (!row) return { prof, error: NextResponse.json({ error: "NOT_FOUND" }, { status: 404 }) };
  if (!(await canEditClinical(prof, row.patientId))) {
    return { prof, error: NextResponse.json({ error: "FORBIDDEN" }, { status: 403 }) };
  }
  return { prof, patientId: row.patientId, error: null };
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const { prof, patientId, error } = await loadEditable(id);
    if (error) return error;
    const data = cleanIncidentInput(await req.json().catch(() => ({})));
    if (!data) return NextResponse.json({ error: "VALIDATION", detail: "Faltan el tipo o la fecha" }, { status: 400 });
    const row = await db.incident.update({
      where: { id },
      data: { ...data, occurredAt: new Date(data.occurredAt), actions: JSON.stringify(data.actions) },
      include: INCIDENT_INCLUDE,
    });
    await audit(prof.id, "incident.update", "Incident", id, { patientId });
    return NextResponse.json(mapIncident(row));
  } catch (err) {
    return errorResponse("incident PATCH", err);
  }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const { prof, patientId, error } = await loadEditable(id);
    if (error) return error;
    await db.incident.delete({ where: { id } });
    await audit(prof.id, "incident.delete", "Incident", id, { patientId });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse("incident DELETE", err);
  }
}
