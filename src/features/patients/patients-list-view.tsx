"use client";

import { useState, useMemo } from "react";
import { usePatients, useProfessionals } from "@/hooks/api";
import { useNav } from "@/store/nav";
import { useCurrentSession } from "@/hooks/api";
import { useCenter } from "@/store/center";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { CategoryAvatar, SpecialtyCode, SpecialtyBadge, formatRelative } from "@/components/domain";
import { Search, Plus, Users, AlertTriangle, SlidersHorizontal, X, ArrowUp, ArrowDown, FileDown, ShieldCheck } from "lucide-react";
import { VisitsExportDialog } from "./visits-export-dialog";
import type { Specialty, PatientStatus, PatientDTO } from "@/types/domain";
import { RESOURCE_KEYS, EM_CATEGORIES, EM_RESOURCE_KEY } from "@/lib/schemas";

const ALL_SPECIALTIES: Specialty[] = [
  "Fisioterapia",
  "Psicología",
  "Neuropsicología",
  "T. Ocupacional",
  "Trabajo Social",
  "Terapeuta Petö",
  "Cuidados",
  "Logopedia",
];
const STATUS_FILTERS: ("Todos" | PatientStatus)[] = ["Todos", "Activo", "En seguimiento", "Alta", "Pausado"];
const RESOURCE_FILTERS: ("Todos" | (typeof RESOURCE_KEYS)[number])[] = ["Todos", ...RESOURCE_KEYS];
const EM_CATEGORY_FILTERS: ("Todas" | (typeof EM_CATEGORIES)[number])[] = ["Todas", ...EM_CATEGORIES];

type SortKey = "name" | "lastVisit" | "nextAppt";
const SORT_LABELS: Record<SortKey, string> = {
  name: "Nombre",
  lastVisit: "Última visita",
  nextAppt: "Próxima cita",
};

// null/missing dates always sort to the end regardless of direction, so
// "sin cita" or "sin visitas" patients don't jump to the top when sorting
// descending by date.
function compareDatesWithNullsLast(a: string | null, b: string | null, dir: 1 | -1): number {
  if (!a && !b) return 0;
  if (!a) return 1;
  if (!b) return -1;
  return (new Date(a).getTime() - new Date(b).getTime()) * dir;
}

function sortPatients(patients: PatientDTO[], sortKey: SortKey, dir: 1 | -1): PatientDTO[] {
  const sorted = [...patients];
  sorted.sort((a, b) => {
    switch (sortKey) {
      case "name":
        return a.fullName.localeCompare(b.fullName, "es") * dir;
      case "lastVisit":
        return compareDatesWithNullsLast(a.lastVisitDate, b.lastVisitDate, dir);
      case "nextAppt":
        return compareDatesWithNullsLast(a.nextAppointmentDate, b.nextAppointmentDate, dir);
    }
  });
  return sorted;
}

// A patient hasn't been seen in a while — flagged in amber in the "última
// visita" column so it stands out without needing a separate alert.
const STALE_VISIT_DAYS = 45;
function isStaleVisit(iso: string | null): boolean {
  if (!iso) return false;
  const diffDays = (Date.now() - new Date(iso).getTime()) / 86400000;
  return diffDays > STALE_VISIT_DAYS;
}

// Línea secundaria gris bajo el nombre: sigla de la especialidad (en su
// color) · recurso/clasificación · estado. El color del avatar indica la
// clasificación (Centro de día / Asociación).
function PatientSubtitle({ p, showResource, showEmCategory }: { p: PatientDTO; showResource: boolean; showEmCategory: boolean }) {
  const parts: string[] = [];
  if (showResource && p.resource) parts.push(p.resource);
  if (showEmCategory && p.emCategory) parts.push(p.emCategory);
  if (p.status !== "Activo") parts.push(p.status);
  return (
    <>
      <SpecialtyCode specialty={p.specialty} />
      {parts.length > 0 && <> · {parts.join(" · ")}</>}
      {showResource && !p.resource && (
        <>
          {" · "}
          <MissingResource />
        </>
      )}
    </>
  );
}

// Avisos en texto ámbar discreto (sin pastilla). Muestra los dos primeros y
// un "+N" si hay más.
function AlertsText({ alerts, className }: { alerts: string[]; className?: string }) {
  if (alerts.length === 0) return null;
  const shown = alerts.slice(0, 2).join(" · ");
  const extra = alerts.length - 2;
  return (
    <span className={cn("inline-flex items-start gap-1.5 text-xs text-amber-800", className)} title={alerts.join("\n")}>
      <AlertTriangle className="w-3.5 h-3.5 mt-px shrink-0 text-amber-600" aria-hidden />
      <span>
        {shown}
        {extra > 0 && <span className="text-muted-foreground"> +{extra}</span>}
      </span>
    </span>
  );
}

// Incidencias por completar: punto rojo, lo único en rojo del listado.
function OpenIncidents({ count, className }: { count?: number; className?: string }) {
  if (!count) return null;
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs font-medium text-[#b42318]", className)}>
      <span className="h-1.5 w-1.5 rounded-full bg-[#b42318]" />
      {count === 1 ? "1 incidencia por completar" : `${count} incidencias por completar`}
    </span>
  );
}

function ConsentIcon() {
  return (
    <span title="Consentimiento informado firmado" className="inline-flex shrink-0">
      <ShieldCheck className="w-4 h-4 text-emerald-700" aria-label="Consentimiento informado firmado" />
    </span>
  );
}

function MissingResource() {
  return <span className="text-xs text-amber-800">Sin recurso asignado</span>;
}

function SortableHeader({
  label,
  active,
  dir,
  onClick,
}: {
  label: string;
  active: boolean;
  dir: 1 | -1;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1 font-medium hover:text-foreground transition-colors",
        active ? "text-foreground" : "text-muted-foreground",
      )}
    >
      {label}
      {active ? (
        dir === 1 ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
      ) : (
        <ArrowUp className="w-3 h-3 opacity-0" />
      )}
    </button>
  );
}

export function PatientsListView() {
  const { data: patients, isLoading } = usePatients();
  const { data: professionals } = useProfessionals();
  const { user } = useCurrentSession();
  const { navigate, selectPatient } = useNav();
  const { activeResource } = useCenter();
  // "Módulo de Asociación EM": cuando el centro de trabajo activo es EM.
  const isEM = activeResource === EM_RESOURCE_KEY;
  const [q, setQ] = useState("");
  const [specialty, setSpecialty] = useState<"Todas" | Specialty>("Todas");
  const [status, setStatus] = useState<"Todos" | PatientStatus>("Todos");
  const [resource, setResource] = useState<"Todos" | (typeof RESOURCE_KEYS)[number]>("Todos");
  const [emCat, setEmCat] = useState<"Todas" | (typeof EM_CATEGORIES)[number]>("Todas");
  const [professionalId, setProfessionalId] = useState<string>("Todos");
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [sortDir, setSortDir] = useState<1 | -1>(1);

  const filtered = useMemo(() => {
    if (!patients) return [];
    const term = q.trim().toLowerCase();
    const base = patients.filter((p) => {
      if (specialty !== "Todas" && p.specialty !== specialty) return false;
      if (status !== "Todos" && p.status !== status) return false;
      if (resource !== "Todos" && p.resource !== resource) return false;
      // El filtro de clasificación solo aplica dentro del módulo EM.
      if (isEM && emCat !== "Todas" && p.emCategory !== emCat) return false;
      if (professionalId !== "Todos" && !p.therapistIds.includes(professionalId)) return false;
      if (term && !p.fullName.toLowerCase().includes(term) && !p.diagnosis?.toLowerCase().includes(term)) return false;
      return true;
    });
    return sortPatients(base, sortKey, sortDir);
  }, [patients, q, specialty, status, resource, isEM, emCat, professionalId, sortKey, sortDir]);

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === 1 ? -1 : 1));
    } else {
      setSortKey(key);
      setSortDir(1);
    }
  }

  function openPatient(id: string) {
    selectPatient(id);
    navigate("patient-detail");
  }

  // Filtros activos del panel (para el contador del botón y los "chips").
  // La clasificación EM NO cuenta aquí: tiene su propio selector siempre visible.
  const activeCount =
    (specialty !== "Todas" ? 1 : 0) +
    (status !== "Todos" ? 1 : 0) +
    (resource !== "Todos" ? 1 : 0) +
    (professionalId !== "Todos" ? 1 : 0);

  const professionalName = (professionals ?? []).find((p) => p.id === professionalId)?.name;

  const chips: { label: string; clear: () => void }[] = [];
  if (specialty !== "Todas") chips.push({ label: `Especialidad: ${specialty}`, clear: () => setSpecialty("Todas") });
  if (status !== "Todos") chips.push({ label: `Estado: ${status}`, clear: () => setStatus("Todos") });
  if (resource !== "Todos") chips.push({ label: `Recurso: ${resource}`, clear: () => setResource("Todos") });
  if (professionalId !== "Todos" && professionalName) chips.push({ label: `Profesional: ${professionalName}`, clear: () => setProfessionalId("Todos") });

  function clearAll() {
    setSpecialty("Todas");
    setStatus("Todos");
    setResource("Todos");
    setProfessionalId("Todos");
  }

  const [exportOpen, setExportOpen] = useState(false);

  return (
    <div className="space-y-4">
      <VisitsExportDialog open={exportOpen} onOpenChange={setExportOpen} />
      {/* Búsqueda + filtros */}
      <div className="space-y-3">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Buscar por nombre o diagnóstico…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="pl-9"
              aria-label="Buscar usuarios/as"
            />
          </div>

          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" className="gap-2 shrink-0">
                <SlidersHorizontal className="w-4 h-4" />
                <span className="hidden sm:inline">Filtros y orden</span>
                <span className="sm:hidden">Filtros</span>
                {activeCount > 0 && (
                  <span className="ml-0.5 inline-flex items-center justify-center rounded-full bg-primary text-primary-foreground text-[11px] font-semibold w-5 h-5">
                    {activeCount}
                  </span>
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-72 space-y-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Estado</Label>
                <Select value={status} onValueChange={(v) => setStatus(v as typeof status)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {STATUS_FILTERS.map((s) => (<SelectItem key={s} value={s}>{s}</SelectItem>))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Recurso</Label>
                <Select value={resource} onValueChange={(v) => setResource(v as typeof resource)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {RESOURCE_FILTERS.map((r) => (<SelectItem key={r} value={r}>{r}</SelectItem>))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Profesional</Label>
                <Select value={professionalId} onValueChange={setProfessionalId}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Todos">Todos</SelectItem>
                    {(professionals ?? []).filter((p) => p.isActive).map((p) => (
                      <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="h-px bg-border" />

              <div className="space-y-1.5">
                <Label className="text-xs">Ordenar por</Label>
                <div className="flex gap-2">
                  <Select value={sortKey} onValueChange={(v) => setSortKey(v as SortKey)}>
                    <SelectTrigger className="flex-1"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {(Object.keys(SORT_LABELS) as SortKey[]).map((k) => (
                        <SelectItem key={k} value={k}>{SORT_LABELS[k]}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => setSortDir((d) => (d === 1 ? -1 : 1))}
                    aria-label={sortDir === 1 ? "Orden ascendente" : "Orden descendente"}
                    title={sortDir === 1 ? "Ascendente (A→Z, menor→mayor)" : "Descendente (Z→A, mayor→menor)"}
                    className="shrink-0"
                  >
                    {sortDir === 1 ? <ArrowUp className="w-4 h-4" /> : <ArrowDown className="w-4 h-4" />}
                  </Button>
                </div>
              </div>

              {activeCount > 0 && (
                <Button variant="ghost" size="sm" className="w-full justify-center text-muted-foreground" onClick={clearAll}>
                  <X className="w-3.5 h-3.5 mr-1.5" /> Limpiar filtros
                </Button>
              )}
            </PopoverContent>
          </Popover>

          <Button
            variant="outline"
            className="gap-2 shrink-0"
            onClick={() => setExportOpen(true)}
            title="Exportar seguimientos a PDF"
          >
            <FileDown className="w-4 h-4" />
            <span className="hidden sm:inline">Exportar</span>
          </Button>
        </div>

        {/* Leyenda de especialidades: doble función, explica cada sello de
            color y sirve de filtro rápido con un solo clic. */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSpecialty("Todas")}
            aria-pressed={specialty === "Todas"}
            className={cn(
              "px-2 py-1 rounded-md text-xs font-medium border transition-colors",
              specialty === "Todas"
                ? "bg-foreground text-background border-foreground"
                : "text-muted-foreground border-transparent hover:bg-muted",
            )}
          >
            Todas
          </button>
          {ALL_SPECIALTIES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSpecialty((prev) => (prev === s ? "Todas" : s))}
              aria-pressed={specialty === s}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-xs transition-colors",
                specialty === s ? "bg-muted text-foreground font-medium" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                specialty !== "Todas" && specialty !== s && "opacity-50",
              )}
            >
              <SpecialtyBadge specialty={s} compact />
              <span className="hidden sm:inline">{s}</span>
            </button>
          ))}
        </div>

        {/* Selector rápido de clasificación (solo módulo EM): pulsar uno u otro */}
        {isEM && (
          <div className="inline-flex rounded-lg border bg-muted/50 p-0.5">
            {EM_CATEGORY_FILTERS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setEmCat(c)}
                aria-pressed={emCat === c}
                className={cn(
                  "px-3.5 py-1.5 text-sm rounded-md transition-colors",
                  emCat === c
                    ? "bg-background shadow-sm font-medium text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {c}
              </button>
            ))}
          </div>
        )}

        {/* Chips de filtros activos: dejan claro de un vistazo qué se está filtrando */}
        {chips.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {chips.map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={chip.clear}
                className="inline-flex items-center gap-1.5 rounded-full border bg-muted/60 hover:bg-muted pl-2.5 pr-1.5 py-1 text-xs transition-colors"
                aria-label={`Quitar filtro ${chip.label}`}
              >
                {chip.label}
                <X className="w-3 h-3" />
              </button>
            ))}
            <button
              type="button"
              onClick={clearAll}
              className="ml-1 text-xs text-muted-foreground hover:text-foreground underline underline-offset-2"
            >
              Limpiar todo
            </button>
          </div>
        )}
      </div>

      {/* List */}
      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <Card className="p-12 text-center">
          <Users className="w-10 h-10 text-muted-foreground/40 mx-auto mb-3" />
          <p className="text-sm font-medium text-foreground mb-1">No hay usuarios/as</p>
          <p className="text-xs text-muted-foreground mb-4">
            {q || specialty !== "Todas" || status !== "Todos" || resource !== "Todos" || professionalId !== "Todos" || (isEM && emCat !== "Todas")
              ? "Prueba a cambiar los filtros de búsqueda."
              : "Añade tu primer usuario/a para empezar."}
          </p>
          <Button size="sm" onClick={() => navigate("new-patient")}>
            <Plus className="w-4 h-4 mr-1.5" /> Nuevo/a usuario/a
          </Button>
        </Card>
      ) : (
        <>
          {/* Desktop: column table */}
          <Card className="hidden lg:block overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-xs text-muted-foreground">
                  <th className="text-left font-medium px-5 py-3">
                    <SortableHeader
                      label="Usuario/a"
                      active={sortKey === "name"}
                      dir={sortDir}
                      onClick={() => toggleSort("name")}
                    />
                  </th>
                  <th className="text-left font-medium px-4 py-3">Avisos</th>
                  <th className="text-left font-medium px-4 py-3 w-40">
                    <SortableHeader
                      label="Última visita"
                      active={sortKey === "lastVisit"}
                      dir={sortDir}
                      onClick={() => toggleSort("lastVisit")}
                    />
                  </th>
                  <th className="text-left font-medium px-5 py-3 w-40">
                    <SortableHeader
                      label="Próxima cita"
                      active={sortKey === "nextAppt"}
                      dir={sortDir}
                      onClick={() => toggleSort("nextAppt")}
                    />
                  </th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => {
                  const stale = isStaleVisit(p.lastVisitDate);
                  return (
                    <tr
                      key={p.id}
                      className="border-b last:border-0 hover:bg-muted/30 transition-colors cursor-pointer"
                      role="button"
                      tabIndex={0}
                      onClick={() => openPatient(p.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          openPatient(p.id);
                        }
                      }}
                    >
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <CategoryAvatar name={p.fullName} category={p.emCategory} size={36} />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className="font-medium truncate">{p.fullName}</p>
                              {p.resource === "Asociación EM" && p.informedConsent && <ConsentIcon />}
                            </div>
                            <p className="text-xs text-muted-foreground truncate mt-0.5">
                              <PatientSubtitle p={p} showResource={!activeResource} showEmCategory={isEM} />
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-1">
                          <OpenIncidents count={p.openIncidents} />
                          <AlertsText alerts={p.alerts ?? []} />
                        </div>
                      </td>
                      <td className={cn("px-4 py-3 whitespace-nowrap tabular-nums", stale ? "text-amber-700" : "text-muted-foreground")}>
                        {formatRelative(p.lastVisitDate)}
                      </td>
                      <td className="px-5 py-3 whitespace-nowrap tabular-nums text-muted-foreground">
                        {formatRelative(p.nextAppointmentDate)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>

          {/* Mobile: cards */}
          <div className="grid gap-3 lg:hidden">
            {filtered.map((p) => (
              <Card
                key={p.id}
                className="p-4 hover:shadow-md transition-shadow cursor-pointer"
                role="button"
                tabIndex={0}
                onClick={() => openPatient(p.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    openPatient(p.id);
                  }
                }}
              >
                <div className="flex items-center gap-3">
                  <CategoryAvatar name={p.fullName} category={p.emCategory} size={44} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="font-semibold text-sm truncate">{p.fullName}</p>
                      {p.resource === "Asociación EM" && p.informedConsent && <ConsentIcon />}
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      <PatientSubtitle p={p} showResource={!activeResource} showEmCategory={isEM} />
                    </p>
                    <OpenIncidents count={p.openIncidents} className="mt-1" />
                    <AlertsText alerts={p.alerts ?? []} className="mt-1" />
                  </div>
                  <div className="text-right hidden sm:block">
                    <p className="text-[11px] text-muted-foreground uppercase">Próxima cita</p>
                    <p className="text-xs font-medium">{formatRelative(p.nextAppointmentDate)}</p>
                    <p className="text-[11px] text-muted-foreground mt-1">
                      {p.totalVisits} visitas
                    </p>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
