"use client";

// Ventana flotante para registrar o corregir una incidencia.
// Casi todo se rellena pulsando: tipo (con icono), lugar, lesión, qué se ha
// hecho y estado. Solo "Qué ha pasado" se escribe.

import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useMe, usePatients } from "@/hooks/api";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { confirmLeave, useUnsavedChanges, sameData } from "@/store/unsaved";
import {
  INCIDENT_ACTIONS, INCIDENT_INJURY, INCIDENT_PLACES, INCIDENT_STATUS, INCIDENT_TYPES,
  type IncidentDTO, type IncidentInput,
} from "@/lib/incidents";
import { IncidentIcon } from "./incident-icon";
import { useDeleteIncident, useSaveIncident } from "./hooks";
import { Save, Trash2 } from "lucide-react";

const RED = "#b42318";

function errDetail(e: unknown): string {
  const body = (e as { body?: { detail?: string; error?: string } })?.body;
  return body?.detail || body?.error || (e instanceof Error ? e.message : "Error desconocido");
}

// "YYYY-MM-DDTHH:mm" en hora local, para el campo de fecha y hora.
function toLocalInput(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

type Form = {
  patientId: string;
  when: string;
  type: string;
  typeOther: string;
  responsible: string;
  place: string | null;
  description: string;
  injury: string | null;
  actions: string[];
  status: "abierta" | "cerrada";
};

function initialForm(incident?: IncidentDTO | null, patientId?: string, myName?: string): Form {
  return {
    patientId: incident?.patientId ?? patientId ?? "",
    when: toLocalInput(incident?.occurredAt),
    type: incident?.type ?? "",
    typeOther: incident?.typeOther ?? "",
    // Por defecto, quien la rellena; se puede cambiar (p. ej. una auxiliar).
    responsible: incident ? (incident.responsible ?? incident.authorName ?? "") : (myName ?? ""),
    place: incident?.place ?? null,
    description: incident?.description ?? "",
    injury: incident?.injury ?? null,
    actions: incident?.actions ?? [],
    status: incident?.status ?? INCIDENT_STATUS.open,
  };
}

function Choice({
  options, value, onChange, multi,
}: { options: readonly string[]; value: string | string[] | null; onChange: (v: string) => void; multi?: boolean }) {
  const selected = multi ? (value as string[]) : value ? [value as string] : [];
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const active = selected.includes(o);
        return (
          <button
            key={o}
            type="button"
            onClick={() => onChange(o)}
            aria-pressed={active}
            className={cn(
              "rounded-md px-3 py-1.5 text-[13px] transition-colors",
              active ? "border-2 border-[#56608a] bg-[#eef0f7] font-semibold" : "border bg-white hover:bg-muted/50",
            )}
          >
            {o}
          </button>
        );
      })}
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-2 border-t py-3 sm:grid-cols-[140px_1fr] sm:gap-4">
      <p className="pt-1.5 text-[13px] font-semibold">{label}</p>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function IncidentDialog({
  open, onOpenChange, patientId, patientLabel, incident,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  // Fijo cuando se abre desde la ficha; si no, se elige en el formulario.
  patientId?: string;
  patientLabel?: string;
  incident?: IncidentDTO | null;
}) {
  // El formulario se monta de nuevo cada vez que se abre (estado limpio).
  return (
    <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(true) : confirmLeave(() => onOpenChange(false)))}>
      {open && (
        <IncidentForm
          patientId={patientId}
          patientLabel={patientLabel}
          incident={incident}
          onClose={() => onOpenChange(false)}
        />
      )}
    </Dialog>
  );
}

function IncidentForm({
  patientId, patientLabel, incident, onClose,
}: { patientId?: string; patientLabel?: string; incident?: IncidentDTO | null; onClose: () => void }) {
  const { data: me } = useMe();
  const [initial] = useState<Form>(() => initialForm(incident, patientId, me?.name));
  const [form, setForm] = useState<Form>(initial);
  const set = (p: Partial<Form>) => setForm((f) => ({ ...f, ...p }));
  const isEdit = !!incident;
  const choosePatient = !patientId && !isEdit;
  const { data: patients } = usePatients();
  const save = useSaveIncident();
  const remove = useDeleteIncident();
  useUnsavedChanges(!sameData(form, initial));

  const canSave = !!form.patientId && !!form.type && !!form.when;

  async function handleSave() {
    if (!canSave) return;
    const data: IncidentInput = {
      patientId: form.patientId,
      occurredAt: new Date(form.when).toISOString(),
      type: form.type,
      typeOther: form.type === "Otra" ? form.typeOther.trim() || null : null,
      responsible: form.responsible.trim() || null,
      place: form.place,
      description: form.description,
      injury: form.injury,
      actions: form.actions,
      status: form.status,
    };
    try {
      await save.mutateAsync({ id: incident?.id, data });
      toast({ title: isEdit ? "Incidencia actualizada" : "Incidencia registrada" });
      onClose();
    } catch (e) {
      toast({ title: "No se pudo guardar la incidencia", description: errDetail(e), variant: "destructive" });
    }
  }

  async function handleDelete() {
    if (!incident || !window.confirm("¿Eliminar esta incidencia? No se puede deshacer.")) return;
    try {
      await remove.mutateAsync(incident.id);
      toast({ title: "Incidencia eliminada" });
      onClose();
    } catch (e) {
      toast({ title: "No se pudo eliminar", description: errDetail(e), variant: "destructive" });
    }
  }

  const name = patientLabel ?? incident?.patientName ?? patients?.find((p) => p.id === form.patientId)?.fullName;

  return (
    <DialogContent className="max-h-[90vh] min-w-0 overflow-y-auto sm:max-w-3xl">
      <DialogHeader>
        <DialogTitle>{isEdit ? "Incidencia" : "Registrar incidencia"}</DialogTitle>
        <DialogDescription>
          {name ?? "Elige a la persona y marca lo que ha pasado."}
          {isEdit && incident?.authorName ? ` · registrada en Nexo por ${incident.authorName}` : ""}
        </DialogDescription>
      </DialogHeader>

      <div>
        {choosePatient && (
          <Row label="Usuario/a">
            <Select value={form.patientId} onValueChange={(v) => set({ patientId: v })}>
              <SelectTrigger className="max-w-sm"><SelectValue placeholder="Elige a la persona" /></SelectTrigger>
              <SelectContent>
                {(patients ?? []).map((p) => <SelectItem key={p.id} value={p.id}>{p.fullName}</SelectItem>)}
              </SelectContent>
            </Select>
          </Row>
        )}
        <Row label="Tipo">
          <div className="flex flex-wrap gap-2">
            {INCIDENT_TYPES.map((t) => {
              const active = form.type === t;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => set({ type: t })}
                  aria-pressed={active}
                  className={cn(
                    "flex w-[104px] flex-col items-center gap-1.5 rounded-lg px-1 py-2.5 text-xs transition-colors",
                    active ? "border-2 bg-[#fdecea] font-semibold" : "border bg-white hover:bg-muted/50",
                  )}
                  style={{ borderColor: active ? RED : undefined }}
                >
                  <span style={{ color: RED }}><IncidentIcon type={t} className="h-6 w-6" /></span>
                  {t}
                </button>
              );
            })}
          </div>
          {form.type === "Otra" && (
            <Input
              autoFocus
              value={form.typeOther}
              onChange={(e) => set({ typeOther: e.target.value })}
              placeholder="¿Qué tipo de incidencia? (p. ej. pérdida de objeto, conflicto con un compañero…)"
              className="mt-2 h-9 max-w-lg"
            />
          )}
        </Row>
        <Row label="Cuándo">
          <Input type="datetime-local" value={form.when} onChange={(e) => set({ when: e.target.value })} className="h-9 w-56" />
        </Row>
        <Row label="Dónde">
          <Choice options={INCIDENT_PLACES} value={form.place} onChange={(v) => set({ place: form.place === v ? null : v })} />
        </Row>
        <Row label="Qué ha pasado">
          <Textarea
            value={form.description}
            onChange={(e) => set({ description: e.target.value })}
            rows={3}
            placeholder="Describe brevemente lo ocurrido…"
          />
        </Row>
        <Row label="¿Lesión?">
          <Choice options={INCIDENT_INJURY} value={form.injury} onChange={(v) => set({ injury: form.injury === v ? null : v })} />
        </Row>
        <Row label="Qué se ha hecho">
          <Choice
            multi
            options={INCIDENT_ACTIONS}
            value={form.actions}
            onChange={(v) => set({ actions: form.actions.includes(v) ? form.actions.filter((a) => a !== v) : [...form.actions, v] })}
          />
        </Row>
        <Row label="Responsable">
          <Input
            value={form.responsible}
            onChange={(e) => set({ responsible: e.target.value })}
            placeholder="Quién la rellena o se encarga"
            className="h-9 max-w-sm"
          />
        </Row>
        <Row label="Estado">
          <Choice
            options={["Por completar", "Cerrada"]}
            value={form.status === "cerrada" ? "Cerrada" : "Por completar"}
            onChange={(v) => set({ status: v === "Cerrada" ? "cerrada" : "abierta" })}
          />
        </Row>
      </div>

      <DialogFooter className="gap-2 border-t pt-4 sm:justify-between">
        {isEdit ? (
          <Button type="button" variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={handleDelete} disabled={remove.isPending}>
            <Trash2 className="mr-1 h-4 w-4" /> Eliminar
          </Button>
        ) : <span />}
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={() => confirmLeave(onClose)}>Cancelar</Button>
          <Button type="button" onClick={handleSave} disabled={!canSave || save.isPending}>
            <Save className="mr-1.5 h-4 w-4" /> {save.isPending ? "Guardando…" : "Guardar incidencia"}
          </Button>
        </div>
      </DialogFooter>
    </DialogContent>
  );
}
