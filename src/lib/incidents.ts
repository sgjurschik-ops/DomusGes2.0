// Registro de incidencias: opciones del formulario y limpieza de datos.
// Compartido entre navegador y servidor (sin iconos: esos van en la UI).

export const INCIDENT_TYPES = [
  "Caída",
  "Atragantamiento",
  "Conducta / agitación",
  "Desorientación / salida",
  "Lesión / herida",
  "Malestar / salud",
  "Otra",
] as const;

export const INCIDENT_PLACES = ["Sala", "Comedor", "Baño", "Pasillo", "Exterior", "Transporte", "Otro"] as const;

export const INCIDENT_INJURY = ["No", "Leve", "Requiere valoración"] as const;

export const INCIDENT_ACTIONS = [
  "Avisada la familia",
  "Avisado médico / enfermería",
  "Llamada al 112",
  "Revisar pautas",
] as const;

export const INCIDENT_STATUS = { open: "abierta", closed: "cerrada" } as const;
export type IncidentStatus = (typeof INCIDENT_STATUS)[keyof typeof INCIDENT_STATUS];

export interface IncidentDTO {
  id: string;
  patientId: string;
  patientName: string;
  authorId: string | null;
  authorName: string | null;
  authorRole: string | null;
  occurredAt: string; // ISO
  type: string;
  typeOther: string | null;
  responsible: string | null;
  place: string | null;
  description: string;
  injury: string | null;
  actions: string[];
  status: IncidentStatus;
  createdAt: string;
  updatedAt: string;
}

export interface IncidentInput {
  patientId?: string;
  occurredAt: string;
  type: string;
  typeOther: string | null;
  responsible: string | null;
  place: string | null;
  description: string;
  injury: string | null;
  actions: string[];
  status: IncidentStatus;
}

const pick = <T extends readonly string[]>(list: T, v: unknown): T[number] | null =>
  typeof v === "string" && (list as readonly string[]).includes(v) ? (v as T[number]) : null;

// Valida lo que llega del navegador. Devuelve null si falta lo imprescindible.
export function cleanIncidentInput(raw: unknown): Omit<IncidentInput, "patientId"> | null {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const type = pick(INCIDENT_TYPES, o.type);
  const occurred = typeof o.occurredAt === "string" ? new Date(o.occurredAt) : null;
  if (!type || !occurred || Number.isNaN(occurred.getTime())) return null;
  const actions = Array.isArray(o.actions) ? INCIDENT_ACTIONS.filter((a) => (o.actions as unknown[]).includes(a)) : [];
  const text = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
  return {
    occurredAt: occurred.toISOString(),
    type,
    typeOther: type === "Otra" ? text(o.typeOther, 120) : null,
    responsible: text(o.responsible, 120),
    place: pick(INCIDENT_PLACES, o.place),
    description: typeof o.description === "string" ? o.description.slice(0, 4000) : "",
    injury: pick(INCIDENT_INJURY, o.injury),
    actions,
    status: o.status === INCIDENT_STATUS.closed ? INCIDENT_STATUS.closed : INCIDENT_STATUS.open,
  };
}

// Nombre que se muestra del tipo: el texto libre si es "Otra".
export function incidentTypeLabel(i: { type: string; typeOther: string | null }): string {
  return i.type === "Otra" && i.typeOther ? i.typeOther : i.type;
}

export function parseActions(json: string | null | undefined): string[] {
  try {
    const v = JSON.parse(json ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}
