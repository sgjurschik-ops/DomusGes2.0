// /api/visits — list & create
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireProfessional, audit, mapVisit, buildMadridDateTime, isDayCenterPatient, canViewClinical, canEditClinical } from "@/lib/server";
import { visitCreateSchema } from "@/lib/schemas";

export async function GET(req: NextRequest) {
  const prof = await requireProfessional();
  const url = new URL(req.url);
  const patientId = url.searchParams.get("patientId");
  const kindParam = url.searchParams.get("kind");
  const kind = kindParam === "intervencion" ? "intervencion" : "seguimiento";

  // Build base filter
  const where: Record<string, unknown> = { kind };
  if (patientId) where.patientId = patientId;

  if (kind === "intervencion") {
    // PRIVACIDAD: las intervenciones son privadas del profesional autor.
    // Cada profesional (incluido admin) solo ve las suyas. Esto se fuerza
    // SIEMPRE en el servidor, no solo se oculta en la interfaz.
    where.therapistId = prof.id;
  } else if (patientId) {
    // Seguimientos de un paciente concreto: hay que tener permiso real
    // sobre ESE paciente (respeta pacientes restringidos para cualquier
    // rol, y el filtro de invitado/a para el resto de casos).
    if (!(await canViewClinical(prof, patientId))) {
      return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
    }
  } else if (prof.userRole === "guest") {
    // Listado sin paciente concreto: el invitado solo ve los suyos.
    where.therapistId = prof.id;
  } else if (prof.userRole !== "admin") {
    // Listado sin paciente concreto (ej. Informes): un/a terapeuta ve los
    // suyos y los de pacientes no restringidos, pero nunca los de un
    // paciente restringido al que no esté asignado/a.
    where.patient = {
      OR: [
        { restricted: false },
        { therapists: { some: { id: prof.id } } },
      ],
    };
  }

  const rows = await db.visit.findMany({
    where,
    include: {
      patient: { select: { firstName: true, lastName: true } },
      therapist: { select: { name: true } },
    },
    orderBy: { date: "desc" },
    take: patientId ? 200 : 50,
  });
  if (patientId) await audit(prof.id, "visit.list", "Patient", patientId);
  return NextResponse.json(rows.map(mapVisit));
}

export async function POST(req: NextRequest) {
  const prof = await requireProfessional();
  const body = await req.json();
  const parsed = visitCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "VALIDATION", issues: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }
  const d = parsed.data;

  if (!(await canEditClinical(prof, d.patientId))) {
    return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  }

  const date = buildMadridDateTime(d.date, d.time);
  // El autor de un registro recién creado es SIEMPRE el profesional de la
  // sesión: ni seguimientos ni intervenciones permiten elegir otro autor al
  // crear (el selector de terapeuta solo aparece al EDITAR). Así evitamos que
  // un id obsoleto o incorrecto en el formulario guarde el registro a nombre de
  // otra persona. La reasignación de autor sigue siendo posible al editar.
  const therapistId = prof.id;
  const row = await db.visit.create({
    data: {
      patientId: d.patientId,
      therapistId,
      date,
      durationMin: d.durationMin,
      title: d.title?.trim() || null,
      notes: d.notes,
      interventions: JSON.stringify(d.interventions),
      goalIds: JSON.stringify(d.goalIds ?? []),
      gasScores: JSON.stringify(d.gasScores ?? {}),
      tasks: JSON.stringify(d.tasks ?? []),
      kind: d.kind,
    },
    include: {
      patient: { select: { firstName: true, lastName: true } },
      therapist: { select: { name: true } },
    },
  });
  await audit(prof.id, "visit.create", "Visit", row.id, { patientId: row.patientId, kind: row.kind });
  return NextResponse.json(mapVisit(row), { status: 201 });
}
