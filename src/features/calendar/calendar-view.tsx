"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  format,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  addDays,
  addWeeks,
  addMonths,
  isSameDay,
  isSameMonth,
  addMinutes,
  startOfDay,
  endOfDay,
} from "date-fns";
import { es } from "date-fns/locale";
import { ChevronLeft, ChevronRight, Plus, X, Clock, MapPin, Pencil, Lock, AlertTriangle, Trash2, Copy, Check, UserX, Ban, Calendar as CalendarIcon } from "lucide-react";

import {
  useAppointments,
  useCreateAppointment,
  useUpdateAppointment,
  useUpdateAppointmentStatus,
  useMoveAppointment,
  useDeleteAppointment,
  useReservations,
  useCreateReservation,
  useUpdateReservation,
  useReservationCategories,
  useCreateReservationCategory,
  useUpdateReservationCategory,
  useDeleteReservationCategory,
  useMoveReservation,
  useDeleteReservation,
  usePatients,
  useProfessionals,
  useMe,
} from "@/hooks/api";
import { useNav } from "@/store/nav";
import { toast } from "@/hooks/use-toast";
import { Avatar, ResourceBadge } from "@/components/domain";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import {
  appointmentCreateSchema,
  type AppointmentCreateInput,
  appointmentUpdateSchema,
  type AppointmentUpdateInput,
  slotReservationCreateSchema,
  type SlotReservationCreateInput,
  slotReservationUpdateSchema,
  type SlotReservationUpdateInput,
  APPOINTMENT_TYPES,
  APPOINTMENT_STATUSES,
  getResourceConfig,
} from "@/lib/schemas";
import type { AppointmentDTO, AppointmentStatus, SlotReservationDTO, ReservationCategoryDTO } from "@/types/domain";
import { confirmLeave, useUnsavedChanges } from "@/store/unsaved";
import { useCenter } from "@/store/center";

type ViewMode = "month" | "week" | "day";
const WEEKDAYS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
// La agenda muestra solo de lunes a viernes (sin fin de semana).
const WORK_DAYS = 5;
const isWeekend = (d: Date) => d.getDay() === 0 || d.getDay() === 6;
const HOUR_START = 7;
// Última franja visible: 17:00–18:00 (la agenda termina a las 18:00).
const HOUR_END = 17;
const HOUR_PX = 64; // height of one hour row in week/day view
const SNAP_MIN = 15; // drag-and-drop snaps to 15-minute increments

// ─── helpers ─────────────────────────────────────────────────────────────────

function apptsForDay(appts: AppointmentDTO[] | undefined, day: Date): AppointmentDTO[] {
  return (appts ?? []).filter((a) => isSameDay(new Date(a.start), day));
}

function reservationsForDay(rs: SlotReservationDTO[] | undefined, day: Date): SlotReservationDTO[] {
  return (rs ?? []).filter((r) => isSameDay(new Date(r.start), day));
}

// Whether two [start, start+duration) ranges overlap, used to flag a
// reservation that collides with an appointment (visual warning only — we
// don't block saving, per the agreed behavior).
function rangesOverlap(
  aStart: Date,
  aDurationMin: number,
  bStart: Date,
  bDurationMin: number,
): boolean {
  const aEnd = addMinutes(aStart, aDurationMin).getTime();
  const bEnd = addMinutes(bStart, bDurationMin).getTime();
  return aStart.getTime() < bEnd && bStart.getTime() < aEnd;
}

// Google Calendar-style overlap layout: events that overlap in time are
// assigned to side-by-side "lanes" within their overlap group, each lane
// narrower and slightly offset so every event stays at least partially
// visible instead of one fully hiding behind another. Two events that
// don't overlap each other directly but each overlap a third (e.g. A+B
// and B+C) still share one group, since B's lane choice constrains both.
//
// Returns, for each item (by its original index), the lane it was
// assigned and the total lane count of its group — from these two numbers
// the caller derives a width percentage and left offset.
function computeOverlapLayout<T>(
  items: T[],
  getStart: (item: T) => Date,
  getDurationMin: (item: T) => number,
): { lane: number; laneCount: number }[] {
  const n = items.length;
  const result: { lane: number; laneCount: number }[] = items.map(() => ({ lane: 0, laneCount: 1 }));
  if (n === 0) return result;

  const order = items
    .map((item, i) => ({ i, start: getStart(item), end: addMinutes(getStart(item), getDurationMin(item)) }))
    .sort((a, b) => a.start.getTime() - b.start.getTime());

  // Union-find to group items that are connected through any chain of
  // overlaps, even if two particular items don't directly overlap.
  const parent = Array.from({ length: n }, (_, i) => i);
  function find(x: number): number {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  }
  function union(a: number, b: number) {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  }

  for (let a = 0; a < order.length; a++) {
    for (let b = a + 1; b < order.length; b++) {
      if (order[b].start.getTime() >= order[a].end.getTime()) break;
      union(order[a].i, order[b].i);
    }
  }

  const groups = new Map<number, number[]>();
  for (const { i } of order) {
    const root = find(i);
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root)!.push(i);
  }

  for (const indices of groups.values()) {
    if (indices.length === 1) continue; // common case: no overlap, default lane 0/1 stands
    const sorted = [...indices].sort(
      (ia, ib) => getStart(items[ia]).getTime() - getStart(items[ib]).getTime(),
    );
    const laneEndTimes: number[] = []; // end time currently occupying each lane
    const laneOf = new Map<number, number>();
    for (const idx of sorted) {
      const start = getStart(items[idx]).getTime();
      const end = addMinutes(getStart(items[idx]), getDurationMin(items[idx])).getTime();
      let lane = laneEndTimes.findIndex((endTime) => endTime <= start);
      if (lane === -1) {
        lane = laneEndTimes.length;
        laneEndTimes.push(end);
      } else {
        laneEndTimes[lane] = end;
      }
      laneOf.set(idx, lane);
    }
    const laneCount = laneEndTimes.length;
    for (const idx of sorted) {
      result[idx] = { lane: laneOf.get(idx)!, laneCount };
    }
  }

  return result;
}

// Translates a lane assignment into left/width percentages with the
// partial-overlap look from the reference screenshot: lanes don't split
// the column into equal, non-touching slices — each successive lane
// starts further right and is narrower, while still overlapping the
// previous one by a fixed margin so part of every event stays visible
// no matter how many share the slot.
function computeLaneStyle(lane: number, laneCount: number): { left: string; width: string } {
  if (laneCount <= 1) return { left: "4px", width: "calc(100% - 8px)" };
  // Each lane starts at lane/laneCount of the column and extends most of
  // the way to the right edge (not just to the next lane's start), which
  // is what creates the overlap — but it must never reach past 100%, or
  // the block visually spills into the next day's column.
  const startPct = (lane / laneCount) * 100;
  const widthPct = 100 - startPct; // exact remaining space, guaranteed to fit
  // Pull the right edge in by a fixed amount (not a percentage of the
  // remaining width) so the overlap "step" looks the same regardless of
  // lane count, while still never exceeding the column.
  const trimPct = lane < laneCount - 1 ? Math.min(20, widthPct * 0.3) : 0;
  return {
    left: `calc(${startPct}% + 4px)`,
    width: `calc(${Math.max(widthPct - trimPct, 100 / laneCount)}% - 8px)`,
  };
}

// Adds `minutes` to a "HH:mm" string, used only to seed a sensible default
// end time (start + 60min) when a create dialog first opens.
function addMinutesToTimeStr(time: string, minutes: number): string {
  const [h, m] = time.split(":").map(Number);
  const total = h * 60 + m + minutes;
  const wrapped = ((total % (24 * 60)) + 24 * 60) % (24 * 60);
  return `${String(Math.floor(wrapped / 60)).padStart(2, "0")}:${String(wrapped % 60).padStart(2, "0")}`;
}

// Human-readable duration label ("1h 30min") shown next to the end-time
// field as the start/end times change, so the person sees the derived
// duration without ever typing it in directly. Returns null while the
// fields don't form a valid positive range yet (e.g. end before start).
function computeDurationLabel(start?: string, end?: string): string | null {
  if (!start || !end) return null;
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  if ([sh, sm, eh, em].some((n) => Number.isNaN(n))) return null;
  const diff = eh * 60 + em - (sh * 60 + sm);
  if (diff <= 0) return null;
  const h = Math.floor(diff / 60);
  const m = diff % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} h`;
  return `${h} h ${m} min`;
}

// Minutes elapsed since midnight, refreshed every minute, so the "current
// time" line in week/day view stays accurate if the page is left open.

// Generates "HH:mm" options every 15 minutes across the day, used by
// TimeSelect so people pick a start/end time from a dropdown instead of
// typing it in by hand. Starts at 00:00 and covers the full 24h so an
// existing appointment/reservation outside the usual 7–20h agenda window
// (e.g. one entered before this feature existed) still has its exact time
// available as an option.
function generateTimeOptions(): string[] {
  const options: string[] = [];
  for (let h = 0; h < 24; h++) {
    for (const m of [0, 15, 30, 45]) {
      options.push(`${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`);
    }
  }
  return options;
}
const TIME_OPTIONS = generateTimeOptions();

// Spanish display labels for each appointment status, used by both the
// quick status picker and the calendar block styling.
const APPOINTMENT_STATUS_LABELS: Record<AppointmentStatus, string> = {
  programada: "Programada",
  completada: "Completada",
  cancelada: "Cancelada",
  no_show: "No asistió",
};

// Botones de asistencia del detalle de la cita (un clic, sin desplegable).
const STATUS_BUTTONS: { status: AppointmentStatus; label: string; icon: typeof Check; activeClass: string }[] = [
  { status: "programada", label: "Pendiente", icon: Clock, activeClass: "bg-muted border-foreground/20 text-foreground font-semibold" },
  { status: "completada", label: "Asistió", icon: Check, activeClass: "bg-green-50 border-green-600/40 text-green-800 font-semibold" },
  { status: "no_show", label: "No asistió", icon: UserX, activeClass: "bg-[#fdecea] border-[#b42318]/40 text-[#b42318] font-semibold" },
  { status: "cancelada", label: "Cancelada", icon: Ban, activeClass: "bg-muted border-foreground/20 text-foreground font-semibold" },
];

// Dropdown for picking a time in 15-minute steps. If the current value
// doesn't fall on a 15-minute mark (e.g. an older record saved at :05),
// it's still included as an extra option so the field never silently
// shows something different from what's actually saved.
function TimeSelect({
  value,
  onChange,
  ariaLabel,
}: {
  value: string;
  onChange: (v: string) => void;
  ariaLabel: string;
}) {
  const options = TIME_OPTIONS.includes(value) || !value
    ? TIME_OPTIONS
    : [...TIME_OPTIONS, value].sort();
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label={ariaLabel} className="w-full">
        <SelectValue placeholder="Hora" />
      </SelectTrigger>
      <SelectContent className="max-h-72">
        {options.map((t) => (
          <SelectItem key={t} value={t}>
            {t}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function useNowMinutes(): number {
  const [minutes, setMinutes] = useState(() => {
    const n = new Date();
    return n.getHours() * 60 + n.getMinutes();
  });
  useEffect(() => {
    const id = setInterval(() => {
      const n = new Date();
      setMinutes(n.getHours() * 60 + n.getMinutes());
    }, 60_000);
    return () => clearInterval(id);
  }, []);
  return minutes;
}

// ─── Main component ──────────────────────────────────────────────────────────

export function CalendarView() {
  const today = new Date();
  const [view, setView] = useState<ViewMode>("week");
  const [cursor, setCursor] = useState<Date>(today);
  const [filterTherapistId, setFilterTherapistId] = useState<string>("all");
  const [miniCalOpen, setMiniCalOpen] = useState(false);
  const [selectedAppt, setSelectedAppt] = useState<AppointmentDTO | null>(null);
  const [selectedReservation, setSelectedReservation] = useState<SlotReservationDTO | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [reservationOpen, setReservationOpen] = useState(false);
  const [createPreset, setCreatePreset] = useState<{ date: string; time: string }>({
    date: format(today, "yyyy-MM-dd"),
    time: "10:00",
  });

  const { data: me } = useMe();
  const isAdmin = me?.userRole === "admin";
  const { data: professionals } = useProfessionals();
  const moveAppt = useMoveAppointment();
  const moveReservation = useMoveReservation();
  const createAppt = useCreateAppointment();
  const createReservation = useCreateReservation();

  // Compute the visible window for fetching appointments.
  const { from, to } = useMemo(() => {
    if (view === "month") {
      const s = startOfWeek(startOfMonth(cursor), { weekStartsOn: 1 });
      const e = endOfWeek(endOfMonth(cursor), { weekStartsOn: 1 });
      return { from: s, to: e };
    }
    if (view === "week") {
      const s = startOfWeek(cursor, { weekStartsOn: 1 });
      const e = endOfWeek(cursor, { weekStartsOn: 1 });
      return { from: s, to: e };
    }
    // Vista día: el día COMPLETO (antes pedía solo el instante actual, así
    // que "Hoy" no mostraba las citas posteriores a la hora en que se abría).
    return { from: startOfDay(cursor), to: endOfDay(cursor) };
  }, [view, cursor]);

  const { data: appts, isLoading } = useAppointments({
    from: from.toISOString(),
    to: to.toISOString(),
    therapistId: filterTherapistId === "all" ? undefined : filterTherapistId,
  });

  const { data: reservations } = useReservations({
    from: from.toISOString(),
    to: to.toISOString(),
    therapistId: filterTherapistId === "all" ? undefined : filterTherapistId,
  });

  const navigate = (dir: "prev" | "next" | "today") => {
    if (dir === "today") {
      setCursor(new Date());
      return;
    }
    const step = dir === "next" ? 1 : -1;
    if (view === "month") setCursor(addMonths(cursor, step));
    else if (view === "week") setCursor(addWeeks(cursor, step));
    else {
      // Vista día: saltar sábado y domingo.
      let next = addDays(cursor, step);
      while (isWeekend(next)) next = addDays(next, step);
      setCursor(next);
    }
  };

  const openCreateAppt = (date?: Date, time?: string) => {
    setCreatePreset({
      date: format(date ?? new Date(), "yyyy-MM-dd"),
      time: time ?? "10:00",
    });
    setCreateOpen(true);
  };

  const openCreateReservation = (date?: Date, time?: string) => {
    setCreatePreset({
      date: format(date ?? new Date(), "yyyy-MM-dd"),
      time: time ?? "10:00",
    });
    setReservationOpen(true);
  };

  async function handleDropAppt(id: string, newStart: Date) {
    try {
      await moveAppt.mutateAsync({ id, start: newStart.toISOString() });
      toast({ title: "Cita movida" });
    } catch {
      toast({ title: "Error al mover la cita", variant: "destructive" });
    }
  }

  async function handleDropReservation(id: string, newStart: Date) {
    try {
      await moveReservation.mutateAsync({ id, start: newStart.toISOString() });
      toast({ title: "Reserva movida" });
    } catch {
      toast({ title: "Error al mover la reserva", variant: "destructive" });
    }
  }

  async function handleResizeAppt(id: string, newStart: Date, newDurationMin: number) {
    try {
      await moveAppt.mutateAsync({ id, start: newStart.toISOString(), durationMin: newDurationMin });
    } catch {
      toast({ title: "Error al cambiar la duración", variant: "destructive" });
    }
  }

  async function handleResizeReservation(id: string, newStart: Date, newDurationMin: number) {
    try {
      await moveReservation.mutateAsync({ id, start: newStart.toISOString(), durationMin: newDurationMin });
    } catch {
      toast({ title: "Error al cambiar la duración", variant: "destructive" });
    }
  }

  async function handleDuplicateAppt(a: AppointmentDTO) {
    try {
      const newStart = addMinutes(new Date(a.start), 60);
      await createAppt.mutateAsync({
        patientId: a.patientId,
        therapistId: a.therapistId,
        date: format(newStart, "yyyy-MM-dd"),
        time: format(newStart, "HH:mm"),
        endTime: format(addMinutes(newStart, a.durationMin), "HH:mm"),
        type: a.type,
        notes: a.notes ?? "",
      } as any);
      toast({ title: "Cita duplicada" });
    } catch {
      toast({ title: "Error al duplicar la cita", variant: "destructive" });
    }
  }

  async function handleDuplicateReservation(r: SlotReservationDTO) {
    try {
      const newStart = addMinutes(new Date(r.start), 60);
      await createReservation.mutateAsync({
        therapistId: r.therapistId,
        categoryId: r.categoryId ?? undefined,
        title: r.title,
        date: format(newStart, "yyyy-MM-dd"),
        time: format(newStart, "HH:mm"),
        endTime: format(addMinutes(newStart, r.durationMin), "HH:mm"),
      } as any);
      toast({ title: "Reserva duplicada" });
    } catch {
      toast({ title: "Error al duplicar la reserva", variant: "destructive" });
    }
  }

  const title = useMemo(() => {
    if (view === "month") return format(cursor, "MMMM yyyy", { locale: es });
    if (view === "week") {
      const s = startOfWeek(cursor, { weekStartsOn: 1 });
      const e = addDays(s, WORK_DAYS - 1);
      return `${format(s, "d MMM", { locale: es })} – ${format(e, "d MMM yyyy", { locale: es })}`;
    }
    return format(cursor, "EEEE d 'de' MMMM yyyy", { locale: es });
  }, [view, cursor]);

  const sharedViewProps = {
    appts: appts ?? [],
    reservations: reservations ?? [],
    onSelectAppt: setSelectedAppt,
    onSelectReservation: setSelectedReservation,
    onCreateAppt: openCreateAppt,
    onCreateReservation: openCreateReservation,
    onDropAppt: handleDropAppt,
    onDropReservation: handleDropReservation,
    onResizeAppt: handleResizeAppt,
    onResizeReservation: handleResizeReservation,
    onDuplicateAppt: handleDuplicateAppt,
    onDuplicateReservation: handleDuplicateReservation,
  };

  return (
    <div className="space-y-4">
      {/* Barra superior — mismo lenguaje que el resto de la app: botones
          de altura 8, selector segmentado (como en Incidencias) y acciones a
          la derecha. La agenda ya va filtrada por el centro activo, así que
          no hace falta la leyenda de centros. */}
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-1 shrink-0 text-[15px] font-semibold capitalize">{title}</h2>

        <div className="flex shrink-0 items-center gap-1">
          <Popover open={miniCalOpen} onOpenChange={setMiniCalOpen}>
            <PopoverTrigger asChild>
              <Button variant="outline" size="icon" className="h-8 w-8" aria-label="Abrir calendario">
                <CalendarIcon className="h-4 w-4" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                mode="single"
                selected={cursor}
                onSelect={(d) => { if (d) { setCursor(d); setMiniCalOpen(false); } }}
                locale={es}
              />
            </PopoverContent>
          </Popover>
          <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => navigate("prev")} aria-label="Anterior">
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="sm" onClick={() => navigate("today")}>Hoy</Button>
          <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => navigate("next")} aria-label="Siguiente">
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        <div className="inline-flex rounded-lg border p-0.5 text-[13px]" role="group" aria-label="Vista de la agenda">
          {([["month", "Mes"], ["week", "Semana"], ["day", "Día"]] as [ViewMode, string][]).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setView(k)}
              aria-pressed={view === k}
              className={`rounded-md px-3 py-1 transition-colors ${view === k ? "bg-muted font-semibold" : "text-muted-foreground hover:text-foreground"}`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-2">
          {isAdmin && (
            <Select value={filterTherapistId} onValueChange={setFilterTherapistId}>
              <SelectTrigger aria-label="Filtrar por profesional" className="h-8 w-[190px] text-[13px]">
                <SelectValue placeholder="Todo el equipo" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todo el equipo</SelectItem>
                {(professionals ?? []).filter((p) => p.isActive).map((p) => (
                  <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Button size="sm" variant="outline" onClick={() => openCreateReservation()}>
            <Lock className="h-4 w-4" />Reserva
          </Button>
          <Button size="sm" onClick={() => openCreateAppt()}>
            <Plus className="h-4 w-4" />Nueva cita
          </Button>
        </div>
      </div>

      {/* Calendar body */}
      {isLoading ? (
        <Skeleton className="h-[600px] w-full" />
      ) : view === "month" ? (
        <MonthView cursor={cursor} {...sharedViewProps} />
      ) : view === "week" ? (
        <WeekView cursor={cursor} {...sharedViewProps} />
      ) : (
        <DayView cursor={cursor} {...sharedViewProps} />
      )}

      {/* Detail dialogs */}
      <AppointmentDetailDialog
        appt={selectedAppt}
        onClose={() => setSelectedAppt(null)}
      />
      <ReservationDetailDialog
        reservation={selectedReservation}
        onClose={() => setSelectedReservation(null)}
      />

      {/* Create dialogs */}
      <AppointmentFormDialog
        mode="create"
        open={createOpen}
        onOpenChange={setCreateOpen}
        preset={createPreset}
      />
      <ReservationFormDialog
        mode="create"
        open={reservationOpen}
        onOpenChange={setReservationOpen}
        preset={createPreset}
      />
    </div>
  );
}

// ─── Shared view props type ──────────────────────────────────────────────────

type SharedViewProps = {
  appts: AppointmentDTO[];
  reservations: SlotReservationDTO[];
  onSelectAppt: (a: AppointmentDTO) => void;
  onSelectReservation: (r: SlotReservationDTO) => void;
  onCreateAppt: (date?: Date, time?: string) => void;
  onCreateReservation: (date?: Date, time?: string) => void;
  onDropAppt: (id: string, newStart: Date) => void;
  onDropReservation: (id: string, newStart: Date) => void;
  onResizeAppt: (id: string, newStart: Date, newDurationMin: number) => void;
  onResizeReservation: (id: string, newStart: Date, newDurationMin: number) => void;
  onDuplicateAppt: (a: AppointmentDTO) => void;
  onDuplicateReservation: (r: SlotReservationDTO) => void;
};

// ─── Empty-slot trigger: hover tooltip with the hour + click menu ───────────
//
// Wraps an empty calendar cell/slot. Hovering shows a small "HH:mm" tooltip;
// clicking opens a tiny menu to choose "Nueva cita" or "Reserva de espacio"
// instead of jumping straight into a form.

// ─── Resize handle: thin draggable strip at the top/bottom edge of an
// appointment or reservation block in week/day view ──────────────────────
//
// Invisible at rest, shown as a subtle bar on hover of the parent block
// (via the parent's `group` class), with a row-resize cursor. Dragging it
// is handled entirely by the parent DayColumn (global mousemove/mouseup),
// this just reports the mousedown that starts the gesture.

function ResizeHandle({
  position,
  onStart,
}: {
  position: "top" | "bottom";
  onStart: () => void;
}) {
  return (
    <div
      onMouseDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onStart();
      }}
      className={`absolute left-0 right-0 h-2 cursor-row-resize z-10 flex items-center justify-center ${
        position === "top" ? "-top-1" : "-bottom-1"
      }`}
    >
      <div className="w-6 h-[3px] rounded-full bg-foreground/0 group-hover:bg-foreground/25 transition-colors" />
    </div>
  );
}

function EmptySlotTrigger({
  label,
  onCreateAppt,
  onCreateReservation,
  className,
  style,
}: {
  label: string;
  onCreateAppt: () => void;
  onCreateReservation: () => void;
  className?: string;
  style?: React.CSSProperties;
}) {
  const [hover, setHover] = useState(false);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          onMouseEnter={() => setHover(true)}
          onMouseLeave={() => setHover(false)}
          className={`relative block w-full text-left ${className ?? ""}`}
          style={style}
          aria-label={`Añadir en ${label}`}
        >
          {hover && (
            <span className="pointer-events-none absolute z-20 left-1 top-0 -translate-y-1/2 bg-popover border border-border rounded px-1.5 py-0.5 text-[11px] font-medium text-foreground shadow-sm whitespace-nowrap">
              {label}
            </span>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuItem onClick={onCreateAppt}>
          <Plus className="w-4 h-4 mr-2" />
          Nueva cita
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onCreateReservation}>
          <Lock className="w-4 h-4 mr-2" />
          Reserva de espacio
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// Punto pequeño con el color de la categoría de una reserva (Descanso,
// Gestión…). El color queda como detalle, no como fondo del bloque.
function CategoryDot({ color }: { color: string | null }) {
  if (!color) return null;
  return <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: color }} aria-hidden />;
}

// ─── Month view ──────────────────────────────────────────────────────────────

function MonthView({
  cursor,
  appts,
  reservations,
  onSelectAppt,
  onSelectReservation,
  onCreateAppt,
  onCreateReservation,
  onDropAppt,
  onDropReservation,
  onDuplicateAppt,
  onDuplicateReservation,
}: SharedViewProps & { cursor: Date }) {
  const monthStart = startOfMonth(cursor);
  const monthEnd = endOfMonth(cursor);
  const gridStart = startOfWeek(monthStart, { weekStartsOn: 1 });
  const gridEnd = endOfWeek(monthEnd, { weekStartsOn: 1 });
  const days = eachDayOfInterval({ start: gridStart, end: gridEnd }).filter((d) => !isWeekend(d));
  useNowMinutes(); // Refresh past-day shading when the date changes.
  const today = new Date();
  const [dragOverDay, setDragOverDay] = useState<string | null>(null);

  return (
    <div>
      <div
        className="grid grid-cols-5 border-b border-r"
        role="grid"
        aria-label="Vista mensual"
      >
        {WEEKDAYS.slice(0, WORK_DAYS).map((d) => (
          <div
            key={d}
            className="border-l py-2 text-center text-[11px] font-medium uppercase tracking-wide text-muted-foreground"
            role="columnheader"
          >
            {d}
          </div>
        ))}
        {days.map((day) => {
          const dayAppts = apptsForDay(appts, day).sort(
            (a, b) => new Date(a.start).getTime() - new Date(b.start).getTime(),
          );
          const dayReservations = reservationsForDay(reservations, day);
          const inMonth = isSameMonth(day, cursor);
          const isToday = isSameDay(day, today);
          const isPastDay = startOfDay(day) < startOfDay(today);
          const dayKey = day.toISOString();
          const isDragOver = dragOverDay === dayKey;
          const totalItems = dayAppts.length + dayReservations.length;
          const overflow = Math.max(0, totalItems - 3);

          return (
            <div
              key={dayKey}
              role="gridcell"
              aria-current={isToday ? "date" : undefined}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverDay(dayKey);
              }}
              onDragLeave={() => setDragOverDay((d) => (d === dayKey ? null : d))}
              onDrop={(e) => {
                e.preventDefault();
                setDragOverDay(null);
                const raw = e.dataTransfer.getData("text/plain");
                if (!raw) return;
                const payload = JSON.parse(raw) as { kind: "appt" | "reservation"; id: string; start: string };
                const original = new Date(payload.start);
                const newStart = new Date(day);
                newStart.setHours(original.getHours(), original.getMinutes(), 0, 0);
                if (payload.kind === "appt") onDropAppt(payload.id, newStart);
                else onDropReservation(payload.id, newStart);
              }}
              className={`group flex min-h-[92px] flex-col gap-1 border-l border-t p-1.5 sm:min-h-[110px] ${
                isDragOver ? "bg-primary/5 ring-2 ring-inset ring-primary" : isPastDay ? "bg-muted/80" : inMonth ? "" : "bg-muted/25"
              }`}
            >
              <div className="flex items-center justify-between">
                <button
                  onClick={() => onCreateAppt(day)}
                  className={`flex h-6 w-6 items-center justify-center self-start rounded-full text-xs font-medium transition-colors ${
                    isToday ? "bg-primary text-primary-foreground" : inMonth ? "hover:bg-muted" : "text-muted-foreground hover:bg-muted"
                  }`}
                  aria-label={`Añadir cita el ${format(day, "d 'de' MMMM", { locale: es })}`}
                >
                  {format(day, "d")}
                </button>
                <EmptySlotTrigger
                  label={format(day, "d MMM", { locale: es })}
                  onCreateAppt={() => onCreateAppt(day)}
                  onCreateReservation={() => onCreateReservation(day)}
                  className="w-4 h-4 opacity-0 group-hover:opacity-100 transition-opacity"
                />
              </div>

              <div className="flex-1 flex flex-col gap-1 overflow-hidden">
                {dayReservations.slice(0, 3).map((r) => {
                  const overlapsAppt = dayAppts.some((a) =>
                    rangesOverlap(new Date(r.start), r.durationMin, new Date(a.start), a.durationMin),
                  );
                  return (
                    <ContextMenu key={r.id}>
                      <ContextMenuTrigger asChild>
                        <button
                          draggable
                          onDragStart={(e) => {
                            e.dataTransfer.setData(
                              "text/plain",
                              JSON.stringify({ kind: "reservation", id: r.id, start: r.start }),
                            );
                          }}
                          onClick={() => onSelectReservation(r)}
                          className={`flex items-center gap-1.5 truncate rounded px-1.5 py-0.5 text-left text-[12px] leading-tight transition-colors ${
                            overlapsAppt ? "bg-amber-50 text-amber-900" : "bg-muted/60 text-muted-foreground hover:bg-muted"
                          }`}
                          title={`${r.title} · ${format(new Date(r.start), "HH:mm")}${r.categoryName ? ` · ${r.categoryName}` : ""}${overlapsAppt ? " · Se solapa con una cita" : ""}`}
                        >
                          <Lock className="w-3 h-3 shrink-0" />
                          <span className="font-semibold shrink-0">{format(new Date(r.start), "HH:mm")}</span>
                          <CategoryDot color={r.categoryColor} />
                          <span className="truncate">{r.title}</span>
                          {overlapsAppt && <AlertTriangle className="w-3 h-3 shrink-0 text-amber-600 ml-auto" />}
                        </button>
                      </ContextMenuTrigger>
                      <ContextMenuContent>
                        <ContextMenuItem onClick={() => onDuplicateReservation(r)}>
                          <Copy className="w-4 h-4 mr-2" /> Duplicar reserva
                        </ContextMenuItem>
                        <ContextMenuItem onClick={() => onSelectReservation(r)}>
                          <Pencil className="w-4 h-4 mr-2" /> Editar reserva
                        </ContextMenuItem>
                      </ContextMenuContent>
                    </ContextMenu>
                  );
                })}
                {dayAppts.slice(0, Math.max(0, 3 - dayReservations.length)).map((a) => (
                  <ContextMenu key={a.id}>
                    <ContextMenuTrigger asChild>
                      <button
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData(
                            "text/plain",
                            JSON.stringify({ kind: "appt", id: a.id, start: a.start }),
                          );
                        }}
                        onClick={() => onSelectAppt(a)}
                        className={`relative flex cursor-grab items-center gap-1.5 truncate rounded px-1.5 py-0.5 text-left text-[12px] leading-tight transition-colors hover:bg-muted/60 active:cursor-grabbing ${
                          a.status === "cancelada"
                            ? "opacity-55"
                            : a.status === "no_show"
                              ? "bg-[#fdecea] text-[#b42318]"
                              : ""
                        }`}
                        title={`${a.patientName} · ${format(new Date(a.start), "HH:mm")} · ${APPOINTMENT_STATUS_LABELS[a.status]}`}
                      >
                        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${a.status === "no_show" ? "bg-[#b42318]" : "bg-primary"}`} />
                        <span className={`font-semibold shrink-0 ${a.status === "cancelada" ? "line-through" : ""}`}>
                          {format(new Date(a.start), "HH:mm")}
                        </span>
                        <span className={`truncate text-foreground/90 ${a.status === "cancelada" ? "line-through" : ""}`}>
                          {a.patientName}
                        </span>
                        {a.status === "completada" && (
                          <Check className="ml-auto h-3 w-3 shrink-0 text-green-700" strokeWidth={3} aria-label="Asistió" />
                        )}
                      </button>
                    </ContextMenuTrigger>
                    <ContextMenuContent>
                      <ContextMenuItem onClick={() => onDuplicateAppt(a)}>
                        <Copy className="w-4 h-4 mr-2" /> Duplicar cita
                      </ContextMenuItem>
                      <ContextMenuItem onClick={() => onSelectAppt(a)}>
                        <Pencil className="w-4 h-4 mr-2" /> Editar cita
                      </ContextMenuItem>
                    </ContextMenuContent>
                  </ContextMenu>
                ))}
                {overflow > 0 && (
                  <span className="text-[12px] text-muted-foreground px-1.5">
                    +{overflow} más
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Week view ───────────────────────────────────────────────────────────────

function WeekView({
  cursor,
  appts,
  reservations,
  onSelectAppt,
  onSelectReservation,
  onCreateAppt,
  onCreateReservation,
  onDropAppt,
  onDropReservation,
  onResizeAppt,
  onResizeReservation,
  onDuplicateAppt,
  onDuplicateReservation,
}: SharedViewProps & { cursor: Date }) {
  const weekStart = startOfWeek(cursor, { weekStartsOn: 1 });
  const days = Array.from({ length: WORK_DAYS }, (_, i) => addDays(weekStart, i));
  useNowMinutes(); // Refresh past-day shading when the date changes.
  const today = new Date();
  const hours = Array.from({ length: HOUR_END - HOUR_START + 1 }, (_, i) => HOUR_START + i);

  return (
    <div className="overflow-x-auto">
        <div
          className="min-w-[640px]"
          role="grid"
          aria-label="Vista semanal"
        >
          {/* Header row */}
          <div className="sticky top-0 z-10 grid grid-cols-[48px_repeat(5,1fr)] border-b bg-background">
            <div />
            {days.map((d) => {
              const isToday = isSameDay(d, today);
              return (
                <div
                  key={d.toISOString()}
                  role="columnheader"
                  aria-current={isToday ? "date" : undefined}
                  className={`flex flex-col items-center gap-0.5 py-2 ${startOfDay(d) < startOfDay(today) ? "bg-muted/80" : ""}`}
                >
                  <div className={`text-[11px] font-medium uppercase tracking-wide ${isToday ? "text-primary" : "text-muted-foreground"}`}>
                    {WEEKDAYS[(d.getDay() + 6) % 7]}
                  </div>
                  <div
                    className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-[15px] font-semibold ${
                      isToday ? "bg-primary text-primary-foreground" : ""
                    }`}
                  >
                    {format(d, "d")}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Time grid */}
          <div className="relative grid grid-cols-[48px_repeat(5,1fr)] border-b pt-2">
            {/* Hours column */}
            <div className="relative">
              {hours.map((h) => (
                <div
                  key={h}
                  className="relative pr-2 text-right text-[11px] tabular-nums text-muted-foreground"
                  style={{ height: HOUR_PX }}
                >
                  <span className="absolute right-2 top-0 -translate-y-1/2 bg-background leading-none">{String(h).padStart(2, "0")}:00</span>
                </div>
              ))}
              {/* Hora de cierre de la agenda */}
              <span className="absolute bottom-0 right-2 translate-y-1/2 bg-background text-[11px] leading-none tabular-nums text-muted-foreground">
                {String(HOUR_END + 1).padStart(2, "0")}:00
              </span>
            </div>

            {/* Day columns */}
            {days.map((d) => (
              <DayColumn
                key={d.toISOString()}
                day={d}
                appts={apptsForDay(appts, d)}
                reservations={reservationsForDay(reservations, d)}
                onSelectAppt={onSelectAppt}
                onSelectReservation={onSelectReservation}
                onCreateAppt={onCreateAppt}
                onCreateReservation={onCreateReservation}
                onDropAppt={onDropAppt}
                onDropReservation={onDropReservation}
                onResizeAppt={onResizeAppt}
                onResizeReservation={onResizeReservation}
                onDuplicateAppt={onDuplicateAppt}
                onDuplicateReservation={onDuplicateReservation}
                compact
              />
            ))}
          </div>
        </div>
    </div>
  );
}

// ─── Day view ────────────────────────────────────────────────────────────────

function DayView({
  cursor,
  appts,
  reservations,
  onSelectAppt,
  onSelectReservation,
  onCreateAppt,
  onCreateReservation,
  onDropAppt,
  onDropReservation,
  onResizeAppt,
  onResizeReservation,
  onDuplicateAppt,
  onDuplicateReservation,
}: SharedViewProps & { cursor: Date }) {
  const today = new Date();
  const dayAppts = apptsForDay(appts, cursor);
  const dayReservations = reservationsForDay(reservations, cursor);
  const hours = Array.from({ length: HOUR_END - HOUR_START + 1 }, (_, i) => HOUR_START + i);

  return (
    <div className="overflow-x-auto border-t">
        <div className="min-w-[360px]" role="grid" aria-label="Vista diaria">
          <div className="relative grid grid-cols-[56px_1fr] border-b pt-2">
            <div className="relative">
              {hours.map((h) => (
                <div
                  key={h}
                  className="relative pr-3 text-right text-xs tabular-nums text-muted-foreground"
                  style={{ height: HOUR_PX }}
                >
                  <span className="absolute right-3 top-0 -translate-y-1/2 bg-background leading-none">{String(h).padStart(2, "0")}:00</span>
                </div>
              ))}
              {/* Hora de cierre de la agenda */}
              <span className="absolute bottom-0 right-3 translate-y-1/2 bg-background text-xs leading-none tabular-nums text-muted-foreground">
                {String(HOUR_END + 1).padStart(2, "0")}:00
              </span>
            </div>
            <DayColumn
              day={cursor}
              appts={dayAppts}
              reservations={dayReservations}
              onSelectAppt={onSelectAppt}
              onSelectReservation={onSelectReservation}
              onCreateAppt={onCreateAppt}
              onCreateReservation={onCreateReservation}
              onDropAppt={onDropAppt}
              onDropReservation={onDropReservation}
              onResizeAppt={onResizeAppt}
              onResizeReservation={onResizeReservation}
              onDuplicateAppt={onDuplicateAppt}
              onDuplicateReservation={onDuplicateReservation}
            />
          </div>
        </div>
    </div>
  );
}

// ─── Day column (shared by week and day views) ───────────────────────────────

function DayColumn({
  day,
  appts,
  reservations,
  onSelectAppt,
  onSelectReservation,
  onCreateAppt,
  onCreateReservation,
  onDropAppt,
  onDropReservation,
  onResizeAppt,
  onResizeReservation,
  onDuplicateAppt,
  onDuplicateReservation,
  compact = false,
}: {
  day: Date;
  appts: AppointmentDTO[];
  reservations: SlotReservationDTO[];
  onSelectAppt: (a: AppointmentDTO) => void;
  onSelectReservation: (r: SlotReservationDTO) => void;
  onCreateAppt: (date?: Date, time?: string) => void;
  onCreateReservation: (date?: Date, time?: string) => void;
  onDropAppt: (id: string, newStart: Date) => void;
  onDropReservation: (id: string, newStart: Date) => void;
  onResizeAppt: (id: string, newStart: Date, newDurationMin: number) => void;
  onResizeReservation: (id: string, newStart: Date, newDurationMin: number) => void;
  onDuplicateAppt: (a: AppointmentDTO) => void;
  onDuplicateReservation: (r: SlotReservationDTO) => void;
  compact?: boolean;
}) {
  const hours = Array.from({ length: HOUR_END - HOUR_START + 1 }, (_, i) => HOUR_START + i);
  const nowMinutes = useNowMinutes();
  const today = new Date();
  const isToday = isSameDay(day, today);
  const isPastDay = startOfDay(day) < startOfDay(today);
  const nowOffsetMin = nowMinutes - HOUR_START * 60;
  const showNowLine = isToday && nowOffsetMin >= 0 && nowOffsetMin <= (HOUR_END + 1 - HOUR_START) * 60;
  const nowTop = (nowOffsetMin / 60) * HOUR_PX;
  const colRef = useRef<HTMLDivElement>(null);
  const [dragOverMin, setDragOverMin] = useState<number | null>(null);

  // Combine appointments and reservations into one timeline for overlap
  // layout purposes — they occupy the same visual column, so a reservation
  // overlapping an appointment needs to make room for it just as much as
  // two appointments would for each other.
  type LaneItem = { kind: "appt" | "reservation"; id: string; start: Date; durationMin: number };
  const laneItems: LaneItem[] = useMemo(
    () => [
      ...appts.map((a) => ({ kind: "appt" as const, id: a.id, start: new Date(a.start), durationMin: a.durationMin })),
      ...reservations.map((r) => ({
        kind: "reservation" as const,
        id: r.id,
        start: new Date(r.start),
        durationMin: r.durationMin,
      })),
    ],
    [appts, reservations],
  );
  const overlapLayout = useMemo(
    () => computeOverlapLayout(laneItems, (it) => it.start, (it) => it.durationMin),
    [laneItems],
  );
  function laneFor(kind: "appt" | "reservation", id: string): { lane: number; laneCount: number } {
    const idx = laneItems.findIndex((it) => it.kind === kind && it.id === id);
    return idx === -1 ? { lane: 0, laneCount: 1 } : overlapLayout[idx];
  }

  // Resize-by-dragging-the-edge state. Tracks which block is being resized,
  // which edge (top = change start, bottom = change end/duration), and a
  // live preview of the in-progress start/duration so the block redraws
  // immediately as the mouse moves, before the request to save it resolves.
  const [resizing, setResizing] = useState<{
    kind: "appt" | "reservation";
    id: string;
    edge: "top" | "bottom";
    originalStartMin: number;
    originalDurationMin: number;
    previewStartMin: number;
    previewDurationMin: number;
  } | null>(null);

  // The browser fires a native "click" right after "mouseup", even when
  // that mouseup ends a drag. By the time the click handler below runs,
  // `resizing` state has already been cleared by onUp, so checking
  // `!resizing` there is too late to suppress it. This ref is set the
  // instant a resize finishes and is checked (then cleared) by onClick,
  // so the one click that follows a resize gesture is swallowed without
  // affecting any other click.
  const justResizedRef = useRef(false);

  function minutesFromPointerY(clientY: number): number {
    const rect = colRef.current?.getBoundingClientRect();
    if (!rect) return HOUR_START * 60;
    const y = clientY - rect.top;
    const rawMin = HOUR_START * 60 + (y / HOUR_PX) * 60;
    return Math.max(HOUR_START * 60, Math.round(rawMin / SNAP_MIN) * SNAP_MIN);
  }

  function startFromMinutes(min: number): Date {
    const d = new Date(day);
    d.setHours(0, min, 0, 0);
    return d;
  }

  function beginResize(
    kind: "appt" | "reservation",
    id: string,
    edge: "top" | "bottom",
    startMin: number,
    durationMin: number,
  ) {
    setResizing({
      kind,
      id,
      edge,
      originalStartMin: startMin,
      originalDurationMin: durationMin,
      previewStartMin: startMin,
      previewDurationMin: durationMin,
    });
  }

  useEffect(() => {
    if (!resizing) return;

    function onMove(e: MouseEvent) {
      const pointerMin = minutesFromPointerY(e.clientY);
      setResizing((r) => {
        if (!r) return r;
        if (r.edge === "bottom") {
          const newDuration = Math.max(SNAP_MIN, pointerMin - r.originalStartMin);
          return { ...r, previewDurationMin: newDuration };
        }
        // Top edge: moving the start while keeping the end fixed.
        const endMin = r.originalStartMin + r.originalDurationMin;
        const newStart = Math.min(pointerMin, endMin - SNAP_MIN);
        return { ...r, previewStartMin: newStart, previewDurationMin: endMin - newStart };
      });
    }

    function onUp() {
      justResizedRef.current = true;
      setResizing((r) => {
        if (!r) return null;
        const newStart = startFromMinutes(r.previewStartMin);
        if (r.kind === "appt") onResizeAppt(r.id, newStart, r.previewDurationMin);
        else onResizeReservation(r.id, newStart, r.previewDurationMin);
        return null;
      });
    }

    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
    return () => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
    };
  }, [resizing?.id]);

  function handleBlockClick(openDetail: () => void) {
    if (justResizedRef.current) {
      justResizedRef.current = false;
      return;
    }
    openDetail();
  }

  return (
    <div
      ref={colRef}
      role="gridcell"
      className={`relative border-l ${isPastDay ? "bg-muted/80" : ""}`}
      style={{ height: (HOUR_END - HOUR_START + 1) * HOUR_PX }}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOverMin(minutesFromPointerY(e.clientY));
      }}
      onDragLeave={() => setDragOverMin(null)}
      onDrop={(e) => {
        e.preventDefault();
        const min = dragOverMin ?? minutesFromPointerY(e.clientY);
        setDragOverMin(null);
        const raw = e.dataTransfer.getData("text/plain");
        if (!raw) return;
        const payload = JSON.parse(raw) as { kind: "appt" | "reservation"; id: string; start: string };
        const newStart = startFromMinutes(min);
        if (payload.kind === "appt") onDropAppt(payload.id, newStart);
        else onDropReservation(payload.id, newStart);
      }}
    >
      {/* Hour slots: each hour is split into 4 quarter-hour hover/click
          targets so the tooltip and the create-menu reflect the exact slot
          under the cursor instead of only the top of the hour. */}
      {hours.map((h) => (
        <div key={h} className="relative" style={{ height: HOUR_PX }}>
          {[0, 15, 30, 45].map((m) => {
            const slotDate = new Date(day);
            slotDate.setHours(h, m, 0, 0);
            return (
              <div
                key={m}
                className="absolute left-0 right-0"
                style={{ top: (m / 60) * HOUR_PX, height: HOUR_PX / 4 }}
              >
                <EmptySlotTrigger
                  label={`${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`}
                  onCreateAppt={() => onCreateAppt(slotDate, `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`)}
                  onCreateReservation={() =>
                    onCreateReservation(slotDate, `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`)
                  }
                  className="h-full w-full transition-colors hover:bg-primary/5"
                />
              </div>
            );
          })}
          <div className="pointer-events-none absolute left-0 right-0 top-0 border-t" />
          <div className="pointer-events-none absolute left-0 right-0 border-t border-dashed border-border/60" style={{ top: HOUR_PX / 2 }} />
        </div>
      ))}

      {/* Drag-over indicator line */}
      {dragOverMin !== null && (
        <div
          className="absolute left-0 right-0 border-t-2 border-primary z-20 pointer-events-none"
          style={{ top: ((dragOverMin - HOUR_START * 60) / 60) * HOUR_PX }}
        />
      )}

      {/* Current time line */}
      {showNowLine && (
        <div
          className="absolute left-0 right-0 z-10 pointer-events-none"
          style={{ top: nowTop }}
          aria-hidden="true"
        >
          <div className="relative h-0 border-t-[1.5px] border-primary">
            <span className="absolute -left-[4px] -top-[4.5px] h-2 w-2 rounded-full bg-primary" />
          </div>
        </div>
      )}

      {/* Reservations (rendered behind appointments, same lane) */}
      {reservations.map((r) => {
        const start = new Date(r.start);
        const startMins = start.getHours() * 60 + start.getMinutes();
        const isResizingThis = resizing?.kind === "reservation" && resizing.id === r.id;
        const effectiveStartMin = isResizingThis ? resizing.previewStartMin : startMins;
        const effectiveDuration = isResizingThis ? resizing.previewDurationMin : r.durationMin;
        const offsetMin = effectiveStartMin - HOUR_START * 60;
        if (offsetMin + effectiveDuration <= 0) return null;
        const top = Math.max(0, (offsetMin / 60) * HOUR_PX);
        const height = (effectiveDuration / 60) * HOUR_PX - 2;
        const effectiveStart = startFromMinutes(effectiveStartMin);
        const end = addMinutes(effectiveStart, effectiveDuration);
        const overlapsAppt = appts.some((a) =>
          rangesOverlap(effectiveStart, effectiveDuration, new Date(a.start), a.durationMin),
        );
        const { lane, laneCount } = laneFor("reservation", r.id);
        const laneStyle = computeLaneStyle(lane, laneCount);
        return (
          <ContextMenu key={r.id}>
            <ContextMenuTrigger asChild>
              <div
                draggable={!resizing}
                onDragStart={(e) => {
                  e.dataTransfer.setData("text/plain", JSON.stringify({ kind: "reservation", id: r.id, start: r.start }));
                }}
                onClick={() => handleBlockClick(() => onSelectReservation(r))}
                role="button"
                tabIndex={0}
                className={`group absolute z-[5] cursor-grab overflow-visible rounded-md border px-1.5 py-1 text-left transition-colors hover:z-20 focus:outline-none focus:ring-2 focus:ring-ring active:cursor-grabbing ${
                  overlapsAppt
                    ? "border-amber-300 bg-amber-50 text-amber-900"
                    : "border-dashed border-border bg-muted/50 text-muted-foreground hover:bg-muted"
                }`}
                style={{
                  top,
                  height: Math.max(18, height),
                  left: laneStyle.left,
                  width: laneStyle.width,
                  zIndex: 5 + lane,
                }}
                aria-label={`Reserva de espacio "${r.title}" ${format(effectiveStart, "HH:mm")}–${format(end, "HH:mm")}${r.categoryName ? `, ${r.categoryName}` : ""}${overlapsAppt ? ", se solapa con una cita" : ""}`}
              >
                <ResizeHandle
                  position="top"
                  onStart={() => beginResize("reservation", r.id, "top", startMins, r.durationMin)}
                />
                <div className="overflow-hidden h-full">
                  {/* Reservas cortas (≤30 min): hora y título en una sola
                      línea para que el título no quede cortado. */}
                  <p className="flex items-center gap-1 truncate text-[11px] font-semibold leading-tight">
                    <Lock className="h-2.5 w-2.5 shrink-0" />
                    {format(effectiveStart, "HH:mm")}–{format(end, "HH:mm")}
                    {height < 40 && <span className="truncate font-medium">· {r.title}</span>}
                    {overlapsAppt && <AlertTriangle className="ml-auto h-2.5 w-2.5 shrink-0 text-amber-600" />}
                  </p>
                  {height >= 40 && (
                    <p className="flex items-center gap-1 truncate text-[11px] font-medium leading-tight">
                      <CategoryDot color={r.categoryColor} />
                      <span className="truncate">{r.title}</span>
                    </p>
                  )}
                </div>
                <ResizeHandle
                  position="bottom"
                  onStart={() => beginResize("reservation", r.id, "bottom", startMins, r.durationMin)}
                />
              </div>
            </ContextMenuTrigger>
            <ContextMenuContent>
              <ContextMenuItem onClick={() => onDuplicateReservation(r)}>
                <Copy className="w-4 h-4 mr-2" /> Duplicar reserva
              </ContextMenuItem>
              <ContextMenuItem onClick={() => onSelectReservation(r)}>
                <Pencil className="w-4 h-4 mr-2" /> Editar reserva
              </ContextMenuItem>
            </ContextMenuContent>
          </ContextMenu>
        );
      })}

      {/* Appointments */}
      {appts.map((a) => {
        const start = new Date(a.start);
        const startMins = start.getHours() * 60 + start.getMinutes();
        const isResizingThis = resizing?.kind === "appt" && resizing.id === a.id;
        const effectiveStartMin = isResizingThis ? resizing.previewStartMin : startMins;
        const effectiveDuration = isResizingThis ? resizing.previewDurationMin : a.durationMin;
        const offsetMin = effectiveStartMin - HOUR_START * 60;
        if (offsetMin + effectiveDuration <= 0) return null;
        const top = Math.max(0, (offsetMin / 60) * HOUR_PX);
        const height = (effectiveDuration / 60) * HOUR_PX - 2;
        const effectiveStart = startFromMinutes(effectiveStartMin);
        const end = addMinutes(effectiveStart, effectiveDuration);
        const { lane, laneCount } = laneFor("appt", a.id);
        const laneStyle = computeLaneStyle(lane, laneCount);
        return (
          <ContextMenu key={a.id}>
            <ContextMenuTrigger asChild>
              <div
                draggable={!resizing}
                onDragStart={(e) => {
                  e.dataTransfer.setData("text/plain", JSON.stringify({ kind: "appt", id: a.id, start: a.start }));
                }}
                onClick={() => handleBlockClick(() => onSelectAppt(a))}
                role="button"
                tabIndex={0}
                className={`group absolute z-[6] cursor-grab overflow-visible rounded-md border border-l-[3px] px-1.5 py-1 text-left shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition-colors hover:z-20 focus:outline-none focus:ring-2 focus:ring-ring active:cursor-grabbing ${
                  a.status === "cancelada"
                    ? "border-border border-l-muted-foreground/40 bg-background opacity-55"
                    : a.status === "no_show"
                      ? "border-[#f3c5c0] border-l-[#b42318] bg-[#fdecea]"
                      : "border-border border-l-primary bg-background hover:bg-muted/40"
                }`}
                style={{
                  top,
                  height: Math.max(18, height),
                  left: laneStyle.left,
                  width: laneStyle.width,
                  zIndex: 6 + lane,
                }}
                aria-label={`Cita de ${a.patientName} ${format(effectiveStart, "HH:mm")}–${format(end, "HH:mm")}, ${APPOINTMENT_STATUS_LABELS[a.status]}`}
              >
                <ResizeHandle
                  position="top"
                  onStart={() => beginResize("appt", a.id, "top", startMins, a.durationMin)}
                />
                {compact && a.status === "completada" && (
                  <Check className="absolute right-1 top-1 z-10 h-3 w-3 text-green-700" strokeWidth={3} aria-hidden />
                )}
                {compact ? (
                  <div className="overflow-hidden h-full">
                    <p className={`truncate text-[11px] leading-tight tabular-nums ${a.status === "no_show" ? "text-[#b42318]" : "text-muted-foreground"} ${a.status === "cancelada" ? "line-through" : ""}`}>
                      {format(effectiveStart, "HH:mm")}–{format(end, "HH:mm")}
                    </p>
                    <p className={`truncate text-xs font-semibold leading-tight ${a.status === "cancelada" ? "line-through" : ""}`}>
                      {a.patientName}
                    </p>
                  </div>
                ) : (
                  // Vista día (más ancha): nombre grande + estado, y debajo
                  // hora · tipo · terapeuta; a la derecha la dirección. Todo en
                  // dos líneas para que quepa en una cita de 45 min sin cortarse.
                  <div className="overflow-hidden h-full flex items-start gap-3 px-1">
                    <div className="min-w-0 flex-1">
                      <p className={`text-sm font-semibold leading-snug truncate flex items-center gap-2 ${a.status === "cancelada" ? "line-through" : ""}`}>
                        {a.patientName}
                        {a.status !== "programada" && (
                          <span className={`no-underline text-[11px] font-medium ${
                            a.status === "completada" ? "text-green-700" : a.status === "no_show" ? "text-[#b42318]" : "text-muted-foreground"
                          }`}>
                            {a.status === "completada" ? "Asistió" : APPOINTMENT_STATUS_LABELS[a.status]}
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-muted-foreground leading-snug truncate">
                        {format(effectiveStart, "HH:mm")}–{format(end, "HH:mm")} · {a.type} · {a.therapistName}
                      </p>
                    </div>
                    {a.patientAddress && laneCount === 1 && (
                      <p className="hidden md:flex items-center gap-1 text-xs text-muted-foreground truncate max-w-[40%] pt-0.5">
                        <MapPin className="w-3 h-3 shrink-0" />
                        <span className="truncate">{a.patientAddress}</span>
                      </p>
                    )}
                  </div>
                )}
                <ResizeHandle
                  position="bottom"
                  onStart={() => beginResize("appt", a.id, "bottom", startMins, a.durationMin)}
                />
              </div>
            </ContextMenuTrigger>
            <ContextMenuContent>
              <ContextMenuItem onClick={() => onDuplicateAppt(a)}>
                <Copy className="w-4 h-4 mr-2" /> Duplicar cita
              </ContextMenuItem>
              <ContextMenuItem onClick={() => onSelectAppt(a)}>
                <Pencil className="w-4 h-4 mr-2" /> Editar cita
              </ContextMenuItem>
            </ContextMenuContent>
          </ContextMenu>
        );
      })}
    </div>
  );
}

// ─── Appointment detail dialog ────────────────────────────────────────────────

function AppointmentDetailDialog({
  appt,
  onClose,
}: {
  appt: AppointmentDTO | null;
  onClose: () => void;
}) {
  if (!appt) return null;
  // Keying on appt.id resets internal state (isEditing) automatically
  // whenever a different appointment is selected, without needing an
  // effect to manually reset it.
  return <AppointmentDetailDialogInner key={appt.id} appt={appt} onClose={onClose} />;
}

function AppointmentDetailDialogInner({
  appt,
  onClose,
}: {
  appt: AppointmentDTO;
  onClose: () => void;
}) {
  const del = useDeleteAppointment();
  const updateStatus = useUpdateAppointmentStatus();
  const { selectPatient, navigate } = useNav();
  const [isEditing, setIsEditing] = useState(false);

  async function handleStatusChange(status: AppointmentStatus) {
    try {
      await updateStatus.mutateAsync({ id: appt.id, status });
      toast({ title: "Estado actualizado" });
    } catch {
      toast({ title: "Error al actualizar el estado", variant: "destructive" });
    }
  }

  async function handleDelete() {
    const ok = confirm("¿Seguro que quieres eliminar esta cita? Esta acción no se puede deshacer.");
    if (!ok) return;
    try {
      await del.mutateAsync(appt.id);
      toast({ title: "Cita eliminada" });
      onClose();
    } catch {
      toast({ title: "Error al eliminar", variant: "destructive" });
    }
  }

  if (isEditing) {
    return (
      <AppointmentFormDialog
        mode="edit"
        appt={appt}
        open
        onOpenChange={(o) => {
          if (!o) {
            setIsEditing(false);
            onClose();
          }
        }}
        onCancelEdit={() => setIsEditing(false)}
      />
    );
  }

  const start = new Date(appt.start);
  const end = addMinutes(start, appt.durationMin);

  return (
    <Dialog open={!!appt} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-3">
            <Avatar name={appt.patientName} color={appt.patientColor} size={36} />
            <div>
              <div className="text-base">{appt.patientName}</div>
              <div className="text-xs text-muted-foreground font-normal">{appt.type}</div>
            </div>
          </DialogTitle>
          <DialogDescription className="sr-only">
            Detalle de la cita de {appt.patientName}
          </DialogDescription>
        </DialogHeader>

        {/* Asistencia con un solo clic (antes era un desplegable) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          {STATUS_BUTTONS.map((b) => {
            const active = appt.status === b.status;
            return (
              <button
                key={b.status}
                type="button"
                disabled={updateStatus.isPending}
                onClick={() => { if (!active) handleStatusChange(b.status); }}
                className={`rounded-md border px-2 py-2 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60 ${
                  active ? b.activeClass : "bg-background hover:bg-muted text-muted-foreground"
                }`}
                aria-pressed={active}
              >
                <b.icon className="w-3.5 h-3.5" />
                {b.label}
              </button>
            );
          })}
        </div>

        <div className="space-y-3 text-sm">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-muted-foreground" />
            <span>
              {format(start, "EEEE d 'de' MMMM", { locale: es })} ·{" "}
              {format(start, "HH:mm")}–{format(end, "HH:mm")} ({appt.durationMin} min)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground">Profesional:</span>
            <span className="font-medium">{appt.therapistName}</span>
          </div>
          {appt.patientAddress && (
            <div className="flex items-start gap-2">
              <MapPin className="w-4 h-4 text-muted-foreground mt-0.5" />
              <span>{appt.patientAddress}</span>
            </div>
          )}
          {appt.notes && (
            <div className="rounded-md bg-muted/50 p-3 text-sm">
              <p className="text-xs text-muted-foreground mb-1">Notas</p>
              {appt.notes}
            </div>
          )}
        </div>

        <DialogFooter className="flex-row justify-between sm:justify-between gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              selectPatient(appt.patientId);
              navigate("patient-detail");
            }}
          >
            Ver ficha
          </Button>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setIsEditing(true)}>
              <Pencil className="w-4 h-4 mr-1" /> Editar
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={handleDelete}
              disabled={del.isPending}
            >
              Eliminar
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Reservation detail dialog ───────────────────────────────────────────────

function ReservationDetailDialog({
  reservation,
  onClose,
}: {
  reservation: SlotReservationDTO | null;
  onClose: () => void;
}) {
  if (!reservation) return null;
  // Keying on reservation.id resets internal state (isEditing) automatically
  // whenever a different reservation is selected.
  return (
    <ReservationDetailDialogInner key={reservation.id} reservation={reservation} onClose={onClose} />
  );
}

function ReservationDetailDialogInner({
  reservation,
  onClose,
}: {
  reservation: SlotReservationDTO;
  onClose: () => void;
}) {
  const del = useDeleteReservation();
  const [isEditing, setIsEditing] = useState(false);

  async function handleDelete() {
    const ok = confirm("¿Seguro que quieres eliminar esta reserva? Esta acción no se puede deshacer.");
    if (!ok) return;
    try {
      await del.mutateAsync(reservation.id);
      toast({ title: "Reserva eliminada" });
      onClose();
    } catch {
      toast({ title: "Error al eliminar", variant: "destructive" });
    }
  }

  if (isEditing) {
    return (
      <ReservationFormDialog
        mode="edit"
        reservation={reservation}
        open
        onOpenChange={(o) => {
          if (!o) {
            setIsEditing(false);
            onClose();
          }
        }}
        onCancelEdit={() => setIsEditing(false)}
      />
    );
  }

  const start = new Date(reservation.start);
  const end = addMinutes(start, reservation.durationMin);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-muted-foreground" />
            {reservation.title}
          </DialogTitle>
          <DialogDescription className="sr-only">
            Detalle de la reserva de espacio &quot;{reservation.title}&quot;
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 text-sm">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-muted-foreground" />
            <span>
              {format(start, "EEEE d 'de' MMMM", { locale: es })} ·{" "}
              {format(start, "HH:mm")}–{format(end, "HH:mm")} ({reservation.durationMin} min)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground">Profesional:</span>
            <span className="font-medium">{reservation.therapistName}</span>
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" size="sm" onClick={() => setIsEditing(true)}>
            <Pencil className="w-4 h-4 mr-1" /> Editar
          </Button>
          <Button variant="destructive" size="sm" onClick={handleDelete} disabled={del.isPending}>
            Eliminar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Appointment form dialog (create & edit) ─────────────────────────────────

function AppointmentFormDialog({
  mode,
  appt,
  open,
  onOpenChange,
  preset,
  onCancelEdit,
}: {
  mode: "create" | "edit";
  appt?: AppointmentDTO;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  preset?: { date: string; time: string };
  onCancelEdit?: () => void;
}) {
  const create = useCreateAppointment();
  const update = useUpdateAppointment();
  const { data: patients } = usePatients();
  const { data: me } = useMe();
  const isAdmin = me?.userRole === "admin";
  const { data: professionals } = useProfessionals();
  const { activeResource } = useCenter();

  // Profesional de la cita: por defecto la persona que ha iniciado sesión,
  // sin tener que elegirla. Solo se muestra el desplegable si se pulsa
  // "Cambiar" (o si es la cuenta de administración, que no tiene agenda propia).
  const myTherapistId = isAdmin ? "" : (me?.id ?? "");
  const [pickTherapist, setPickTherapist] = useState(false);

  // Duración por defecto según el centro (Domicilio 60 min, Asociación EM 45 min).
  const centerDefaultMin = getResourceConfig(activeResource ?? "")?.defaultDurationMin ?? 45;
  const defaultEnd = (time: string) => addMinutesToTimeStr(time, centerDefaultMin);

  // ── Recurrence (create mode only) ──
  const [recur, setRecur] = useState(false);
  const [recurDays, setRecurDays] = useState<number[]>([]);  // 0=Dom…6=Sáb
  const [recurUntil, setRecurUntil] = useState("");

  useEffect(() => {
    if (!open) { setRecur(false); setRecurDays([]); setRecurUntil(""); setPickTherapist(false); }
  }, [open]);

  const schema = mode === "edit" ? appointmentUpdateSchema : appointmentCreateSchema;

  const {
    register,
    handleSubmit,
    control,
    reset,
    watch,
    setValue,
    formState: { errors, isDirty },
  } = useForm<
    z.input<typeof appointmentCreateSchema> | z.input<typeof appointmentUpdateSchema>,
    any,
    AppointmentCreateInput | AppointmentUpdateInput
  >({
    resolver: zodResolver(schema as any),
    defaultValues:
      mode === "edit" && appt
        ? {
            patientId: appt.patientId,
            therapistId: appt.therapistId,
            date: format(new Date(appt.start), "yyyy-MM-dd"),
            time: format(new Date(appt.start), "HH:mm"),
            endTime: format(addMinutes(new Date(appt.start), appt.durationMin), "HH:mm"),
            type: appt.type,
            notes: appt.notes ?? "",
          }
        : {
            patientId: "",
            therapistId: myTherapistId,
            date: preset?.date ?? format(new Date(), "yyyy-MM-dd"),
            time: preset?.time ?? "10:00",
            endTime: defaultEnd(preset?.time ?? "10:00"),
            type: "Sesión",
            notes: "",
          },
  });
  useUnsavedChanges(open && isDirty);

  // Sync defaults whenever the dialog opens (new preset, or a different
  // appointment being edited).
  useEffect(() => {
    if (!open) return;
    if (mode === "edit" && appt) {
      reset({
        patientId: appt.patientId,
        therapistId: appt.therapistId,
        date: format(new Date(appt.start), "yyyy-MM-dd"),
        time: format(new Date(appt.start), "HH:mm"),
        endTime: format(addMinutes(new Date(appt.start), appt.durationMin), "HH:mm"),
        type: appt.type,
        notes: appt.notes ?? "",
      });
    } else if (mode === "create") {
      reset({
        patientId: "",
        therapistId: myTherapistId,
        date: preset?.date ?? format(new Date(), "yyyy-MM-dd"),
        time: preset?.time ?? "10:00",
        endTime: defaultEnd(preset?.time ?? "10:00"),
        type: "Sesión",
        notes: "",
      });
    }
  }, [open, mode, appt?.id, preset?.date, preset?.time, myTherapistId, centerDefaultMin]);

  const watchedStartTime = watch("time");
  const watchedEndTime = watch("endTime");
  const computedDuration = computeDurationLabel(watchedStartTime, watchedEndTime);
  const watchedTherapistId = watch("therapistId");
  const therapistName =
    (professionals ?? []).find((p) => p.id === watchedTherapistId)?.name ??
    (watchedTherapistId && watchedTherapistId === me?.id ? me?.name : undefined);
  const showTherapistSelect = isAdmin || pickTherapist || !watchedTherapistId;

  // Duración actual en minutos (para conservarla al cambiar la hora de inicio).
  function currentDurationMin(): number {
    const [sh, sm] = (watchedStartTime ?? "").split(":").map(Number);
    const [eh, em] = (watchedEndTime ?? "").split(":").map(Number);
    const d = eh * 60 + em - (sh * 60 + sm);
    return Number.isFinite(d) && d > 0 ? d : centerDefaultMin;
  }

  async function onSubmit(values: AppointmentCreateInput | AppointmentUpdateInput) {
    try {
      if (mode === "edit" && appt) {
        await update.mutateAsync({ id: appt.id, data: values as AppointmentUpdateInput });
        toast({ title: "Cita actualizada" });
      } else {
        const base = values as AppointmentCreateInput;

        if (recur && recurDays.length > 0 && recurUntil) {
          // Generate all dates matching selected weekdays up to recurUntil
          const until = new Date(recurUntil + "T23:59:59");
          const dates: string[] = [];
          const cursor = new Date(base.date + "T00:00:00");
          while (cursor <= until) {
            if (recurDays.includes(cursor.getDay())) {
              dates.push(format(cursor, "yyyy-MM-dd"));
            }
            cursor.setDate(cursor.getDate() + 1);
          }
          if (dates.length === 0) {
            toast({ title: "Sin fechas válidas", description: "Revisa los días y la fecha límite.", variant: "destructive" });
            return;
          }
          // Create all appointments sequentially
          let created = 0;
          for (const date of dates) {
            await create.mutateAsync({ ...base, date });
            created++;
          }
          toast({ title: `${created} citas creadas`, description: `Desde ${dates[0]} hasta ${dates[dates.length - 1]}` });
        } else {
          const created = await create.mutateAsync(base);
          toast({ title: "Cita creada", description: created.patientName });
        }
      }
      onOpenChange(false);
    } catch {
      toast({ title: mode === "edit" ? "Error al actualizar la cita" : "Error al crear cita", variant: "destructive" });
    }
  }

  const isPending = create.isPending || update.isPending;

  return (
    <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(o) : confirmLeave(() => onOpenChange(false)))}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{mode === "edit" ? "Editar cita" : "Nueva cita"}</DialogTitle>
          <DialogDescription>
            {mode === "edit" ? "Corrige los datos de la cita." : "Programa una nueva sesión o valoración."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Field label="Usuario/a" error={errors.patientId?.message} required>
            <Controller
              control={control}
              name="patientId"
              render={({ field }) => {
                const selectedPatient = (patients ?? []).find((p) => p.id === field.value);
                return (
                  <div className="flex items-center gap-2">
                    <Select
                      value={field.value}
                      onValueChange={(v) => {
                        field.onChange(v);
                        // Al elegir usuario/a en una cita nueva, ajustar la
                        // hora de fin a la duración habitual de su centro.
                        if (mode === "create") {
                          const res = (patients ?? []).find((p) => p.id === v)?.resource;
                          const min = getResourceConfig(res ?? "")?.defaultDurationMin;
                          if (min && watchedStartTime) setValue("endTime", addMinutesToTimeStr(watchedStartTime, min));
                        }
                      }}
                    >
                      <SelectTrigger aria-label="Usuario/a" className="flex-1">
                        <SelectValue placeholder="Selecciona usuario/a" />
                      </SelectTrigger>
                      <SelectContent>
                        {(patients ?? []).map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.fullName}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {selectedPatient?.resource && (
                      <ResourceBadge resource={selectedPatient.resource} className="shrink-0 py-0 text-[11px]" />
                    )}
                  </div>
                );
              }}
            />
          </Field>

          {showTherapistSelect ? (
            <Field label="Profesional" error={errors.therapistId?.message} required>
              <Controller
                control={control}
                name="therapistId"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger aria-label="Profesional">
                      <SelectValue placeholder="Selecciona profesional" />
                    </SelectTrigger>
                    <SelectContent>
                      {(professionals ?? []).filter((p) => p.isActive).map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
          ) : (
            <p className="flex items-center gap-2 border-y py-2 text-[13px] text-muted-foreground">
              Profesional:
              <span className="font-medium text-foreground">{therapistName ?? "—"}</span>
              <button type="button" onClick={() => setPickTherapist(true)} className="ml-auto text-primary hover:underline">
                Cambiar
              </button>
            </p>
          )}

          <div className="grid grid-cols-2 gap-3">
            <Field label="Fecha" error={errors.date?.message} required>
              <Input type="date" {...register("date")} />
            </Field>
            <Field label="Tipo" error={errors.type?.message} required>
              <Controller
                control={control}
                name="type"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger aria-label="Tipo de cita">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {APPOINTMENT_TYPES.map((t) => (
                        <SelectItem key={t} value={t}>
                          {t}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
          </div>

          <div className="grid grid-cols-3 gap-1.5 items-end">
            <Field label="Hora inicio" error={errors.time?.message} required>
              <Controller
                control={control}
                name="time"
                render={({ field }) => (
                  <TimeSelect
                    value={field.value}
                    onChange={(v) => {
                      // Mover la hora de inicio conserva la duración de la cita.
                      const dur = currentDurationMin();
                      field.onChange(v);
                      setValue("endTime", addMinutesToTimeStr(v, dur));
                    }}
                    ariaLabel="Hora inicio"
                  />
                )}
              />
            </Field>
            <Field label="Hora fin" error={errors.endTime?.message} required>
              <Controller
                control={control}
                name="endTime"
                render={({ field }) => (
                  <TimeSelect value={field.value} onChange={field.onChange} ariaLabel="Hora fin" />
                )}
              />
            </Field>
            <Field label="Duración">
              <span className="flex h-9 items-center justify-center rounded-md bg-muted/40 px-2 text-sm text-muted-foreground whitespace-nowrap">
                {computedDuration ?? "—"}
              </span>
            </Field>
          </div>

          <Field label="Notas" error={errors.notes?.message}>
            <Textarea rows={2} {...register("notes")} placeholder="Opcional" />
          </Field>

          {/* ── Recurrence (create only) ── */}
          {mode === "create" && (
            <div className="border rounded-lg p-3 space-y-3 bg-muted/30">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={recur}
                  onChange={(e) => setRecur(e.target.checked)}
                  className="rounded"
                />
                <span className="text-sm font-medium">Repetir cita</span>
              </label>

              {recur && (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <p className="text-xs text-muted-foreground">Días de la semana</p>
                    <div className="flex gap-1.5 flex-wrap">
                      {[
                        { label: "L", day: 1 }, { label: "M", day: 2 }, { label: "X", day: 3 },
                        { label: "J", day: 4 }, { label: "V", day: 5 }, { label: "S", day: 6 }, { label: "D", day: 0 },
                      ].map(({ label, day }) => {
                        const active = recurDays.includes(day);
                        return (
                          <button
                            key={day}
                            type="button"
                            onClick={() => setRecurDays(active ? recurDays.filter((d) => d !== day) : [...recurDays, day])}
                            className={`w-8 h-8 rounded-full text-xs font-medium border transition-colors ${active ? "bg-primary text-primary-foreground border-primary" : "bg-background text-muted-foreground border-border hover:border-primary/50"}`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <p className="text-xs text-muted-foreground">Repetir hasta</p>
                    <Input
                      type="date"
                      value={recurUntil}
                      onChange={(e) => setRecurUntil(e.target.value)}
                      className="h-8 text-sm"
                    />
                  </div>
                  {recurDays.length > 0 && recurUntil && (() => {
                    const until = new Date(recurUntil + "T23:59:59");
                    const startDate = new Date((watch("date") || format(new Date(), "yyyy-MM-dd")) + "T00:00:00");
                    let count = 0;
                    const cur = new Date(startDate);
                    while (cur <= until && count < 500) {
                      if (recurDays.includes(cur.getDay())) count++;
                      cur.setDate(cur.getDate() + 1);
                    }
                    return count > 0 ? (
                      <p className="text-xs text-primary font-medium">Se crearán {count} citas</p>
                    ) : (
                      <p className="text-xs text-muted-foreground">Sin fechas en el rango seleccionado</p>
                    );
                  })()}
                </div>
              )}
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => confirmLeave(() => (mode === "edit" ? onCancelEdit?.() : onOpenChange(false)))}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? "Guardando…" : mode === "edit" ? "Guardar cambios" : "Crear cita"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ─── Reservation form dialog (create & edit — title + time range) ───────────

function ReservationFormDialog({
  mode,
  reservation,
  open,
  onOpenChange,
  preset,
  onCancelEdit,
}: {
  mode: "create" | "edit";
  reservation?: SlotReservationDTO;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  preset?: { date: string; time: string };
  onCancelEdit?: () => void;
}) {
  const create = useCreateReservation();
  const update = useUpdateReservation();
  const { data: me } = useMe();
  const isAdmin = me?.userRole === "admin";
  const { data: professionals } = useProfessionals();
  const { data: categories } = useReservationCategories();

  // ── Recurrence (create mode only) ──
  const [recur, setRecur] = useState(false);
  const [recurDays, setRecurDays] = useState<number[]>([]);
  const [recurUntil, setRecurUntil] = useState("");

  useEffect(() => {
    if (!open) { setRecur(false); setRecurDays([]); setRecurUntil(""); }
  }, [open]);

  const schema = mode === "edit" ? slotReservationUpdateSchema : slotReservationCreateSchema;

  const {
    register,
    handleSubmit,
    control,
    reset,
    watch,
    setValue,
    formState: { errors, isDirty },
  } = useForm<
    z.input<typeof slotReservationCreateSchema> | z.input<typeof slotReservationUpdateSchema>,
    any,
    SlotReservationCreateInput | SlotReservationUpdateInput
  >({
    resolver: zodResolver(schema as any),
    defaultValues:
      mode === "edit" && reservation
        ? {
            therapistId: reservation.therapistId,
            categoryId: reservation.categoryId ?? undefined,
            title: reservation.title,
            date: format(new Date(reservation.start), "yyyy-MM-dd"),
            time: format(new Date(reservation.start), "HH:mm"),
            endTime: format(addMinutes(new Date(reservation.start), reservation.durationMin), "HH:mm"),
          }
        : {
            therapistId: "",
            categoryId: undefined,
            title: "",
            date: preset?.date ?? format(new Date(), "yyyy-MM-dd"),
            time: preset?.time ?? "10:00",
            endTime: addMinutesToTimeStr(preset?.time ?? "10:00", 60),
          },
  });
  useUnsavedChanges(open && isDirty);

  useEffect(() => {
    if (!open) return;
    if (mode === "edit" && reservation) {
      reset({
        therapistId: reservation.therapistId,
        categoryId: reservation.categoryId ?? undefined,
        title: reservation.title,
        date: format(new Date(reservation.start), "yyyy-MM-dd"),
        time: format(new Date(reservation.start), "HH:mm"),
        endTime: format(addMinutes(new Date(reservation.start), reservation.durationMin), "HH:mm"),
      });
    } else if (mode === "create") {
      reset({
        therapistId: me?.id ?? "",
        categoryId: undefined,
        title: "",
        date: preset?.date ?? format(new Date(), "yyyy-MM-dd"),
        time: preset?.time ?? "10:00",
        endTime: addMinutesToTimeStr(preset?.time ?? "10:00", 60),
      });
    }
  }, [open, mode, reservation?.id, preset?.date, preset?.time, me?.id]);

  const watchedStartTime = watch("time");
  const watchedEndTime = watch("endTime");
  const computedDuration = computeDurationLabel(watchedStartTime, watchedEndTime);
  const watchedCategoryId = watch("categoryId");

  async function onSubmit(values: SlotReservationCreateInput | SlotReservationUpdateInput) {
    try {
      if (mode === "edit" && reservation) {
        await update.mutateAsync({ id: reservation.id, data: values as SlotReservationUpdateInput });
        toast({ title: "Reserva actualizada" });
      } else {
        const base = values as SlotReservationCreateInput;
        if (recur && recurDays.length > 0 && recurUntil) {
          const until = new Date(recurUntil + "T23:59:59");
          const dates: string[] = [];
          const cursor = new Date(base.date + "T00:00:00");
          while (cursor <= until) {
            if (recurDays.includes(cursor.getDay())) dates.push(format(cursor, "yyyy-MM-dd"));
            cursor.setDate(cursor.getDate() + 1);
          }
          if (dates.length === 0) {
            toast({ title: "Sin fechas válidas", description: "Revisa los días y la fecha límite.", variant: "destructive" });
            return;
          }
          for (const date of dates) await create.mutateAsync({ ...base, date });
          toast({ title: `${dates.length} reservas creadas`, description: `Desde ${dates[0]} hasta ${dates[dates.length - 1]}` });
        } else {
          await create.mutateAsync(base);
          toast({ title: "Reserva creada" });
        }
      }
      onOpenChange(false);
    } catch {
      toast({ title: mode === "edit" ? "Error al actualizar la reserva" : "Error al crear la reserva", variant: "destructive" });
    }
  }

  const isPending = create.isPending || update.isPending;

  return (
    <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(o) : confirmLeave(() => onOpenChange(false)))}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-muted-foreground" />
            {mode === "edit" ? "Editar reserva de espacio" : "Reserva de espacio"}
          </DialogTitle>
          <DialogDescription>
            {mode === "edit"
              ? "Corrige los datos de la reserva."
              : "Bloquea un rato para que no se pueda confundir con una cita disponible."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Field label="Título" error={errors.title?.message} required>
            <Input placeholder="p. ej. Roco, Formación, Reunión de equipo…" {...register("title")} />
          </Field>

          {isAdmin ? (
            <Field label="Profesional" error={errors.therapistId?.message} required>
              <Controller
                control={control}
                name="therapistId"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger><SelectValue placeholder="Selecciona profesional" /></SelectTrigger>
                    <SelectContent>
                      {(professionals ?? []).filter((p) => p.isActive).map((p) => (
                        <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
          ) : (
            <input type="hidden" {...register("therapistId")} value={me?.id ?? ""} />
          )}

          <Field label="Categoría" error={(errors as any).categoryId?.message}>
            <CategoryPicker
              categories={categories ?? []}
              value={watchedCategoryId}
              onChange={(id) => setValue("categoryId", id, { shouldDirty: true })}
            />
          </Field>

          <Field label="Fecha" error={errors.date?.message} required>
            <Input type="date" {...register("date")} />
          </Field>

          <div className="grid grid-cols-3 gap-1.5 items-end">
            <Field label="Hora inicio" error={errors.time?.message} required>
              <Controller
                control={control}
                name="time"
                render={({ field }) => (
                  <TimeSelect
                    value={field.value}
                    onChange={(v) => {
                      field.onChange(v);
                      setValue("endTime", addMinutesToTimeStr(v, 60));
                    }}
                    ariaLabel="Hora inicio"
                  />
                )}
              />
            </Field>
            <Field label="Hora fin" error={errors.endTime?.message} required>
              <Controller
                control={control}
                name="endTime"
                render={({ field }) => (
                  <TimeSelect value={field.value} onChange={field.onChange} ariaLabel="Hora fin" />
                )}
              />
            </Field>
            <Field label="Duración">
              <span className="flex h-9 items-center justify-center rounded-md bg-muted/40 px-2 text-sm text-muted-foreground whitespace-nowrap">
                {computedDuration ?? "—"}
              </span>
            </Field>
          </div>

          {/* ── Recurrence (create only) ── */}
          {mode === "create" && (
            <div className="border rounded-lg p-3 space-y-3 bg-muted/30">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={recur} onChange={(e) => setRecur(e.target.checked)} className="rounded" />
                <span className="text-sm font-medium">Repetir reserva</span>
              </label>
              {recur && (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <p className="text-xs text-muted-foreground">Días de la semana</p>
                    <div className="flex gap-1.5 flex-wrap">
                      {[{ label: "L", day: 1 }, { label: "M", day: 2 }, { label: "X", day: 3 },
                        { label: "J", day: 4 }, { label: "V", day: 5 }, { label: "S", day: 6 }, { label: "D", day: 0 }
                      ].map(({ label, day }) => {
                        const active = recurDays.includes(day);
                        return (
                          <button key={day} type="button"
                            onClick={() => setRecurDays(active ? recurDays.filter((d) => d !== day) : [...recurDays, day])}
                            className={`w-8 h-8 rounded-full text-xs font-medium border transition-colors ${active ? "bg-primary text-primary-foreground border-primary" : "bg-background text-muted-foreground border-border hover:border-primary/50"}`}>
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <p className="text-xs text-muted-foreground">Repetir hasta</p>
                    <Input type="date" value={recurUntil} onChange={(e) => setRecurUntil(e.target.value)} className="h-8 text-sm" />
                  </div>
                  {recurDays.length > 0 && recurUntil && (() => {
                    const until = new Date(recurUntil + "T23:59:59");
                    const startDate = new Date((watch("date") || format(new Date(), "yyyy-MM-dd")) + "T00:00:00");
                    let count = 0;
                    const cur = new Date(startDate);
                    while (cur <= until && count < 500) { if (recurDays.includes(cur.getDay())) count++; cur.setDate(cur.getDate() + 1); }
                    return count > 0
                      ? <p className="text-xs text-primary font-medium">Se crearán {count} reservas</p>
                      : <p className="text-xs text-muted-foreground">Sin fechas en el rango seleccionado</p>;
                  })()}
                </div>
              )}
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => confirmLeave(() => (mode === "edit" ? onCancelEdit?.() : onOpenChange(false)))}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? "Guardando…" : mode === "edit" ? "Guardar cambios" : "Crear reserva"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ─── Category picker: pick an existing personal category, or create/edit/
// delete one inline without leaving the reservation form ───────────────────

const CATEGORY_COLOR_PALETTE = [
  "#a8c5b3", // sage
  "#b8a9d9", // lavender
  "#e8b896", // peach
  "#9fc5d9", // sky
  "#d9a9b8", // rose
  "#c9c08f", // sand
  "#a9c9c0", // mint
  "#d9c2a9", // tan
];

function CategoryPicker({
  categories,
  value,
  onChange,
}: {
  categories: ReservationCategoryDTO[];
  value: string | undefined;
  onChange: (id: string | undefined) => void;
}) {
  const createCategory = useCreateReservationCategory();
  const updateCategory = useUpdateReservationCategory();
  const deleteCategory = useDeleteReservationCategory();
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [draftColor, setDraftColor] = useState(CATEGORY_COLOR_PALETTE[0]);

  function startCreate() {
    setCreating(true);
    setEditingId(null);
    setDraftName("");
    setDraftColor(CATEGORY_COLOR_PALETTE[0]);
  }

  function startEdit(cat: ReservationCategoryDTO) {
    setEditingId(cat.id);
    setCreating(false);
    setDraftName(cat.name);
    setDraftColor(cat.color);
  }

  async function saveDraft() {
    const name = draftName.trim();
    if (!name) return;
    try {
      if (editingId) {
        await updateCategory.mutateAsync({ id: editingId, data: { name, color: draftColor } });
      } else {
        const created = await createCategory.mutateAsync({ name, color: draftColor });
        onChange(created.id);
      }
      setCreating(false);
      setEditingId(null);
    } catch {
      toast({ title: "Error al guardar la categoría", variant: "destructive" });
    }
  }

  async function removeCategory(id: string) {
    const ok = confirm("¿Eliminar esta categoría? Las reservas que la usan se quedarán sin categoría.");
    if (!ok) return;
    try {
      await deleteCategory.mutateAsync(id);
      if (value === id) onChange(undefined);
    } catch {
      toast({ title: "Error al eliminar la categoría", variant: "destructive" });
    }
  }

  const isEditorOpen = creating || editingId !== null;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => onChange(undefined)}
          className={`px-2.5 py-1 rounded-full text-xs border transition-colors ${
            !value ? "border-foreground/40 bg-muted" : "border-border text-muted-foreground hover:bg-muted/50"
          }`}
        >
          Sin categoría
        </button>
        {categories.map((cat) => (
          <div key={cat.id} className="group relative">
            <button
              type="button"
              onClick={() => onChange(cat.id)}
              className={`flex items-center gap-1.5 pl-2 pr-2.5 py-1 rounded-full text-xs border transition-colors ${
                value === cat.id ? "border-foreground/40" : "border-border hover:bg-muted/50"
              }`}
              style={{ backgroundColor: value === cat.id ? `${cat.color}33` : undefined }}
            >
              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: cat.color }} />
              {cat.name}
            </button>
            <button
              type="button"
              onClick={() => startEdit(cat)}
              className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-card border border-border opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center"
              aria-label={`Editar categoría ${cat.name}`}
            >
              <Pencil className="w-2.5 h-2.5" />
            </button>
          </div>
        ))}
        {!isEditorOpen && (
          <button
            type="button"
            onClick={startCreate}
            className="flex items-center gap-1 px-2.5 py-1 rounded-full text-xs border border-dashed border-border text-muted-foreground hover:bg-muted/50 transition-colors"
          >
            <Plus className="w-3 h-3" /> Nueva
          </button>
        )}
      </div>

      {isEditorOpen && (
        <div className="rounded-md border bg-muted/30 p-3 space-y-2.5">
          <Input
            placeholder="Nombre (p. ej. Trabajo, Personal, Vacaciones…)"
            value={draftName}
            onChange={(e) => setDraftName(e.target.value)}
            className="h-8 text-sm"
            autoFocus
          />
          <div className="flex items-center gap-1.5">
            {CATEGORY_COLOR_PALETTE.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setDraftColor(c)}
                className={`w-6 h-6 rounded-full transition-transform ${
                  draftColor === c ? "ring-2 ring-offset-1 ring-foreground/50 scale-110" : ""
                }`}
                style={{ backgroundColor: c }}
                aria-label={`Color ${c}`}
              />
            ))}
          </div>
          <div className="flex items-center justify-between gap-2 pt-1">
            {editingId && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-destructive hover:text-destructive h-7 px-2"
                onClick={() => removeCategory(editingId)}
              >
                <Trash2 className="w-3.5 h-3.5 mr-1" /> Eliminar
              </Button>
            )}
            <div className="flex gap-2 ml-auto">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7"
                onClick={() => {
                  setCreating(false);
                  setEditingId(null);
                }}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                size="sm"
                className="h-7"
                onClick={saveDraft}
                disabled={!draftName.trim() || createCategory.isPending || updateCategory.isPending}
              >
                Guardar
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Field({
  label,
  error,
  required,
  className,
  children,
}: {
  label: string;
  error?: string;
  required?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`space-y-1.5 ${className ?? ""}`}>
      <Label className="text-xs">
        {label} {required && <span className="text-destructive">*</span>}
      </Label>
      {children}
      {error && (
        <p className="text-xs text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
