"use client";

// En la ficha: pasar al/la usuario/a anterior o siguiente (mismo orden que el
// listado, por nombre) y buscador "Ir a usuario/a", sin volver al listado.

import { useMemo, useRef, useState } from "react";
import { usePatients } from "@/hooks/api";
import { useNav } from "@/store/nav";
import { cn } from "@/lib/utils";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";

export function PatientSwitcher() {
  const { data: patients } = usePatients();
  const { selectedPatientId, selectPatient, navigate } = useNav();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const sorted = useMemo(
    () => [...(patients ?? [])].sort((a, b) => a.fullName.localeCompare(b.fullName, "es")),
    [patients],
  );
  const idx = sorted.findIndex((p) => p.id === selectedPatientId);
  const prev = idx > 0 ? sorted[idx - 1] : null;
  const next = idx >= 0 && idx < sorted.length - 1 ? sorted[idx + 1] : null;

  const term = q.trim().toLowerCase();
  const matches = term ? sorted.filter((p) => p.fullName.toLowerCase().includes(term)).slice(0, 8) : [];

  function go(id: string) {
    setQ("");
    setOpen(false);
    inputRef.current?.blur();
    selectPatient(id);
    navigate("patient-detail");
  }

  if (sorted.length === 0) return null;

  return (
    <div className="hidden items-center gap-2 text-[13px] md:flex">
      <button
        type="button"
        disabled={!prev}
        onClick={() => prev && go(prev.id)}
        className="inline-flex max-w-[160px] items-center gap-0.5 truncate rounded-md px-1.5 py-1 text-primary hover:bg-muted disabled:pointer-events-none disabled:opacity-30"
        title={prev ? `Anterior: ${prev.fullName}` : undefined}
      >
        <ChevronLeft className="h-4 w-4 shrink-0" /><span className="truncate">{prev?.fullName ?? "Anterior"}</span>
      </button>
      <span className="text-border">|</span>
      <button
        type="button"
        disabled={!next}
        onClick={() => next && go(next.id)}
        className="inline-flex max-w-[160px] items-center gap-0.5 truncate rounded-md px-1.5 py-1 text-primary hover:bg-muted disabled:pointer-events-none disabled:opacity-30"
        title={next ? `Siguiente: ${next.fullName}` : undefined}
      >
        <span className="truncate">{next?.fullName ?? "Siguiente"}</span><ChevronRight className="h-4 w-4 shrink-0" />
      </button>
      <div className="relative ml-1">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
        <input
          ref={inputRef}
          value={q}
          onChange={(e) => { setQ(e.target.value); setOpen(true); setHighlight(0); }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setHighlight((h) => Math.min(h + 1, matches.length - 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setHighlight((h) => Math.max(h - 1, 0)); }
            if (e.key === "Enter" && matches[highlight]) go(matches[highlight].id);
            if (e.key === "Escape") { setQ(""); setOpen(false); }
          }}
          placeholder="Ir a usuario/a"
          aria-label="Ir a usuario/a"
          className="h-8 w-48 rounded-lg border bg-background pl-8 pr-2 text-[13px] outline-none focus:ring-2 focus:ring-ring"
        />
        {open && matches.length > 0 && (
          <ul className="absolute right-0 z-50 mt-1 w-64 overflow-hidden rounded-lg border bg-popover py-1 shadow-lg" role="listbox">
            {matches.map((p, i) => (
              <li key={p.id} role="option" aria-selected={i === highlight}>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => go(p.id)}
                  className={cn("w-full px-3 py-1.5 text-left text-[13px]", i === highlight ? "bg-muted" : "hover:bg-muted/60")}
                >
                  {p.fullName}
                  <span className="ml-1.5 text-xs text-muted-foreground">{p.emCategory ?? p.resource ?? ""}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
