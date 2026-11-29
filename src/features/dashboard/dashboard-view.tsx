"use client";

// Inicio: cifras en una línea, y debajo listas separadas por líneas finas
// (sin cajas). El color solo aparece para avisar (incidencias por completar).

import { useQueryClient } from "@tanstack/react-query";
import { useDashboard, useAppointments, useCurrentSession, useMe } from "@/hooks/api";
import { Skeleton } from "@/components/ui/skeleton";
import { SPECIALTY_ABBR } from "@/components/domain";
import { useNav } from "@/store/nav";
import { useIncidents } from "@/features/incidents/hooks";
import { IncidentIcon } from "@/features/incidents/incident-icon";
import { IncidentStatusLabel, formatIncidentDate } from "@/features/incidents/incidents-list";
import { RefreshCw } from "lucide-react";
import { incidentTypeLabel } from "@/lib/incidents";
import type { Specialty } from "@/types/domain";

function Stat({ value, label, onClick, alert }: { value: number | null; label: string; onClick?: () => void; alert?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-baseline gap-1.5 rounded-md text-left hover:opacity-80"
    >
      {value === null ? (
        <Skeleton className="h-6 w-8 self-center" />
      ) : (
        <b className={alert && value > 0 ? "text-[22px] font-bold text-[#b42318]" : "text-[22px] font-bold"}>{value}</b>
      )}
      <span className="text-[13px] text-muted-foreground">{label}</span>
    </button>
  );
}

function SectionTitle({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <div className="mb-1.5 flex items-baseline justify-between">
      <h3 className="text-[15px] font-bold">{title}</h3>
      {action && (
        <button type="button" onClick={onAction} className="text-[13px] text-primary hover:underline">{action}</button>
      )}
    </div>
  );
}

export function DashboardView() {
  const { data, isLoading, dataUpdatedAt } = useDashboard();
  const { user } = useCurrentSession();
  const { data: me } = useMe();
  const { navigate, selectPatient } = useNav();
  const qc = useQueryClient();
  const clinical = !!me && me.userRole !== "admin";
  const { data: incidents } = useIncidents({ limit: 50 });

  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const endOfDay = new Date();
  endOfDay.setHours(23, 59, 59, 999);
  const { data: todaysAppts } = useAppointments({
    from: startOfDay.toISOString(),
    to: endOfDay.toISOString(),
  });

  const greeting = (() => {
    const h = new Date().getHours();
    if (h < 12) return "Buenos días";
    if (h < 20) return "Buenas tardes";
    return "Buenas noches";
  })();

  const openIncidents = (incidents ?? []).filter((i) => i.status === "abierta").length;
  const recentIncidents = (incidents ?? []).slice(0, 5);
  const totals = isLoading ? null : data?.totals;

  function openPatient(id: string) {
    selectPatient(id);
    navigate("patient-detail");
  }

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[22px] font-bold tracking-tight">
            {greeting}, {user?.name?.split(" ")[0] ?? ""}
          </h2>
          <p className="text-[13px] text-muted-foreground">
            {new Date().toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
          </p>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          {dataUpdatedAt > 0 && <>Actualizado a las {new Date(dataUpdatedAt).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}</>}
          <button
            type="button"
            aria-label="Actualizar"
            title="Actualizar"
            onClick={() => {
              qc.invalidateQueries({ queryKey: ["dashboard"] });
              qc.invalidateQueries({ queryKey: ["incidents"] });
              qc.invalidateQueries({ queryKey: ["appointments"] });
            }}
            className="rounded-md p-1.5 hover:bg-muted hover:text-foreground"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Cifras en una línea */}
      <div className="flex flex-wrap gap-x-8 gap-y-3 border-b pb-5">
        <Stat value={totals ? totals.activePatients : null} label={totals ? `usuarios/as activos/as de ${totals.patients}` : "usuarios/as activos/as"} onClick={() => navigate("patients")} />
        <Stat value={totals ? totals.todayAppointments : null} label="citas hoy" onClick={() => navigate("calendar")} />
        <Stat value={totals ? totals.weekAppointments : null} label="esta semana" onClick={() => navigate("calendar")} />
        <Stat value={totals ? totals.recentVisits : null} label="seguimientos en 30 días" onClick={() => navigate("reports")} />
        {clinical && (
          <Stat value={incidents ? openIncidents : null} label={openIncidents === 1 ? "incidencia por completar" : "incidencias por completar"} onClick={() => navigate("incidencias")} alert />
        )}
      </div>

      <div className="grid gap-x-12 gap-y-8 lg:grid-cols-2">
        <section>
          <SectionTitle title="Próximas citas de hoy" action="Ver agenda" onAction={() => navigate("calendar")} />
          {!todaysAppts ? (
            <Skeleton className="h-40 w-full" />
          ) : todaysAppts.length === 0 ? (
            <p className="border-t py-6 text-sm text-muted-foreground">No hay citas programadas para hoy.</p>
          ) : (
            <ul>
              {todaysAppts.slice(0, 8).map((a) => (
                <li key={a.id} className="border-t">
                  <button type="button" onClick={() => openPatient(a.patientId)} className="flex w-full items-center gap-4 py-2.5 text-left hover:bg-muted/30">
                    <span className="w-12 shrink-0 text-[13px] font-semibold tabular-nums">
                      {new Date(a.start).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm">{a.patientName}</span>
                    <span className="text-xs text-muted-foreground">{a.type}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {clinical ? (
          <section>
            <SectionTitle title="Incidencias recientes" action="Ver todas" onAction={() => navigate("incidencias")} />
            {!incidents ? (
              <Skeleton className="h-40 w-full" />
            ) : recentIncidents.length === 0 ? (
              <p className="border-t py-6 text-sm text-muted-foreground">No hay incidencias registradas.</p>
            ) : (
              <ul>
                {recentIncidents.map((i) => (
                  <li key={i.id} className="border-t">
                    <button type="button" onClick={() => openPatient(i.patientId)} className="flex w-full items-center gap-3 py-2.5 text-left hover:bg-muted/30">
                      <span className="text-[#b42318]"><IncidentIcon type={i.type} className="h-[18px] w-[18px]" /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm">{incidentTypeLabel(i)} · {i.patientName}</span>
                        <span className="block text-xs text-muted-foreground">{formatIncidentDate(i.occurredAt)}</span>
                      </span>
                      <IncidentStatusLabel status={i.status} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ) : <span />}
      </div>

      <section className="max-w-2xl">
        <SectionTitle title="Usuarios/as por especialidad" />
        {isLoading || !data ? (
          <Skeleton className="h-32 w-full" />
        ) : (
          <>
            <ul>
              {data.bySpecialty.map((s) => {
                const total = data.totals.patients || 1;
                const pct = Math.round((s.value / total) * 100);
                return (
                  <li key={s.label} className="flex items-center gap-3 border-t py-2 text-[13px]">
                    <span className="w-44 shrink-0 truncate">{s.label}<span className="ml-1.5 text-xs text-muted-foreground">{SPECIALTY_ABBR[s.label as Specialty] ?? ""}</span></span>
                    <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                      <span className="block h-full rounded-full bg-[#9aa8a6]" style={{ width: `${pct}%` }} />
                    </span>
                    <b className="w-8 text-right">{s.value}</b>
                  </li>
                );
              })}
            </ul>
            <p className="mt-3 text-[13px] text-muted-foreground">
              Estado:{" "}
              {data.byStatus.map((s, i) => (
                <span key={s.label}>{i > 0 && " · "}<b className="text-foreground">{s.value}</b> {s.label.toLowerCase()}</span>
              ))}
            </p>
          </>
        )}
      </section>
    </div>
  );
}
