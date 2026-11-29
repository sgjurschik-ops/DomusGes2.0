import { NextResponse } from "next/server";
import { parseActions, type IncidentDTO, type IncidentStatus } from "@/lib/incidents";

export const INCIDENT_INCLUDE = {
  patient: { select: { firstName: true, lastName: true } },
  author: { select: { name: true, role: true } },
} as const;

type Row = {
  id: string; patientId: string; authorId: string | null; occurredAt: Date; type: string; place: string | null;
  typeOther: string | null; responsible: string | null; description: string; injury: string | null; actions: string; status: string; createdAt: Date; updatedAt: Date;
  patient: { firstName: string; lastName: string };
  author: { name: string; role: string } | null;
};

export function mapIncident(r: Row): IncidentDTO {
  return {
    id: r.id,
    patientId: r.patientId,
    patientName: `${r.patient.firstName} ${r.patient.lastName}`,
    authorId: r.authorId,
    authorName: r.author?.name ?? null,
    authorRole: r.author?.role ?? null,
    occurredAt: r.occurredAt.toISOString(),
    type: r.type,
    typeOther: r.typeOther,
    responsible: r.responsible,
    place: r.place,
    description: r.description,
    injury: r.injury,
    actions: parseActions(r.actions),
    status: (r.status === "cerrada" ? "cerrada" : "abierta") as IncidentStatus,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

export function errorResponse(tag: string, err: unknown) {
  const message = err instanceof Error ? err.message : String(err);
  if (message === "UNAUTHORIZED") return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  if (message === "FORBIDDEN") return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  console.error(`[${tag}]`, err);
  return NextResponse.json({ error: "SERVER_ERROR", detail: message }, { status: 500 });
}
