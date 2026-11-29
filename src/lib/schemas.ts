// Zod schemas — single source of truth for form validation AND API request validation.
// Each schema produces a TS type via z.infer so forms and endpoints agree.

import { z } from "zod";

// ─── Constants ───────────────────────────────────────────────────────────────

export const SPECIALTIES = ["Fisioterapia", "Psicología", "Neuropsicología", "T. Ocupacional", "Trabajo Social", "Terapeuta Petö", "Cuidados", "Logopedia"] as const;
export const PATIENT_STATUSES = ["Activo", "En seguimiento", "Alta", "Pausado"] as const;

// Recurso/centro de procedencia del/de la usuario/a. Extensible a propósito: para
// añadir un nuevo recurso en el futuro (otra asociación, una residencia…)
// basta con añadir una línea aquí — nada más del código depende de que
// solo existan estos dos.
export const RESOURCE_KEYS = ["Domicilio", "Asociación EM"] as const;
export const APPOINTMENT_TYPES = ["Sesión", "Valoración", "Seguimiento", "Coordinación"] as const;
export interface ResourceConfig {
  key: (typeof RESOURCE_KEYS)[number];
  label: string;
  billable: boolean;
  hasRoutePlanning: boolean;
  /** Color identificativo del centro en la agenda. */
  color: string;
  /** Duración por defecto (en minutos) de las citas de este centro. */
  defaultDurationMin: number;
  /** Tipos de cita disponibles para este centro (si difieren de los globales). */
  appointmentTypes: readonly string[];
}
export const RESOURCES: ResourceConfig[] = [
  { key: "Domicilio", label: "Domicilio", billable: true, hasRoutePlanning: true, color: "#2563eb", defaultDurationMin: 60, appointmentTypes: APPOINTMENT_TYPES },
  { key: "Asociación EM", label: "Asociación EM", billable: false, hasRoutePlanning: false, color: "#7c3aed", defaultDurationMin: 45, appointmentTypes: APPOINTMENT_TYPES },
];
export function isBillableResource(resource: string | null): boolean {
  // A patient with no resource assigned yet defaults to billable=true —
  // safer to flag it for review than to silently exclude it from billing.
  if (!resource) return true;
  return RESOURCES.find((r) => r.key === resource)?.billable ?? true;
}
export function getResourceConfig(resource: string | null): ResourceConfig | undefined {
  if (!resource) return undefined;
  return RESOURCES.find((r) => r.key === resource);
}
// Clave del recurso "Asociación EM" (evita literales repartidos por el código).
export const EM_RESOURCE_KEY = "Asociación EM";
// Clasificación interna de los/las usuarios/as del recurso "Asociación EM":
// distingue a quién pertenece al Centro de día de quién es de la Asociación.
export const EM_CATEGORIES = ["Centro de día", "Asociación"] as const;
export type EmCategory = (typeof EM_CATEGORIES)[number];
// Perfiles profesionales de Asociación EM. "Administrador" se conserva como
// perfil de gestión (no clínico); no forma parte de los 7 perfiles clínicos
// pero debe seguir siendo un valor válido para las cuentas de gestión.
// Los permisos NO dependen de este campo, sino de `userRole` (admin/therapist/
// guest), así que la profesión es solo una etiqueta.
export const PROFESSIONAL_ROLES = [
  "Terapia ocupacional",
  "Fisioterapia",
  "Psicología",
  "Neuropsicología",
  "Trabajo Social",
  "Terapeuta Petö",
  "Cuidados",
  "Logopedia",
  "Administrador",
] as const;
export const APPOINTMENT_STATUSES = [
  "programada",
  "completada",
  "cancelada",
  "no_show",
] as const;
export const ASSESSMENT_SCALES = [
  "VAVDI",
  "Barthel",
  "Lawton-Brody",
  "COPM",
  "9HPT",
  "Box and Block",
  "TUG",
  "JAMAR",
  "Minnesota",
  "Monofilamentos",
  "Esterognosia",
  "Propiocepción",
  "MFIS",
  "Inventario de AVDs",
] as const;

// Scales with a structured, item-by-item form (score is computed, not
// typed in by hand). Any scale not in this list keeps the free-text score
// field as before.
export const STRUCTURED_SCALES = ["Barthel", "Lawton-Brody", "VAVDI", "COPM", "9HPT", "Box and Block", "TUG", "JAMAR", "Minnesota", "MFIS"] as const;
export type StructuredScale = (typeof STRUCTURED_SCALES)[number];

// Qualitative scales — observation text only, no numeric score.
export const QUALITATIVE_SCALES = ["Monofilamentos", "Esterognosia", "Propiocepción"] as const;
export type QualitativeScale = (typeof QUALITATIVE_SCALES)[number];

// Groups for UI display (dropdown, evolution table).
export const SCALE_GROUPS = [
  { label: "AVD", scales: ["Barthel", "Lawton-Brody", "VAVDI"] },
  { label: "Desempeño ocupacional", scales: ["COPM"] },
  { label: "Fuerza", scales: ["JAMAR"] },
  { label: "Destreza", scales: ["9HPT", "Box and Block", "Minnesota"] },
  { label: "Sensibilidad", scales: ["Monofilamentos", "Esterognosia", "Propiocepción"] },
  { label: "Movilidad", scales: ["TUG"] },
  { label: "Fatiga", scales: ["MFIS"] },
] as const;

// Categories for the assessment-form scale picker (sub-tabs in the
// "Valoración" tab). Distinct from SCALE_GROUPS above, which drives the
// (more granular) evolution-table grouping — kept separate so each view
// can group scales the way that's clearest for its own purpose.
export const ASSESSMENT_CATEGORIES = [
  { key: "avd", label: "AVD", scales: ["VAVDI", "Barthel", "Lawton-Brody", "COPM", "TUG", "Inventario de AVDs"] },
  { key: "destreza", label: "Destreza", scales: ["9HPT", "Box and Block", "JAMAR", "Minnesota"] },
  { key: "sensibilidad", label: "Sensibilidad", scales: ["Monofilamentos", "Esterognosia", "Propiocepción"] },
  { key: "fatiga", label: "Fatiga", scales: ["MFIS"] },
  { key: "cognitiva", label: "Cognitiva", scales: [] },
] as const;

// Escalas que solo se ofrecen a usuarios/as del recurso "Asociación EM"
// (tanto Centro de día como Asociación). El selector de Valoración las oculta
// para Domicilio.
export const EM_ONLY_SCALES = ["Inventario de AVDs"] as const;

// Escalas disponibles para cada PERFIL profesional. Hoy todas las escalas son
// de Terapia ocupacional; el resto de perfiles arrancan sin escalas y se irán
// añadiendo poco a poco. Cada profesional solo ve/registra y solo ve en la
// evolución las escalas de su perfil.
export const PROFESSION_SCALES: Record<string, readonly string[]> = {
  "Terapia ocupacional": ASSESSMENT_SCALES,
  "Fisioterapia": [],
  "Psicología": [],
  "Neuropsicología": [],
  "Trabajo Social": [],
  "Terapeuta Petö": [],
  "Logopedia": [],
  "Cuidados": [],
  "Administrador": [],
};

// Escalas permitidas para un rol dado (vacío si el rol no tiene escalas aún).
export function scalesForRole(role: string | null | undefined): readonly string[] {
  if (!role) return [];
  return PROFESSION_SCALES[role] ?? [];
}

export const PROFESSIONAL_COLORS = [
  "#1a5c58", // brand teal
  "#5b3fa0",
  "#c17f3a",
  "#b03060",
  "#2a6b3f",
  "#1a5c80",
  "#7c3a3a",
  "#5c5c8a",
];

// ─── Login ───────────────────────────────────────────────────────────────────

export const loginSchema = z.object({
  email: z.string().email("Email no válido"),
  password: z.string().min(1, "La contraseña es obligatoria"),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Introduce tu contraseña actual"),
    newPassword: z.string().min(8, "La nueva contraseña debe tener al menos 8 caracteres"),
    confirmPassword: z.string().min(1, "Confirma la nueva contraseña"),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: "Las contraseñas no coinciden",
    path: ["confirmPassword"],
  });
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

// ─── Professional ────────────────────────────────────────────────────────────

export const professionalCreateSchema = z
  .object({
    name: z.string().min(2, "El nombre es obligatorio"),
    email: z.string().optional().default(""),
    role: z.enum(PROFESSIONAL_ROLES, { error: "Rol no válido" }),
    numColegiado: z.string().optional().default(""),
    phone: z.string().optional().default(""),
    color: z.string().default("#1a5c58"),
    isAdmin: z.boolean().default(false),
    userRole: z.enum(["admin", "therapist", "guest"]).default("therapist"),
    password: z.string().optional().default(""),
    confirmPassword: z.string().optional().default(""),
  })
  .superRefine((d, ctx) => {
    // Non-guest accounts require a valid email
    if (d.userRole !== "guest") {
      if (!d.email || !d.email.includes("@")) {
        ctx.addIssue({ code: "custom", path: ["email"], message: "Email no válido" });
      }
    }
    // Non-guest accounts require a password of at least 8 chars
    if (d.userRole !== "guest") {
      if (!d.password || d.password.length < 8) {
        ctx.addIssue({ code: "custom", path: ["password"], message: "Mínimo 8 caracteres" });
      }
      if (d.password !== d.confirmPassword) {
        ctx.addIssue({ code: "custom", path: ["confirmPassword"], message: "Las contraseñas no coinciden" });
      }
    }
  });
export type ProfessionalCreateInput = z.infer<typeof professionalCreateSchema>;

export const professionalUpdateSchema = z.object({
  name: z.string().min(2, "El nombre es obligatorio"),
  email: z.string().email("Email no válido"),
  role: z.enum(PROFESSIONAL_ROLES),
  numColegiado: z.string().optional().default(""),
  phone: z.string().optional().default(""),
  color: z.string().default("#1a5c58"),
  isActive: z.boolean().default(true),
  isAdmin: z.boolean().default(false),
  userRole: z.enum(["admin", "therapist", "guest"]).default("therapist"),
});
export type ProfessionalUpdateInput = z.infer<typeof professionalUpdateSchema>;

// ─── Patient ─────────────────────────────────────────────────────────────────

export const patientCreateSchema = z
  .object({
    firstName: z.string().min(2, "El nombre es obligatorio"),
    lastName: z.string().min(2, "Los apellidos son obligatorios"),
    specialty: z.enum(SPECIALTIES),
    status: z.enum(PATIENT_STATUSES).default("Activo"),
    resource: z.enum(RESOURCE_KEYS, { error: "Selecciona un recurso" }),
    // Solo aplica al recurso "Asociación EM"; obligatorio en ese caso
    // (ver superRefine). Para el resto queda null/undefined.
    emCategory: z.enum(EM_CATEGORIES).nullish(),
    phone: z.string().optional().default(""),
    address: z.string().optional().default(""),
    diagnosis: z.string().optional().default(""),
    objective: z.string().optional().default(""),
    alerts: z.array(z.string().min(1).max(60)).default([]),
    startDate: z.string().min(1, "La fecha de inicio es obligatoria"),
    referentName: z.string().optional().default(""),
    referentPhone: z.string().optional().default(""),
    referent: z.string().optional().default(""),
    careTeamReferent: z.string().optional().default(""),
    informedConsent: z.boolean().optional().default(false),
    therapistIds: z.array(z.string()).default([]),
  })
  .superRefine((d, ctx) => {
    // En Asociación EM la clasificación es obligatoria; en el resto de
    // recursos no debe pedirse.
    if (d.resource === EM_RESOURCE_KEY && !d.emCategory) {
      ctx.addIssue({
        code: "custom",
        path: ["emCategory"],
        message: "Selecciona la clasificación (Centro de día o Asociación)",
      });
    }
  });
export type PatientCreateInput = z.infer<typeof patientCreateSchema>;

// ─── Visit ───────────────────────────────────────────────────────────────────

export const VISIT_KINDS = ["seguimiento", "intervencion"] as const;
export type VisitKind = (typeof VISIT_KINDS)[number];

export const visitCreateSchema = z.object({
  patientId: z.string().min(1, "Paciente obligatorio"),
  therapistId: z.string().min(1, "Profesional obligatorio"),
  date: z.string().min(1, "La fecha es obligatoria"),
  time: z.string().min(1, "La hora es obligatoria"),
  durationMin: z.coerce.number().int().min(15).max(240).default(60),
  // Título opcional: si se deja vacío se muestra "Seguimiento"/"Intervención".
  title: z.string().trim().max(200).default(""),
  notes: z.string().min(1, "Las notas clínicas son obligatorias"),
  interventions: z.array(z.string()).default([]),
  goalIds: z.array(z.string()).default([]),
  gasScores: z.record(z.string(), z.number().int().min(-2).max(2)).default({}),
  tasks: z.array(z.object({ id: z.string(), text: z.string(), completed: z.boolean() })).default([]),
  kind: z.enum(VISIT_KINDS).default("seguimiento"),
});
export type VisitCreateInput = z.infer<typeof visitCreateSchema>;

export const visitUpdateSchema = z.object({
  therapistId: z.string().min(1, "Profesional obligatorio"),
  date: z.string().min(1, "La fecha es obligatoria"),
  time: z.string().min(1, "La hora es obligatoria"),
  durationMin: z.coerce.number().int().min(15).max(240).default(60),
  // Título opcional: si se deja vacío se muestra "Seguimiento"/"Intervención".
  title: z.string().trim().max(200).default(""),
  notes: z.string().min(1, "Las notas clínicas son obligatorias"),
  interventions: z.array(z.string()).default([]),
  goalIds: z.array(z.string()).default([]),
  gasScores: z.record(z.string(), z.number().int().min(-2).max(2)).default({}),
  tasks: z.array(z.object({ id: z.string(), text: z.string(), completed: z.boolean() })).default([]),
  kind: z.enum(VISIT_KINDS).default("seguimiento"),
});
export type VisitUpdateInput = z.infer<typeof visitUpdateSchema>;

// ─── Assessment ──────────────────────────────────────────────────────────────

export const assessmentCreateSchema = z.object({
  patientId: z.string().min(1, "Paciente obligatorio"),
  therapistId: z.string().min(1, "Profesional obligatorio"),
  scale: z.enum(ASSESSMENT_SCALES),
  score: z.string().min(1, "La puntuación es obligatoria"),
  // Only present for structured scales (Barthel, Lawton-Brody, VAVDI, COPM):
  // a map of item id -> score for that item, used to recompute the total
  // and let the report show the per-item breakdown later if needed.
  itemScores: z.record(z.string(), z.number()).optional(),
  // For COPM: stores problem descriptions; for Barthel/VAVDI: strengths/areas.
  areaSummary: z.any().optional(),
  // JSON serializado del "Inventario de AVDs" (solo esa escala).
  inventoryData: z.string().optional(),
  notes: z.string().optional().default(""),
  date: z.string().min(1, "La fecha es obligatoria"),
});
export type AssessmentCreateInput = z.infer<typeof assessmentCreateSchema>;

// Editing an existing assessment never changes which patient/therapist it
// belongs to — only the scale's answers, date or notes.
export const assessmentUpdateSchema = z.object({
  scale: z.enum(ASSESSMENT_SCALES),
  score: z.string().min(1, "La puntuación es obligatoria"),
  itemScores: z.record(z.string(), z.number()).optional(),
  areaSummary: z.any().optional(),
  // JSON serializado del "Inventario de AVDs" (solo esa escala).
  inventoryData: z.string().optional(),
  notes: z.string().optional().default(""),
  date: z.string().min(1, "La fecha es obligatoria"),
});
export type AssessmentUpdateInput = z.infer<typeof assessmentUpdateSchema>;

// ─── Appointment ─────────────────────────────────────────────────────────────

// Computes minutes between two "HH:mm" strings on the same day. Used by the
// schemas below so the person only ever types a start and an end time —
// duration is always derived, never typed in directly.
function diffMinutes(start: string, end: string): number {
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  return eh * 60 + em - (sh * 60 + sm);
}

export const appointmentCreateSchema = z
  .object({
    patientId: z.string().min(1, "Paciente obligatorio"),
    therapistId: z.string().min(1, "Profesional obligatorio"),
    date: z.string().min(1, "La fecha es obligatoria"),
    time: z.string().min(1, "La hora de inicio es obligatoria"),
    endTime: z.string().min(1, "La hora de fin es obligatoria"),
    type: z.enum(APPOINTMENT_TYPES).default("Sesión"),
    notes: z.string().optional().default(""),
  })
  .refine((d) => diffMinutes(d.time, d.endTime) >= 15, {
    message: "La hora de fin debe ser al menos 15 minutos después del inicio",
    path: ["endTime"],
  })
  .transform((d) => ({ ...d, durationMin: diffMinutes(d.time, d.endTime) }));
export type AppointmentCreateInput = z.infer<typeof appointmentCreateSchema>;

export const appointmentMoveSchema = z.object({
  id: z.string(),
  start: z.string(), // ISO datetime
  durationMin: z.coerce.number().int().min(15).max(480).optional(),
});
export type AppointmentMoveInput = z.infer<typeof appointmentMoveSchema>;

export const appointmentStatusUpdateSchema = z.object({
  status: z.enum(APPOINTMENT_STATUSES),
});
export type AppointmentStatusUpdateInput = z.infer<typeof appointmentStatusUpdateSchema>;

export const appointmentUpdateSchema = z
  .object({
    patientId: z.string().min(1, "Paciente obligatorio"),
    therapistId: z.string().min(1, "Profesional obligatorio"),
    date: z.string().min(1, "La fecha es obligatoria"),
    time: z.string().min(1, "La hora de inicio es obligatoria"),
    endTime: z.string().min(1, "La hora de fin es obligatoria"),
    type: z.enum(APPOINTMENT_TYPES).default("Sesión"),
    notes: z.string().optional().default(""),
  })
  .refine((d) => diffMinutes(d.time, d.endTime) >= 15, {
    message: "La hora de fin debe ser al menos 15 minutos después del inicio",
    path: ["endTime"],
  })
  .transform((d) => ({ ...d, durationMin: diffMinutes(d.time, d.endTime) }));
export type AppointmentUpdateInput = z.infer<typeof appointmentUpdateSchema>;

export const slotReservationCreateSchema = z
  .object({
    therapistId: z.string().min(1, "Profesional obligatorio"),
    categoryId: z.string().optional(),
    title: z.string().min(1, "El título es obligatorio"),
    date: z.string().min(1, "La fecha es obligatoria"),
    time: z.string().min(1, "La hora de inicio es obligatoria"),
    endTime: z.string().min(1, "La hora de fin es obligatoria"),
  })
  .refine((d) => diffMinutes(d.time, d.endTime) >= 15, {
    message: "La hora de fin debe ser al menos 15 minutos después del inicio",
    path: ["endTime"],
  })
  .transform((d) => ({ ...d, durationMin: diffMinutes(d.time, d.endTime) }));
export type SlotReservationCreateInput = z.infer<typeof slotReservationCreateSchema>;

export const slotReservationUpdateSchema = z
  .object({
    therapistId: z.string().min(1, "Profesional obligatorio"),
    categoryId: z.string().optional(),
    title: z.string().min(1, "El título es obligatorio"),
    date: z.string().min(1, "La fecha es obligatoria"),
    time: z.string().min(1, "La hora de inicio es obligatoria"),
    endTime: z.string().min(1, "La hora de fin es obligatoria"),
  })
  .refine((d) => diffMinutes(d.time, d.endTime) >= 15, {
    message: "La hora de fin debe ser al menos 15 minutos después del inicio",
    path: ["endTime"],
  })
  .transform((d) => ({ ...d, durationMin: diffMinutes(d.time, d.endTime) }));
export type SlotReservationUpdateInput = z.infer<typeof slotReservationUpdateSchema>;

export const slotReservationMoveSchema = z.object({
  id: z.string(),
  start: z.string(), // ISO datetime
  durationMin: z.coerce.number().int().min(15).max(480).optional(),
});
export type SlotReservationMoveInput = z.infer<typeof slotReservationMoveSchema>;

// ─── Reservation categories (per-professional labels with a color, used to
// tag slot reservations as e.g. "Trabajo", "Personal", "Vacaciones") ────────

export const reservationCategoryCreateSchema = z.object({
  name: z.string().min(1, "El nombre es obligatorio").max(40, "Máximo 40 caracteres"),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Color inválido"),
});
export type ReservationCategoryCreateInput = z.infer<typeof reservationCategoryCreateSchema>;

export const reservationCategoryUpdateSchema = z.object({
  name: z.string().min(1, "El nombre es obligatorio").max(40, "Máximo 40 caracteres"),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Color inválido"),
});
export type ReservationCategoryUpdateInput = z.infer<typeof reservationCategoryUpdateSchema>;
