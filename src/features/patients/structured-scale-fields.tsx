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
              <Label className="text-xs">{side === "dominant" ? "Mano dominante" : "Mano no dominante"}</Label>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1 text-xs">
                  <span>Minutos</span>
                  <Input type="number" step="1" min="0" placeholder="0"
                    disabled={itemScores[side + "_incomplete"] === 1}
                    value={itemScores[side] === undefined ? "" : Math.floor(itemScores[side] / 60)}
                    onChange={e => {
                      const minutes = Number(e.target.value);
                      if (!Number.isInteger(minutes) || minutes < 0) return;
                      const seconds = Math.round(((itemScores[side] ?? 0) % 60) * 10) / 10;
                      set(side, minutes * 60 + seconds || "");
                    }} />
                </label>
                <label className="space-y-1 text-xs">
                  <span>Segundos</span>
                  <Input type="number" step="0.1" min="0" max="59.9" placeholder="0"
                    disabled={itemScores[side + "_incomplete"] === 1}
                    value={itemScores[side] === undefined ? "" : Math.round((itemScores[side] % 60) * 10) / 10}
                    onChange={e => {
                      const seconds = Number(e.target.value);
                      if (!Number.isFinite(seconds) || seconds < 0 || seconds >= 60) return;
                      set(side, Math.floor((itemScores[side] ?? 0) / 60) * 60 + seconds || "");
                    }} />
                </label>
              </div>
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
  const older = scores.refAge > 65 && scores.refAge <= 120;
  const referenceScores = older ? { ...scores, refAge: 65 } : scores;
  const row = jamarNormRow(referenceScores);
  const ref = jamarReference({ ...referenceScores, refProtocol: 1 });
  const d = jamarHand(scores, "msd"), i = jamarHand(scores, "msi");
  const asymmetry = d.max !== null && i.max !== null && Math.max(d.max, i.max) > 0
    ? 100 * Math.abs(d.max - i.max) / Math.max(d.max, i.max) : null;
  const rows = row ? [row] : [1, 2].flatMap(sex => [18, 45, 61].map(age => jamarNormRow({refAge: age, refSex: sex}))).filter((r): r is NonNullable<ReturnType<typeof jamarNormRow>> => r !== null);
  const low = ref !== null && ref.value < ref.row.values[0];
  const high = ref !== null && ref.value > ref.row.values[6];
  const classification = low ? "Fuerza inferior al intervalo de referencia" : high ? "Fuerza de prensión por encima del intervalo de referencia" : "Fuerza dentro del intervalo de referencia";
  const dominantKnown = scores.refHand === 1 || scores.refHand === 2;
  const demographicsKnown = row !== null && dominantKnown;
  const fmt = (v: number | null) => v === null ? "—" : clinicalNumber(v) + " kg";
  return (
    <section className="space-y-3">
      <h4 className="text-sm font-semibold">Resultado de fuerza de prensión</h4>
      <div className="grid grid-cols-2 gap-2">
        {([{side: "msd", label: "Derecha", hand: d}, {side: "msi", label: "Izquierda", hand: i}] as const).map(({side, label, hand}) => (
          <div key={side} className="rounded-lg border bg-muted/25 px-3 py-2">
            <p className="text-xs text-muted-foreground">Mano {label.toLowerCase()}{(side === "msd" && scores.refHand === 1) || (side === "msi" && scores.refHand === 2) ? " · dominante" : ""}</p>
            <p className="text-xl font-semibold tabular-nums">{fmt(hand.max)}</p>
            <div className="my-1 h-2 rounded-full bg-muted"><div className="h-full rounded-full bg-primary/60" style={{width: `${100 * (hand.max ?? 0) / Math.max(d.max ?? 0, i.max ?? 0, 0.1)}%`}} /></div>
            <p className="text-xs text-muted-foreground">Máximo de {hand.count} {hand.count === 1 ? "intento" : "intentos"}</p>
          </div>
        ))}
      </div>
      {asymmetry !== null && <p className="text-sm">{d.max === i.max ? "Misma fuerza máxima en ambas manos." : `Mano ${d.max! > i.max! ? "izquierda" : "derecha"}: ${clinicalNumber(asymmetry)} % menos de fuerza que la otra.`}</p>}
      <div className="rounded-lg border p-3 space-y-2">
        <p className="text-xs font-medium text-muted-foreground">Comparación con población española · mano dominante</p>
        {ref ? <>
          <p className={"text-base font-semibold " + (low ? "text-amber-700 dark:text-amber-300" : high ? "text-blue-700 dark:text-blue-300" : "text-foreground")}>{older ? classification.replace("intervalo de referencia", "intervalo orientativo de 61–65 años") : classification}</p>
          {older && <p className="text-xs font-medium text-amber-700 dark:text-amber-300">Edad real: {scores.refAge} años. Comparación orientativa con el grupo de 61–65 años; no validada para esta edad.</p>}
          <JamarReferenceBar value={ref.value} p5={ref.row.values[0]} p50={ref.median} p95={ref.row.values[6]} />
          <p className="text-xs text-muted-foreground">{older ? "Referencia orientativa 61–65 años" : `Percentil: ${ref.interval}`}</p>
          <div className="grid grid-cols-2 gap-2 text-sm">
            <div><p className="text-xs text-muted-foreground">Resultado</p><p className="font-semibold">{fmt(ref.value)}</p></div>
            <div><p className="text-xs text-muted-foreground">Intervalo habitual (P5–P95)</p><p className="font-semibold">{clinicalNumber(ref.row.values[0])}–{clinicalNumber(ref.row.values[6])} kg</p></div>
          </div>
          <p className="text-xs text-muted-foreground">Valor central: {fmt(ref.median)} · {scores.refSex === 1 ? "Hombre" : "Mujer"}, {scores.refAge} años · {ref.side === "msd" ? "derecha" : "izquierda"} dominante</p>
          {high && <p className="text-xs text-muted-foreground">Resultado por encima del P95 del grupo comparado. No implica una alteración clínica ni un error de medición.</p>}
          {scores.refProtocol !== 1 && <p className="text-xs text-amber-700 dark:text-amber-300">Orientativo: falta confirmar el protocolo.</p>}
        </> : <>
          <p className="text-sm text-muted-foreground">{!row ? "Introduce edad (desde 18 años) y sexo para consultar la referencia." : !dominantKnown ? "Selecciona la mano dominante." : "Completa sus tres intentos para interpretar el resultado."}</p>
          {row && <p className="text-sm font-medium">Intervalo habitual: {clinicalNumber(row.values[0])}–{clinicalNumber(row.values[6])} kg · Valor central: {fmt(row.values[3])}</p>}
        </>}
        <p className="text-xs text-muted-foreground">No hay baremo para la mano no dominante en este estudio.</p>
      </div>
      {(onChange || !demographicsKnown || Object.keys(preview).length > 0) && <div className="grid sm:grid-cols-3 gap-2">
        <label className="space-y-1 text-xs block">Edad en la valoración
          <Input type="number" min="0" max="120" step="1" value={scores.refAge >= 0 ? scores.refAge : ""} onChange={e => set("refAge", e.target.value)} />
        </label>
        <div className="space-y-1"><Label className="text-xs">Sexo de referencia</Label>
          <Select value={scores.refSex > 0 ? String(scores.refSex) : ""} onValueChange={v => set("refSex", v)}>
            <SelectTrigger className="w-full"><SelectValue placeholder="Seleccionar" /></SelectTrigger>
            <SelectContent><SelectItem value="1">Hombre</SelectItem><SelectItem value="2">Mujer</SelectItem><SelectItem value="3">No aplicable</SelectItem></SelectContent>
          </Select>
        </div>
        <div className="space-y-1"><Label className="text-xs">Mano dominante</Label>
          <Select value={scores.refHand > 0 ? String(scores.refHand) : ""} onValueChange={v => set("refHand", v)}>
            <SelectTrigger className="w-full"><SelectValue placeholder="Seleccionar" /></SelectTrigger>
            <SelectContent><SelectItem value="1">Derecha</SelectItem><SelectItem value="2">Izquierda</SelectItem><SelectItem value="3">No determinada</SelectItem></SelectContent>
          </Select>
        </div>
      </div>}
      {!onChange && (!demographicsKnown || Object.keys(preview).length > 0) && <p className="text-xs text-muted-foreground">Consulta temporal. Pulsa Editar para guardar estos datos.</p>}
      {onChange && <label className="flex items-start gap-2 text-xs"><input type="checkbox" checked={scores.refProtocol === 1} onChange={e => set("refProtocol", e.target.checked ? 1 : 0)} />
        Confirmo el protocolo de medición (tres intentos de la mano dominante, sentado/a, hombro neutro, codo a 90°, descanso de al menos un minuto).
      </label>}
      <details className="rounded-md border px-3 py-2 text-xs">
        <summary className="cursor-pointer font-medium">Ver intentos, percentiles y fuente científica</summary>
        <div className="space-y-2 pt-3">
          <p>Derecha: {d.values.map(clinicalNumber).join(" / ") || "—"} kg · Media: {fmt(d.mean)}</p>
          <p>Izquierda: {i.values.map(clinicalNumber).join(" / ") || "—"} kg · Media: {fmt(i.mean)}</p>
          {ref && <p>{older ? "Comparación orientativa con 61–65 años" : `Percentil: ${ref.interval}`} · Diferencia respecto a P50: {clinicalNumber(ref.difference)} %.</p>}
          <div className="overflow-x-auto"><table className="w-full text-center"><thead><tr className="bg-muted/50"><th className="p-1 text-left">Sexo / edad</th>{JAMAR_PERCENTILES.map(p => <th key={p} className="p-1">P{p}</th>)}</tr></thead><tbody>{rows.map(r => <tr key={r.sex + ":" + r.min} className="border-t"><th className="p-1 text-left font-medium whitespace-nowrap">{r.sex === 1 ? "H" : "M"} {r.min}–{r.max}</th>{r.values.map((v,k) => <td key={k} className="p-1">{clinicalNumber(v)}</td>)}</tr>)}</tbody></table></div>
          <p className="text-muted-foreground">P5–P95 comprende el 90 % central de los valores de referencia de población sana de 18–65 años. Es una comparación descriptiva, no un diagnóstico ni una medida de cambio clínicamente significativo.</p>
          <a className="text-primary underline" href={JAMAR_ES_SOURCE} target="_blank" rel="noreferrer">Sánchez-Torralvo et al. (2018), tabla III · estudio original</a>
        </div>
      </details>
    </section>
  );
}

function JamarReferenceBar({ value, p5, p50, p95 }: { value: number; p5: number; p50: number; p95: number }) {
  const max = Math.max(10, Math.ceil(Math.max(value, p95) * 1.15 / 5) * 5);
  const pos = (v: number) => 100 * v / max;
  const marker = pos(value);
  return (
    <div className="space-y-2 py-3">
      <div className="relative pt-8 pb-7" role="img" aria-label={`Resultado ${clinicalNumber(value)} kg; P5 ${clinicalNumber(p5)}, P50 ${clinicalNumber(p50)}, P95 ${clinicalNumber(p95)} kg`}>
        <div className="absolute top-0 rounded bg-slate-800 px-2 py-1 text-xs font-semibold text-white whitespace-nowrap" style={{left: `${marker}%`, transform: marker < 12 ? "translateX(0)" : marker > 88 ? "translateX(-100%)" : "translateX(-50%)"}}>{clinicalNumber(value)} kg</div>
        <div className="relative flex h-5 overflow-hidden rounded-md">
          <div className="bg-rose-200 dark:bg-rose-900" style={{width: `${pos(p5)}%`}} />
          <div className="bg-emerald-200 dark:bg-emerald-800" style={{width: `${pos(p95-p5)}%`}} />
          <div className="bg-blue-200 dark:bg-blue-800" style={{width: `${100-pos(p95)}%`}} />
          <div className="absolute h-full border-l border-dashed border-foreground/60" style={{left: `${pos(p50)}%`}} />
        </div>
        <div className="absolute top-7 h-7 w-0.5 bg-slate-800 dark:bg-white" style={{left: `${marker}%`}} />
        <div className="absolute bottom-0 left-0 text-[10px] text-muted-foreground">0 kg</div>
        <div className="absolute bottom-0 right-0 text-[10px] text-muted-foreground">{max} kg</div>
      </div>
      <div className="grid grid-cols-3 gap-1 text-center text-xs">
        {[[ "P5", p5 ], [ "P50", p50 ], [ "P95", p95 ]].map(([label, n]) => <div key={label}><p className="text-muted-foreground">{label}</p><p className="font-medium">{clinicalNumber(Number(n))} kg</p></div>)}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
        <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-rose-200 dark:bg-rose-900" />Por debajo</span>
        <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-emerald-200 dark:bg-emerald-800" />Dentro del intervalo</span>
        <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-blue-200 dark:bg-blue-800" />Por encima</span>
      </div>
    </div>
  );
}
