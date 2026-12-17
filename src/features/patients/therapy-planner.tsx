"use client";
import { useEffect, useState } from "react";
type Goal = { id: string; text: string; status: string };
import { analysisForGoal } from "./occupational-analysis";
import { activities, suggestHomeActivities } from "./therapy-activities";
import { downloadHomeProgram } from "./therapy-program-pdf";
type ContextItem = { date: string; label: string; goalIds?: string[] };
const stages = [
  ["Observar la actividad", "Realizar la tarea elegida como se hace habitualmente. Identificar el paso difícil, la ayuda necesaria y cuándo aparece la fatiga."],
  ["Practicar el paso difícil", "Aislar ese paso, probar un apoyo o una adaptación y registrar qué facilita realizarlo."],
  ["Integrarlo en la actividad completa", "Repetir la tarea de principio a fin con la estrategia elegida. Ajustar los apoyos y las pausas."],
  ["Revisar el uso en casa", "Recoger qué ocurrió en la rutina real. Comparar con el punto de partida y decidir si mantener, repetir o cambiar el objetivo."],
];
export function TherapyPlanner({
  goals,
  patientId,
  demo = false,
  evaluations = [],
  visits = [],
}: {
  goals: Goal[];
  patientId: string;
  demo?: boolean;
  evaluations?: ContextItem[];
  visits?: ContextItem[];
}) {
  const [overview,setOverview]=useState(true);
  const [stage,setStage]=useState<number>();
  const [overviewGoal,setOverviewGoal]=useState("");
  const [goal, setGoal] = useState("");
  const [area, setArea] = useState("Todas");
  const [level, setLevel] = useState("Moderada");
  const [fat, setFat] = useState("Habitual");
  const [mode, setMode] = useState("centro");
  const [minutes, setMinutes] = useState(45);
  const [chosen, setChosen] = useState<string[]>([]);
  const [status, setStatus] = useState("Pendiente");
  const [review, setReview] = useState(false);
  const [notes, setNotes] = useState("");
  const [performance, setPerformance] = useState("Sin observar");
  const [date, setDate] = useState(() =>
    new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" }),
  );
  type Draft = {
    stage?:number;
    performance?: string;
    goal: string;
    area: string;
    level: string;
    fat: string;
    mode: string;
    minutes: number;
    chosen: string[];
    status: string;
    notes: string;
    date: string;
  };
  type Saved = { id: string; payload: Draft; updatedAt: string };
  const [saved, setSaved] = useState<Saved[]>([]);
  const [current, setCurrent] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const endpoint =
    "/api/patients/" + encodeURIComponent(patientId) + "/therapy-plans";
  useEffect(() => {
    if (demo) return;
    let alive = true;
    fetch(endpoint)
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((v) => {
        if (alive) setSaved(v);
      })
      .catch(() => {
        if (alive) setMessage("No se pudieron cargar las sesiones guardadas.");
      });
    return () => {
      alive = false;
    };
  }, [endpoint, demo]);
  function load(row: Saved) {
    const d = row.payload;
    setStage(d.stage);setOverviewGoal(d.goal);setOverview(false);
    setPerformance(d.performance ?? "Sin observar");
    setCurrent(row.id);
    setGoal(d.goal);
    setArea(d.area);
    setLevel(d.level);
    setFat(d.fat);
    setMode(d.mode);
    setMinutes(d.minutes);
    setChosen(d.chosen);
    setStatus(d.status);
    setNotes(d.notes);
    setDate(d.date);
    setReview(false);
    setMessage("");
  }
  async function save(copy = false) {
    setBusy(true);
    setMessage("");
    try {
      const payload: Draft = {
            stage,
            performance: copy ? "Sin observar" : performance,
            goal,
            area,
            level,
            fat,
            mode,
            minutes,
            chosen,
            status: copy ? "Pendiente" : status,
            notes: copy ? "" : notes,
            date,
      };
      let row: Saved;
      if (demo) {
        row = {id: (!copy && current) || crypto.randomUUID(), payload, updatedAt:new Date().toISOString()};
      } else {
        const response = await fetch(endpoint, {method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify({id:copy?null:current,payload})});
        if (!response.ok) throw Error();
        row = await response.json();
      }
      setSaved((old) => [row, ...old.filter((x) => x.id !== row.id)]);
      setCurrent(row.id);
      if (copy) load(row);
      setMessage("Guardado correctamente.");
    } catch {
      setMessage("No se ha guardado. Revisa la conexión y los permisos.");
    } finally {
      setBusy(false);
    }
  }
  const active = goals.filter((g) => g.status === "En curso");
  const focus = overviewGoal || active[0]?.id || goals[0]?.id || "";
  const ordered = saved.filter(r=>r.payload.goal===focus).sort((a,b)=>a.payload.date.localeCompare(b.payload.date)||a.id.localeCompare(b.id));
  const [selectedByGoal,setSelectedByGoal]=useState<Record<string,string[]>>({});
  const components=selectedByGoal[focus] ?? [];
  const analysis=analysisForGoal(goals.find(g=>g.id===focus)?.text??"");
  const picked = chosen.flatMap(id=>activities.filter(a=>a.id===id));
  const low = fat === "Elevada" || performance === "Pierde precisión o ritmo";
  const overhead = mode === "centro" ? 10 : 2;
  const budget = Math.max(0, minutes - overhead);
  const work = low ? Math.floor(budget / 2) : Math.floor(budget * 0.75);
  const each = picked.length ? Math.floor(work / picked.length) : 0;
  const field = "rounded-md border bg-background p-2 text-sm w-full";
  function reset() {
    setReview(false);
    setStatus("Pendiente");
  }
  function startSession(target:string, step?:number, exercises?:string[]) {

            setDate(
              new Date().toLocaleDateString("sv-SE", {
                timeZone: "Europe/Madrid",
              }),
            );
            setMinutes(45);
            setMode("centro");
            setFat("Habitual");
            setPerformance("Sin observar");
            setArea("Todas");
            setLevel("Moderada");
            setCurrent(null);
            setStatus("Pendiente");
            setNotes("");
            setChosen(exercises ?? suggestHomeActivities(goals.find(g=>g.id===target)?.text ?? "", "Todas", false,step));
            setReview(false);
            setGoal(target);
            setMessage("");
    setStage(step);setOverview(false);
  }
  return (
    <section className="space-y-4">
      <header className="flex items-center justify-between gap-3">
        <h2 className="font-semibold text-lg">Planificador de terapia ocupacional</h2>
        {!overview && <button className="rounded-full border px-4 py-2" onClick={()=>setOverview(true)}>← Plan general</button>}
      </header>
      {overview ? <div className="space-y-4">
        <div className="relative overflow-hidden rounded-2xl bg-[#163f40] text-white flex items-stretch">
          <div className="p-5 md:p-8 flex-1"><p className="text-sm text-teal-100">Objetivo del plan</p><h3 className="mt-2 text-2xl font-semibold leading-tight">{goals.find(g=>g.id===focus)?.text || "Añade un objetivo a la ficha"}</h3>
          {goals.length>1 && <details className="mt-4"><summary className="cursor-pointer text-sm underline">Cambiar objetivo</summary><select aria-label="Objetivo del plan" className="mt-2 max-w-full rounded bg-white p-2 text-black" value={focus} onChange={e=>setOverviewGoal(e.target.value)}>{goals.map(g=><option key={g.id} value={g.id}>{g.text}</option>)}</select></details>}</div>
          {focus && <img alt="" className="w-24 md:w-40 object-cover" src={"/to-em/"+(activities.find(a=>a.id===suggestHomeActivities(goals.find(g=>g.id===focus)?.text??"","Todas",false)[0])?.image||"manos")+".jpg"}/>}
        </div>
        {analysis ? <section className="rounded-xl border bg-card p-5 space-y-4">
          <h3 className="font-semibold text-lg">Análisis de la actividad · {analysis.title}</h3>
          <p>Observa la tarea habitual. Abre el paso que falla, cambia una condición y selecciona el ejercicio si encaja con lo observado.</p>
          {analysis.steps.map(c=>{
            const activity=activities.find(a=>a.id===c.id)!;
            return <details key={focus+c.id} className="rounded-lg border p-3"><summary className="cursor-pointer"><strong>{c.step}</strong> · {c.demand}</summary>
              <p className="mt-2"><b>Señal observable · </b>{c.sign}</p><p><b>Cómo contrastarlo · </b>{c.check}</p>
              <p className="mt-2"><b>Práctica · </b>{activity.name}. {activity.how}</p><p><b>Material · </b>{activity.material}</p>
              <label className="mt-2 flex gap-2"><input type="checkbox" checked={components.includes(c.id)} onChange={()=>setSelectedByGoal(old=>{const ids=old[focus]??[];return {...old,[focus]:ids.includes(c.id)?ids.filter(id=>id!==c.id):[...ids,c.id]}})}/>Incluir en esta visita</label></details>
          })}
          <p className="text-sm">Al terminar, repite el paso inicial en las mismas condiciones y registra qué ayuda, precisión y esfuerzo han cambiado.</p>
          <button disabled={!active.some(g=>g.id===focus)} className="rounded-lg bg-[#205b53] text-white px-4 py-2" onClick={()=>startSession(focus,undefined,[...new Set([analysis.first,...analysis.steps.filter(c=>components.includes(c.id)).map(c=>c.id),analysis.last])])}>Preparar visita · {components.length} componentes seleccionados</button>
        </section> : <><h3 className="font-semibold text-lg">Fases de trabajo</h3>
        <p className="text-sm">Elige la fase que corresponda hoy. Puedes guardar varias visitas en la misma fase y volver a una anterior.</p>
        <ol className="grid gap-3 md:grid-cols-2">{stages.map(([title,summary],index)=>{
          const rows=ordered.filter(r=>r.payload.stage===index+1);
          return <li key={title} className="rounded-xl border bg-card p-5 space-y-3"><span className="inline-block rounded-full bg-[#e6f3ef] text-[#21524b] px-3 py-1 text-sm font-semibold">Fase {index+1}</span><h4 className="text-lg font-semibold">{title}</h4><p className="text-sm text-muted-foreground">{summary}</p>
          <p className="text-sm"><b>Ejercicio propuesto · </b>{activities.find(a=>a.id===suggestHomeActivities(goals.find(g=>g.id===focus)?.text??"","Todas",false,index+1)[0])?.name || "Elegir con la persona en sesión"}</p>
          {rows.map(r=><button key={r.id} className="block underline text-sm" onClick={()=>load(r)}>{r.payload.date} · {r.payload.status} · {r.payload.minutes} min · Ver detalle</button>)}
          <button disabled={!active.some(g=>g.id===focus)} className="rounded-lg bg-[#205b53] text-white px-4 py-2 text-sm disabled:opacity-40" onClick={()=>startSession(focus,index+1)}>{rows.length?"Preparar otra visita para este paso":"Preparar sesión"}</button></li>
        })}</ol></>}
        {ordered.length>0 && <div className="rounded-xl border p-4"><h3 className="font-semibold">Visitas de este objetivo</h3>{ordered.map((r,i)=><button className="block text-left underline py-2" key={r.id} onClick={()=>load(r)}>Visita {i+1} · {r.payload.date} · {r.payload.stage ? "Fase "+r.payload.stage+" · " : ""}{r.payload.status}</button>)}</div>}
        {goal && <button className="rounded border px-3 py-2" onClick={()=>setOverview(false)}>Volver a la sesión abierta</button>}
        {message && <p role="status">{message}</p>}
      </div> : <>
      <header className="rounded-2xl bg-[#163f40] p-5 md:p-7 text-white"><p className="text-sm text-teal-100">{stage ? "Fase "+stage : "Sesión individual"} · {mode==="centro"?"Centro":"Domicilio"} · {minutes} min</p><h3 className="text-2xl font-semibold mt-1">{stage ? stages[stage-1]?.[0] : "Preparar sesión"}</h3><p className="mt-2">{goals.find(g=>g.id===goal)?.text}</p></header>
      <div className="rounded-xl border bg-card p-5 space-y-3">
        <h3 className="font-semibold">Qué vamos a practicar</h3>
        {!picked.length && <p>Selecciona en «Elegir otras actividades» un ejercicio que trabaje el paso difícil de este objetivo.</p>}
        {picked.map((a,index) => (
          <div key={a.id} className="border-t pt-2 text-sm">
            <img alt="" width={64} height={64} className="float-right rounded-lg ml-3" src={"/to-em/"+a.image+".jpg"}/><b>
              {index+1}. {a.name}
            </b>
            <p><b>Cómo hacerlo · </b>{a.how}</p><p><b>Para qué · </b>{a.why}</p>
            <p>
              {low || level === "Moderada"
                ? a.easy
                : "Versión habitual; progresar solo tras comprobar tolerancia. " +
                  a.hard}
            </p>
            <p>Material: {a.material}</p>{a.id==="shirt" && chosen.includes("shirt-observe") && <p><b>Comprobación final · </b>Repite el primer botón en las mismas condiciones. Anota si resbala menos, qué ayuda necesita y qué esfuerzo refiere.</p>}
          </div>
        ))}
        <p className="text-xs">
          Dosificación orientativa, no validada. Interrumpir ante dolor, pérdida
          de control o fatiga creciente. En casa, solo actividades comprobadas
          como seguras; no sacrificar energía para las AVD.
        </p>
      <details className="rounded-lg border p-3"><summary className="cursor-pointer font-semibold">Ajustar sesión · fatiga {fat.toLowerCase()} · {level.toLowerCase()}</summary>
      <div className="rounded-lg border p-4 grid gap-3 md:grid-cols-2 print:hidden">
        <label className="text-sm">
          Fecha orientativa
          <input
            type="date"
            className={field}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
        <label className="text-sm">
          Objetivo activo
          <select
            className={field}
            value={goal}
            onChange={(e) => {
              setGoal(e.target.value);
              setChosen(suggestHomeActivities(goals.find(g=>g.id===e.target.value)?.text??"",area,low,stage));
              reset();
            }}
          >
            <option value="">Seleccionar objetivo</option>
            {goal && !active.some((g) => g.id === goal) && (
              <option value={goal}>
                {goals.find((g) => g.id === goal)?.text || "Objetivo archivado"}{" "}
                · archivado
              </option>
            )}
            {active.map((g) => (
              <option key={g.id} value={g.id}>
                {g.text}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Contexto
          <select
            className={field}
            value={mode}
            onChange={(e) => {
              setMode(e.target.value);
              setMinutes(e.target.value === "centro" ? 45 : 10);
              reset();
            }}
          >
            <option value="centro">Sesión presencial</option>
            <option value="casa">Domicilio</option>
          </select>
        </label>
        <label className="text-sm">
          Afectación funcional
          <select
            className={field}
            value={level}
            onChange={(e) => {
              setLevel(e.target.value);
              reset();
            }}
          >
            <option>Leve</option>
            <option>Moderada</option>
          </select>
        </label>
        <label className="text-sm">
          Fatiga respecto al estado habitual
          <select
            className={field}
            value={fat}
            onChange={(e) => {
              setFat(e.target.value);
              reset();
            }}
          >
            <option>Habitual</option>
            <option>Elevada</option>
            <option>Baja</option>
          </select>
        </label>
        <label className="text-sm">
          Fatigabilidad durante la tarea
          <select
            className={field}
            value={performance}
            onChange={(e) => {
              setPerformance(e.target.value);
              reset();
            }}
          >
            {[
              "Sin observar",
              "Mantiene el rendimiento",
              "Pierde precisión o ritmo",
            ].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Tiempo total (min)
          <input
            type="number"
            min={5}
            max={60}
            className={field}
            value={minutes}
            onChange={(e) => {
              setMinutes(Math.max(5, Math.min(60, Number(e.target.value))));
              reset();
            }}
          />
        </label>
        <label className="text-sm">
          Área de trabajo
          <select
            className={field}
            value={area}
            onChange={(e) => setArea(e.target.value)}
          >
            {[
              "Todas",
              "Movilidad",
              "Destreza",
              "Sensibilidad",
              "Propiocepción",
              "AVD",
            ].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
      </div>
      </details>
      <details className="rounded-lg border p-3"><summary className="cursor-pointer font-semibold">Consultar valoración y razonamiento clínico</summary><aside className="rounded-lg border p-4 space-y-2">
        <h3 className="font-semibold">Razonamiento clínico</h3>
        <p>
          Última valoración:{" "}
          {evaluations[0]
            ? evaluations[0].date + " · " + evaluations[0].label
            : "Sin valoración registrada"}
          .
        </p>
        <p>
          Seguimiento del objetivo:{" "}
          {(() => {
            const v = visits.find((v) => goal && v.goalIds?.includes(goal));
            return v ? v.date + " · " + v.label : "Sin seguimiento vinculado";
          })()}
          .
        </p>
        <p>
          {low
            ? "Compara la calidad del primer y último intento. Prueba apoyo del antebrazo o una pausa y comprueba si recupera el control."
            : "Elige una acción vinculada al objetivo y observa qué paso limita su realización."}{" "}
          {mode === "casa"
            ? "Antes de indicar práctica en casa, comprueba con la persona la tarea y la adaptación elegida."
            : ""}
        </p>
        <details>
          <summary>Bibliografía y alcance</summary>
          <p>
            NICE NG220, apartados 1.5.3–1.5.6: explorar el impacto de la fatiga
            y acordar estrategias individuales.{" "}
            <a
              href="https://www.nice.org.uk/guidance/ng220/chapter/Recommendations"
              target="_blank"
              rel="noreferrer"
            >
              Consultar guía
            </a>
            .
          </p>
          <p>
            Entrenamiento orientado a tareas del miembro superior en EM:{" "}
            <a
              href="https://pubmed.ncbi.nlm.nih.gov/39593675/"
              target="_blank"
              rel="noreferrer"
            >
              revisión de ensayos aleatorizados
            </a>
            . Las adaptaciones y tiempos de estas fichas son propuestas
            profesionales, sin validación individual por ensayo.
          </p>
          <p>
            SEN, Guía de Neuroterapia ocupacional (2016), capítulos 3, 5 y 6:
            referencia general sobre sensibilidad y desempeño de AVD.
          </p>
        </details>
      </aside>
      <p className="rounded-md bg-muted p-3 text-sm">
        Priorizar la ocupación elegida.{" "}
        {low
          ? "Reducir demanda y reservar más tiempo de descanso; considerar sustituir la práctica si no se tolera."
          : "Distribuir la práctica y observar pérdida de calidad motora."}{" "}
        Evitar calor excesivo si existe sensibilidad. Ante síntomas nuevos o
        empeoramiento persistente, consultar al equipo sanitario.
      </p>
      </details>
      <button
        type="button"
        className="rounded border px-3 py-2"
        disabled={!goal}
        onClick={() => {
          setChosen(
            suggestHomeActivities(
              active.find((g) => g.id === goal)?.text ?? "",
              area,
              low,stage,
            ),
          );
          setMinutes(10);
          setMode("casa");
          reset();
        }}
      >
        Preparar programa para casa
      </button>
      <details className="rounded-lg border p-3"><summary className="cursor-pointer font-semibold">Elegir otras actividades</summary><div className="mt-3 grid gap-3 md:grid-cols-2 print:hidden">
        {activities
          .filter((a) => area === "Todas" || a.area === area)
          .map((a) => (
            <article key={a.id} className="rounded-lg border p-4 space-y-2">
              <img
                className="rounded"
                width={100}
                height={100}
                src={"/to-em/" + a.image + ".jpg"}
                alt={"Material de referencia: " + a.material}
              />
              <p className="text-xs text-muted-foreground">
                {a.area} · {a.material}
              </p>
              <h3 className="font-semibold">{a.name}</h3>
              <p className="text-sm">{a.how}</p>
              <p className="text-sm">
                <b>Por qué:</b> {a.why}
              </p>
              <p className="text-sm">
                <b>Facilitar:</b> {a.easy}
              </p>
              <p className="text-sm">
                <b>Progresar:</b> {a.hard}
              </p>
              <p className="text-xs">Transferencia: {a.avd}</p>
              <button
                className="rounded border px-3 py-1 text-sm"
                onClick={() => {
                  setChosen((old) =>
                    old.includes(a.id)
                      ? old.filter((x) => x !== a.id)
                      : [...old, a.id],
                  );
                  reset();
                }}
              >
                {chosen.includes(a.id) ? "Quitar" : "Añadir a sesión"}
              </button>
            </article>
          ))}
      </div>
      </details>
        <details className="rounded-lg border p-3"><summary className="cursor-pointer font-semibold">Registrar resultado · {status}</summary><label className="block text-sm print:hidden">
          Estado de sesión
          <select
            className={field}
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            {[
              "Pendiente",
              "Realizada",
              "Parcial",
              "Modificada",
              "Ausencia",
            ].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label className="block text-sm print:hidden">
          Observaciones (borrador)
          <textarea
            className={field}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </label>
        </details><div className="flex gap-2 flex-wrap print:hidden">
          <button
            className="rounded-lg bg-[#205b53] text-white px-4 py-2 text-sm disabled:opacity-40"
            disabled={busy || !goal || !date}
            onClick={() => save()}
          >
            Guardar sesión
          </button>
          <button
            className="rounded border px-3 py-2 text-sm disabled:opacity-40"
            disabled={busy || !goal || !date}
            onClick={() => save(true)}
          >
            Duplicar como pendiente
          </button>
        </div>
        <p role="status" className="text-sm print:hidden">
          {message}
        </p>
        {mode==="casa" && <><label className="flex gap-2 text-sm print:hidden">
          <input
            type="checkbox"
            checked={review}
            onChange={(e) => setReview(e.target.checked)}
          />
          He revisado la seguridad, relevancia y dosificación de esta propuesta.
        </label>
        <button
          className="rounded bg-[#1a5c58] text-white px-4 py-2 disabled:opacity-40 print:hidden"
          disabled={
            mode !== "casa" ||
            status === "Ausencia" ||
            !review ||
            !active.some((g) => g.id === goal) ||
            !picked.length ||
            each < 1
          }
          onClick={async () => {
            try {
              await downloadHomeProgram(
                active.find((g) => g.id === goal)?.text || "",
                picked,
                each,
                low || level === "Moderada",
              );
              setMessage("PDF generado.");
            } catch {
              setMessage(
                "No se pudo generar el PDF. Comprueba que las imágenes están disponibles.",
              );
            }
          }}
        >
          Descargar programa ilustrado (PDF)
        </button></>}
      </div>
      <details className="rounded-lg border p-3"><summary className="cursor-pointer">Historial de sesiones</summary>      <div className="rounded-lg border p-4 space-y-2 print:hidden">
        <h3 className="font-semibold">Sesiones guardadas</h3>
        <p className="text-sm text-muted-foreground">
          Recupera una sesión pendiente, ausente o modificada. No se avanza
          automáticamente por fechas.
        </p>
        <button
          className="rounded border px-3 py-1 text-sm"
          onClick={() => startSession(focus)}
        >
          Nueva sesión
        </button>
        {saved.map((row) => (
          <button
            key={row.id}
            className="block w-full text-left border-t py-2 text-sm"
            onClick={() => load(row)}
          >
            {row.payload.date} · {row.payload.status} ·{" "}
            {goals.find((g) => g.id === row.payload.goal)?.text ||
              "Objetivo archivado"}{" "}
            {current === row.id ? "· abierta" : ""}
          </button>
        ))}
      </div>
</details>
      <p className="text-xs text-muted-foreground">
        Imágenes de materiales generadas para estas fichas. El programa
        domiciliario se prepara en el navegador.
      </p>
      </>}
    </section>
  );
}
