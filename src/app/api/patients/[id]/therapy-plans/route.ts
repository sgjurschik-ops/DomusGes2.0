import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentProfessional, canEditClinical, audit } from "@/lib/server";
import { z } from "zod";
type Ctx = { params: Promise<{ id: string }> };
const payload = z.object({
  stage: z.number().int().min(1).max(4).optional(),
  performance: z
    .enum([
      "Sin observar",
      "Mantiene el rendimiento",
      "Pierde precisión o ritmo",
    ])
    .optional(),
  goal: z.string().min(1).max(200),
  area: z.string().max(40),
  level: z.enum(["Leve", "Moderada"]),
  fat: z.enum(["Habitual", "Elevada", "Baja"]),
  mode: z.enum(["centro", "casa"]),
  minutes: z.number().int().min(5).max(60),
  chosen: z.array(z.string().max(40)).max(30),
  status: z.enum([
    "Pendiente",
    "Realizada",
    "Parcial",
    "Modificada",
    "Ausencia",
  ]),
  notes: z.string().max(10000),
  date: z.iso.date(),
});
async function access(ctx: Ctx) {
  const { id } = await ctx.params;
  const prof = await getCurrentProfessional();
  const allowed =
    prof &&
    prof.userRole === "therapist" &&
    prof.role === "Terapia ocupacional" &&
    (await canEditClinical(prof, id)) &&
    !!(await db.patient.findFirst({
      where: { id, therapists: { some: { id: prof.id } } },
      select: { id: true },
    }));
  return { id, prof, allowed };
}
export async function GET(_req: NextRequest, ctx: Ctx) {
  const { id, prof, allowed } = await access(ctx);
  if (!prof)
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  if (!allowed)
    return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  return NextResponse.json(
    await db.therapyPlan.findMany({
      where: { patientId: id, professionalId: prof.id },
      orderBy: { updatedAt: "desc" },
      take: 100,
      select: { id: true, payload: true, updatedAt: true },
    }),
  );
}
export async function POST(req: NextRequest, ctx: Ctx) {
  const { id, prof, allowed } = await access(ctx);
  if (!prof)
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  if (!allowed)
    return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  const body = await req.json().catch(() => null);
  const parsed = payload.safeParse(body?.payload);
  if (!parsed.success)
    return NextResponse.json({ error: "VALIDATION" }, { status: 400 });
  const goal = await db.occupationalGoal.findFirst({
    where: { id: parsed.data.goal, occupationalProfile: { patientId: id } },
    select: { id: true },
  });
  if (!goal)
    return NextResponse.json({ error: "GOAL_NOT_FOUND" }, { status: 400 });
  let row;
  if (typeof body.id === "string") {
    const existing = await db.therapyPlan.findFirst({
      where: { id: body.id, patientId: id, professionalId: prof.id },
      select: { id: true },
    });
    if (!existing)
      return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    row = await db.therapyPlan.update({
      where: { id: existing.id },
      data: { payload: parsed.data },
    });
  } else {
    row = await db.therapyPlan.create({
      data: { patientId: id, professionalId: prof.id, payload: parsed.data },
    });
  }
  await audit(prof.id, "therapyPlan.save", "Patient", id);
  return NextResponse.json({
    id: row.id,
    payload: row.payload,
    updatedAt: row.updatedAt,
  });
}
