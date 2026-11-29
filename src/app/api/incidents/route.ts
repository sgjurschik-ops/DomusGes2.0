// GET  /api/incidents?patientId=&status=&limit= — incidencias que el/la
//      profesional puede ver (de un/a usuario/a o de todo el centro).
// POST /api/incidents — registra una incidencia. Body: IncidentInput + patientId.

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireProfessional, canViewClinical, canEditClinical, patientVisibilityWhere, buildResourceFilter, audit } from "@/lib/server";
import { cleanIncidentInput } from "@/lib/incidents";
import { INCIDENT_INCLUDE, mapIncident, errorResponse } from "./shared";

export async function GET(req: NextRequest) {
  try {
    const prof = await requireProfessional();
    // Administración no ve datos clínicos.
    if (prof.userRole === "admin") return NextResponse.json([]);
    const url = new URL(req.url);
    const patientId = url.searchParams.get("patientId");
    const status = url.searchParams.get("status");
    const resource = url.searchParams.get("resource");
    const limit = Math.min(Number(url.searchParams.get("limit")) || 200, 500);

    if (patientId && !(await canViewClinical(prof, patientId))) {
      return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
    }
    const rows = await db.incident.findMany({
      where: {
        ...(patientId ? { patientId } : { patient: { AND: [patientVisibilityWhere(prof), buildResourceFilter(resource)] } }),
        ...(status === "abierta" || status === "cerrada" ? { status } : {}),
      },
      include: INCIDENT_INCLUDE,
      orderBy: { occurredAt: "desc" },
      take: limit,
    });
    return NextResponse.json(rows.map(mapIncident));
  } catch (err) {
    return errorResponse("incidents GET", err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const prof = await requireProfessional();
    const body = await req.json().catch(() => ({}));
    const patientId = typeof body?.patientId === "string" ? body.patientId : "";
    if (!patientId) return NextResponse.json({ error: "VALIDATION", detail: "Falta el/la usuario/a" }, { status: 400 });
    if (!(await canEditClinical(prof, patientId))) {
      return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
    }
    const data = cleanIncidentInput(body);
    if (!data) return NextResponse.json({ error: "VALIDATION", detail: "Faltan el tipo o la fecha" }, { status: 400 });
    const row = await db.incident.create({
      data: { ...data, occurredAt: new Date(data.occurredAt), actions: JSON.stringify(data.actions), patientId, authorId: prof.id },
      include: INCIDENT_INCLUDE,
    });
    await audit(prof.id, "incident.create", "Incident", row.id, { patientId });
    return NextResponse.json(mapIncident(row), { status: 201 });
  } catch (err) {
    return errorResponse("incidents POST", err);
  }
}
