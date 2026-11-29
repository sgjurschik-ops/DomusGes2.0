"use client";

// Lista de incidencias (de una persona o de todo el centro), con filtro
// Todas / Por completar / Cerradas y botón para registrar una nueva.

import { useState } from "react";
import { useMe } from "@/hooks/api";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useNav } from "@/store/nav";
import { incidentTypeLabel, type IncidentDTO } from "@/lib/incidents";
import { IncidentIcon } from "./incident-icon";
import { IncidentDialog } from "./incident-dialog";
import { useIncidents } from "./hooks";
import { Plus } from "lucide-react";

const RED = "#b42318";

export function formatIncidentDate(iso: string): string {
  const d = new Date(iso);
  return `${d.toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" })} · ${d.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}`;
}

export function IncidentStatusLabel({ status }: { status: IncidentDTO["status"] }) {
  return status === "abierta" ? (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs" style={{ color: RED }}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: RED }} />Por completar
    </span>
  ) : (
    <span className="text-xs text-muted-foreground">Cerrada</span>
  );
}

type Filter = "todas" | "abierta" | "cerrada";

export function IncidentsList({
  patientId, patientName, showPatient,
}: { patientId?: string; patientName?: string; showPatient?: boolean }) {
  const { data: me } = useMe();
  const canEdit = !!me && me.userRole !== "guest" && me.userRole !== "admin";
  const { data, isLoading } = useIncidents({ patientId });
  const [filter, setFilter] = useState<Filter>("todas");
  const [newOpen, setNewOpen] = useState(false);
  const [editing, setEditing] = useState<IncidentDTO | null>(null);
  const { selectPatient, navigate } = useNav();

  const all = data ?? [];
  const counts = {
    todas: all.length,
    abierta: all.filter((i) => i.status === "abierta").length,
    cerrada: all.filter((i) => i.status === "cerrada").length,
  };
  const shown = filter === "todas" ? all : all.filter((i) => i.status === filter);
  const FILTERS: [Filter, string][] = [["todas", "Todas"], ["abierta", "Por completar"], ["cerrada", "Cerradas"]];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border p-0.5 text-[13px]" role="group" aria-label="Filtrar incidencias">
          {FILTERS.map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setFilter(k)}
              aria-pressed={filter === k}
              className={cn("rounded-md px-3 py-1.5 transition-colors", filter === k ? "bg-muted font-semibold" : "text-muted-foreground hover:text-foreground")}
            >
              {label} · {counts[k]}
            </button>
          ))}
        </div>
        {canEdit && (
          <Button onClick={() => setNewOpen(true)}>
            <Plus className="mr-1.5 h-4 w-4" /> Registrar incidencia
          </Button>
        )}
      </div>

      {isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : shown.length === 0 ? (
        <p className="border-y py-10 text-center text-sm text-muted-foreground">
          {all.length === 0 ? "No hay incidencias registradas." : "No hay incidencias con este filtro."}
        </p>
      ) : (
        <ul className="border-b">
          {shown.map((i) => (
            <li key={i.id} className="border-t">
              <button
                type="button"
                onClick={() => canEdit && setEditing(i)}
                className="grid w-full grid-cols-[40px_1fr] items-start gap-3 py-3.5 text-left transition-colors hover:bg-muted/30 md:grid-cols-[40px_1fr_190px_110px] md:gap-4"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#fdecea]" style={{ color: RED }}>
                  <IncidentIcon type={i.type} className="h-[19px] w-[19px]" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold">
                    {showPatient && (
                      <span
                        role="link"
                        tabIndex={0}
                        className="hover:underline"
                        onClick={(e) => { e.stopPropagation(); selectPatient(i.patientId); navigate("patient-detail"); }}
                        onKeyDown={(e) => { if (e.key === "Enter") { e.stopPropagation(); selectPatient(i.patientId); navigate("patient-detail"); } }}
                      >
                        {i.patientName}
                      </span>
                    )}
                    {showPatient && " · "}
                    {incidentTypeLabel(i)}
                    {i.injury && i.injury !== "No" && <span className="font-normal text-muted-foreground"> · lesión {i.injury.toLowerCase()}</span>}
                  </p>
                  {i.description && <p className="mt-0.5 line-clamp-2 text-[13px] text-foreground/80">{i.description}</p>}
                  <p className="mt-1 text-xs text-muted-foreground md:hidden">{formatIncidentDate(i.occurredAt)}</p>
                </div>
                <div className="hidden flex-col gap-0.5 text-xs text-muted-foreground md:flex">
                  <span>{formatIncidentDate(i.occurredAt)}</span>
                  <span>{[i.place, i.responsible ?? i.authorName].filter(Boolean).join(" · ")}</span>
                </div>
                <div className="col-start-2 md:col-start-auto md:text-right"><IncidentStatusLabel status={i.status} /></div>
              </button>
            </li>
          ))}
        </ul>
      )}

      <IncidentDialog open={newOpen} onOpenChange={setNewOpen} patientId={patientId} patientLabel={patientName} />
      <IncidentDialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)} incident={editing} />
    </div>
  );
}
