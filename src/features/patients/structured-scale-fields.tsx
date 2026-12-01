"use client";

import { useState } from "react";

import {
  STRUCTURED_SCALE_DEFINITIONS,
  SCALE_BLOCKS,
  computeScaleTotal,
  computeScaleSubscales,
  generateAreaSummaryData,
  formatScaleScore,
  JAMAR_ES_SOURCE, NHPT_ES_SOURCE, JAMAR_PERCENTILES, jamarHand, jamarReference, jamarNormRow, clinicalNumber,
  TUG_AIDS,
  TUG_ASSISTANCE,
  type ScaleItem,
} from "@/lib/scales";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { AreaSummaryView } from "./area-summary-view";

type Props = {
  scale: string;
  itemScores: Record<string, number>;
  onChange: (itemScores: Record<string, number>) => void;
};

const MEASUREMENT_SCALES = ["9HPT", "Box and Block", "TUG", "JAMAR", "Minnesota"];

// Renders the item-by-item form for a structured scale (Barthel,
// Lawton-Brody, VAVDI) or a measurement scale (9HPT, Box and Block, TUG),
// and shows the live computed total + interpretation underneath.
export function StructuredScaleFields({ scale, itemScores, onChange }: Props) {
  // Measurement scales — specific form fields
  if (MEASUREMENT_SCALES.includes(scale)) {
    return <MeasurementScaleFields scale={scale} itemScores={itemScores} onChange={onChange} />;
  }

  const def = STRUCTURED_SCALE_DEFINITIONS[scale];
  if (!def) return null;

  function setItem(itemId: string, value: number) {
    onChange({ ...itemScores, [itemId]: value });
  }

  const total = computeScaleTotal(scale, itemScores);
  const answeredCount = def.items.filter((i) => itemScores[i.id] !== undefined).length;
  const isComplete = answeredCount === def.items.length;
  const areaSummaryData = isComplete ? generateAreaSummaryData(scale, itemScores) : null;
  const blocks = SCALE_BLOCKS[scale];
  const subscaleTotals = computeScaleSubscales(scale, itemScores);

  return (
    <div className="sm:col-span-2 space-y-4">
      <p className="text-xs text-muted-foreground">{def.description}</p>

      {blocks ? (
        blocks.map((block) => (
          <div key={block.title} className="space-y-3">
            <p className="text-xs font-semibold text-foreground">{block.title}</p>
            <div className="space-y-3">
              {block.items.map((item) => (
                <ScaleItemRow
                  key={item.id}
                  item={item}
                  value={itemScores[item.id]}
                  onChange={(v) => setItem(item.id, v)}
                />
              ))}
            </div>
          </div>
        ))
      ) : (
        <div className="space-y-3">
          {def.items.map((item) => (
            <ScaleItemRow
              key={item.id}
              item={item}
              value={itemScores[item.id]}
              onChange={(v) => setItem(item.id, v)}
            />
          ))}
        </div>
      )}

      {subscaleTotals && (
        <div className="grid sm:grid-cols-3 gap-2">
          {subscaleTotals.map((s) => (
            <div key={s.title} className="rounded-lg border px-3 py-2 text-center">
              <p className="text-xs text-muted-foreground">{s.title}</p>
              <p className="text-sm font-semibold">{s.total}/{s.maxScore}</p>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between rounded-lg border bg-muted/40 px-4 py-3">
        <div>
          <p className="text-xs text-muted-foreground">
            {answeredCount}/{def.items.length} ítems respondidos
          </p>
          <p className="text-sm font-semibold">
            Puntuación total: {total}/{def.maxScore}
          </p>
        </div>
        <p
          className={
            "text-sm font-medium " + (isComplete ? "text-foreground" : "text-muted-foreground italic")
          }
        >
          {isComplete ? def.interpret(total) : "Responde todos los ítems para ver la interpretación"}
        </p>
      </div>

      {areaSummaryData && <AreaSummaryView data={areaSummaryData} />}
    </div>
  );
}

function ScaleItemRow({
  item,
  value,
  onChange,
}: {
  item: ScaleItem;
  value: number | undefined;
  onChange: (value: number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs">{item.label}</Label>
      <Select value={value !== undefined ? String(value) : ""} onValueChange={(v) => onChange(Number(v))}>
        <SelectTrigger className={"w-full " + (value === undefined ? "bg-muted/60" : "")}>
          <SelectValue placeholder="Seleccionar" />
        </SelectTrigger>
        <SelectContent>
          {item.options.map((opt) => (
            <SelectItem key={opt.value} value={String(opt.value)}>
              {opt.description ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className="block w-full text-left">{opt.value} — {opt.label}</span>
                  </TooltipTrigger>
                  <TooltipContent side="right" className="max-w-xs text-sm leading-relaxed p-3">
                    {opt.description}
                  </TooltipContent>
                </Tooltip>
              ) : (
                <>{opt.value} — {opt.label}</>
              )}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

// ─── Measurement scale form fields ──────────────────────────────────────────
function MeasurementScaleFields({ scale, itemScores, onChange }: Props) {
  function set(key: string, value: number | string) {
    const next = { ...itemScores };
    if (value === "") delete next[key];
    else {
      const num = typeof value === "string" ? Number(value) : value;
      if (!Number.isFinite(num) || num < 0) return;
      next[key] = num;
    }
    onChange(next);
  }

  const score = formatScaleScore(scale, itemScores);

  if (scale === "9HPT") {
    return (
      <div className="sm:col-span-2 space-y-4">
        <p className="text-xs text-muted-foreground">
          Nine Hole Peg Test — Evalúa la destreza manual fina y la coordinación de cada miembro superior. Cuanto menor sea el tiempo, mejor destreza manual.
        </p>
        <div className="grid sm:grid-cols-2 gap-3">
          {(["dominant", "nonDominant"] as const).map(side => (
            <div key={side} className="space-y-2">
              <Label className="text-xs">{side === "dominant" ? "Mano dominante" : "Mano no dominante"} (segundos)</Label>
              <Input type="number" step="0.1" min="0.1" disabled={itemScores[side + "_incomplete"] === 1}
                value={itemScores[side] ?? ""} onChange={e => set(side, e.target.value)} />
              <label className="flex items-center gap-2 text-xs">
                <input type="checkbox" checked={itemScores[side + "_incomplete"] === 1} onChange={e => {
                  const next = { ...itemScores };
                  if (e.target.checked) { next[side + "_incomplete"] = 1; delete next[side]; }
                  else delete next[side + "_incomplete"];
                  onChange(next);
                }} /> No consigue completar la prueba
              </label>
            </div>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">Sin comparación normativa automática: tablas españolas pendientes de verificar. <a className="underline" href={NHPT_ES_SOURCE} target="_blank" rel="noreferrer">NHPT-E, Moreno Morente (2025).</a></p>
        {score && <p className="text-sm font-medium bg-accent/40 rounded-md px-3 py-2">{score}</p>}
      </div>
    );
  }

  if (scale === "Box and Block") {
    return (
      <div className="sm:col-span-2 space-y-4">
        <p className="text-xs text-muted-foreground">
          Box and Block Test — Evalúa la destreza manual gruesa y la velocidad de manipulación. Cuanto mayor sea el número de bloques trasladados en 60 segundos, mejor rendimiento.
        </p>
        <div className="grid sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label className="text-xs">Mano dominante (bloques en 60s)</Label>
            <Input type="number" step="1" min="0" placeholder="Ej. 45"
              value={itemScores["dominant"] ?? ""} onChange={(e) => set("dominant", e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Mano no dominante (bloques en 60s)</Label>
            <Input type="number" step="1" min="0" placeholder="Ej. 38"
              value={itemScores["nonDominant"] ?? ""} onChange={(e) => set("nonDominant", e.target.value)} />
          </div>
        </div>
        {score && <p className="text-sm font-medium bg-accent/40 rounded-md px-3 py-2">{score}</p>}
      </div>
    );
  }

  if (scale === "TUG") {
    return (
      <div className="sm:col-span-2 space-y-4">
        <p className="text-xs text-muted-foreground">
          Timed Up and Go — Evalúa la movilidad funcional y el equilibrio dinámico. Cuanto menor sea el tiempo, mejor movilidad funcional.
        </p>
        <div className="grid sm:grid-cols-3 gap-3">
          <div className="space-y-1.5">
            <Label className="text-xs">Tiempo (segundos)</Label>
            <Input type="number" step="0.1" min="0" placeholder="Ej. 12.5"
              value={itemScores["time"] ?? ""} onChange={(e) => set("time", e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Ayuda técnica</Label>
            <Select value={itemScores["aid_idx"] !== undefined ? String(itemScores["aid_idx"]) : ""} onValueChange={(v) => set("aid_idx", parseInt(v))}>
              <SelectTrigger><SelectValue placeholder="Seleccionar" /></SelectTrigger>
              <SelectContent>
                {TUG_AIDS.map((aid, i) => <SelectItem key={aid} value={String(i)}>{aid}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Nivel de asistencia</Label>
            <Select value={itemScores["assist_idx"] !== undefined ? String(itemScores["assist_idx"]) : ""} onValueChange={(v) => set("assist_idx", parseInt(v))}>
              <SelectTrigger><SelectValue placeholder="Seleccionar" /></SelectTrigger>
              <SelectContent>
                {TUG_ASSISTANCE.map((a, i) => <SelectItem key={a} value={String(i)}>{a}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
        {score && <p className="text-sm font-medium bg-accent/40 rounded-md px-3 py-2">{score}</p>}
      </div>
    );
  }

  if (scale === "JAMAR") {
    return (
      <div className="sm:col-span-2 space-y-4">
        <p className="text-xs text-muted-foreground">
          Dinamometría JAMAR — Evalúa la fuerza de prensión. Registra hasta 3 intentos por mano (kg). Se recomienda registrar al menos 1 intento por lado.
        </p>
        {[1, 2, 3].map((attempt) => (
          <div key={attempt} className="space-y-1.5">
            <p className="text-xs font-medium text-muted-foreground">Intento {attempt}</p>
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">MSD (kg)</Label>
                <Input type="number" step="0.5" min="0" placeholder="Ej. 35"
                  value={itemScores[`msd_${attempt}`] ?? ""} onChange={(e) => set(`msd_${attempt}`, e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">MSI (kg)</Label>
                <Input type="number" step="0.5" min="0" placeholder="Ej. 22"
                  value={itemScores[`msi_${attempt}`] ?? ""} onChange={(e) => set(`msi_${attempt}`, e.target.value)} />
              </div>
            </div>
          </div>
        ))}
        <JamarReferenceSummary itemScores={itemScores} onChange={onChange} />
        {score && <p className="text-sm font-medium bg-accent/40 rounded-md px-3 py-2">{score}</p>}
      </div>
    );
  }

  if (scale === "Minnesota") {
    return (
      <div className="sm:col-span-2 space-y-4">
        <p className="text-xs text-muted-foreground">
          Minnesota Rate of Manipulation Test — Evalúa la destreza manipulativa. Registra el tiempo (en segundos) de cada prueba por mano.
        </p>
        {[1, 2, 3].map((trial) => (
          <div key={trial} className="space-y-1.5">
            <p className="text-xs font-medium text-muted-foreground">Prueba {trial}</p>
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">MSD (segundos)</Label>
                <Input type="number" step="0.1" min="0" placeholder='Ej. 19'
                  value={itemScores[`p${trial}_msd`] ?? ""} onChange={(e) => set(`p${trial}_msd`, e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">MSI (segundos)</Label>
                <Input type="number" step="0.1" min="0" placeholder='Ej. 23'
                  value={itemScores[`p${trial}_msi`] ?? ""} onChange={(e) => set(`p${trial}_msi`, e.target.value)} />
              </div>
            </div>
          </div>
        ))}
        {score && <p className="text-sm font-medium bg-accent/40 rounded-md px-3 py-2">{score}</p>}
      </div>
    );
  }

  return null;
}


export function JamarReferenceSummary({ itemScores, onChange }: { itemScores: Record<string, number>; onChange?: (scores: Record<string, number>) => void }) {
  // Existing evaluations may predate the demographic fields. In read-only
  // detail, let the clinician consult the reference without altering the record.
  const [preview, setPreview] = useState<Record<string, number>>({});
  const scores = onChange ? itemScores : { ...itemScores, ...preview };
  function set(key: string, value: string | number) {
    const n = value === "" ? -1 : Number(value);
    if (!Number.isFinite(n)) return;
    if (onChange) {
      const next = { ...itemScores };
      if (n === -1) delete next[key]; else next[key] = n;
      onChange(next);
    } else setPreview(prev => ({ ...prev, [key]: n }));
  }
  const row = jamarNormRow(scores);
  // A descriptive preview is available without protocol confirmation;
  // never describe it as a validated clinical comparison until confirmed.
  const ref = jamarReference({ ...scores, refProtocol: 1 });
  const d = jamarHand(scores, "msd"), i = jamarHand(scores, "msi");
  const asymmetry = d.max !== null && i.max !== null && Math.max(d.max, i.max) > 0
    ? 100 * Math.abs(d.max - i.max) / Math.max(d.max, i.max) : null;
  const rows = row ? [row] : [1, 2].flatMap(sex => [18, 45, 61].map(age => jamarNormRow({refAge: age, refSex: sex}))).filter((r): r is NonNullable<ReturnType<typeof jamarNormRow>> => r !== null);
  const classification = ref ? ref.value < ref.row.values[0] ? "Por debajo de P5" : ref.value > ref.row.values[6] ? "Por encima de P95" : "Dentro del intervalo P5–P95" : null;
  return (
    <section className="rounded-lg border p-3 space-y-4">
      <h4 className="text-sm font-semibold">JAMAR · Comparación con población española</h4>
      {!onChange && <p className="text-xs text-muted-foreground">Selecciona los datos de referencia para consultar el resultado aquí mismo. Para guardarlos en la evaluación, pulsa Editar.</p>}
      <div className="grid grid-cols-2 gap-2">
        {(["msd", "msi"] as const).map(side => {
          const h = jamarHand(scores, side);
          return <div key={side} className="rounded-md border bg-muted/30 p-3">
            <p className="text-xs text-muted-foreground">{side === "msd" ? "Derecha" : "Izquierda"} · {h.count}/3 intentos</p>
            <p className="text-lg font-semibold">{h.max === null ? "—" : clinicalNumber(h.max) + " kg"}</p>
            <p className="text-xs">Máximo · Media: {h.mean === null ? "—" : clinicalNumber(h.mean) + " kg"}</p>
          </div>;
        })}
      </div>
      {asymmetry !== null && <p className="text-xs text-muted-foreground">Diferencia entre máximos de ambas manos: {clinicalNumber(asymmetry)} % respecto a la mano más fuerte.</p>}
      <div className="grid sm:grid-cols-3 gap-3">
        <label className="space-y-1 text-xs block">Edad en la valoración
          <Input type="number" min="0" max="120" step="1" value={scores.refAge >= 0 ? scores.refAge : ""} onChange={e => set("refAge", e.target.value)} />
        </label>
        <div className="space-y-1"><Label className="text-xs">Sexo de referencia</Label>
          <Select value={scores.refSex > 0 ? String(scores.refSex) : ""} onValueChange={v => set("refSex", v)}>
            <SelectTrigger><SelectValue placeholder="Seleccionar" /></SelectTrigger>
            <SelectContent><SelectItem value="1">Hombre</SelectItem><SelectItem value="2">Mujer</SelectItem><SelectItem value="3">No aplicable</SelectItem></SelectContent>
          </Select>
        </div>
        <div className="space-y-1"><Label className="text-xs">Mano dominante</Label>
          <Select value={scores.refHand > 0 ? String(scores.refHand) : ""} onValueChange={v => set("refHand", v)}>
            <SelectTrigger><SelectValue placeholder="Seleccionar" /></SelectTrigger>
            <SelectContent><SelectItem value="1">Derecha</SelectItem><SelectItem value="2">Izquierda</SelectItem><SelectItem value="3">No determinada</SelectItem></SelectContent>
          </Select>
        </div>
      </div>
      {row && <div className="grid grid-cols-2 gap-2">
        <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Intervalo P5–P95</p><p className="text-lg font-semibold">{clinicalNumber(row.values[0])}–{clinicalNumber(row.values[6])} kg</p></div>
        <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Mediana (P50)</p><p className="text-lg font-semibold">{clinicalNumber(row.values[3])} kg</p></div>
      </div>}
      {ref ? <div className="rounded-md border p-3 space-y-2">
        <p className="text-xs text-muted-foreground">Mano dominante {ref.side === "msd" ? "derecha" : "izquierda"} · {ref.row.min}–{ref.row.max} años</p>
        <p className={"text-sm font-semibold " + (ref.value < ref.row.values[0] ? "text-amber-700 dark:text-amber-300" : "text-foreground")}>{classification}</p>
        <p className="text-sm">Resultado: <strong>{clinicalNumber(ref.value)} kg</strong> · {ref.interval}</p>
        <p className="text-sm">Diferencia respecto a P50: {clinicalNumber(ref.difference)} %</p>
        <div className="relative h-3 rounded-full bg-muted overflow-hidden" role="img" aria-label="Posición del resultado en el intervalo P5 a P95">
          <div className="absolute inset-y-0 bg-primary/25" style={{left:"10%",right:"10%"}} />
          <div className="absolute inset-y-0 w-1 bg-foreground" style={{left: `${Math.min(99, Math.max(0, 10 + 80 * (ref.value - ref.row.values[0]) / (ref.row.values[6] - ref.row.values[0])))}%`}} />
        </div>
        <div className="flex justify-between text-xs text-muted-foreground"><span>P5: {clinicalNumber(ref.row.values[0])}</span><span>P95: {clinicalNumber(ref.row.values[6])}</span></div>
        {scores.refProtocol !== 1 && <p className="text-xs text-amber-700 dark:text-amber-300">Comparación orientativa: protocolo de medición aún no confirmado.</p>}
      </div> : <p className="text-sm text-muted-foreground">{!row ? "Selecciona edad (18–65 años) y sexo para elegir el baremo. Puedes consultar todos los valores debajo." : "Selecciona la mano dominante y registra sus tres intentos para calcular el resultado."}</p>}
      <div className="overflow-x-auto">
        <table className="w-full text-center text-xs">
          <thead><tr className="bg-muted/50"><th className="p-1 text-left">Sexo / edad</th>{JAMAR_PERCENTILES.map(p => <th key={p} className="p-1">P{p}</th>)}</tr></thead>
          <tbody>{rows.map(r => <tr key={r.sex + ":" + r.min} className="border-t"><th className="p-1 text-left font-medium whitespace-nowrap">{r.sex === 1 ? "H" : "M"} {r.min}–{r.max}</th>{r.values.map((v,k) => <td key={k} className="p-1">{clinicalNumber(v)}</td>)}</tr>)}</tbody>
        </table>
      </div>
      <label className="flex items-start gap-2 text-xs"><input type="checkbox" checked={scores.refProtocol === 1} onChange={e => set("refProtocol", e.target.checked ? 1 : 0)} />
        Confirmo protocolo: tres intentos de la mano dominante, sentado/a, hombro neutro, codo a 90°, descanso de al menos un minuto.
      </label>
      <p className="text-xs text-muted-foreground">Baremos de mano dominante de población sana de 18–65 años; no extrapolables a la otra mano ni a otras edades. P5–P95 es un intervalo descriptivo, no un diagnóstico. Comprueba las unidades del dinamómetro (kg, no libras).</p>
      <a className="text-xs text-primary underline" href={JAMAR_ES_SOURCE} target="_blank" rel="noreferrer">Sánchez-Torralvo et al. (2018), tabla III · estudio original</a>
    </section>
  );
}
