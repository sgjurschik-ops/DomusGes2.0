"use client";

// Icono de cada tipo de incidencia (los mismos iconos que el resto de la app).

import { Angry, Bandage, CircleAlert, DoorOpen, PersonStanding, Thermometer, Utensils, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const ICONS: Record<string, LucideIcon> = {
  "Atragantamiento": Utensils,
  "Conducta / agitación": Angry,
  "Desorientación / salida": DoorOpen,
  "Lesión / herida": Bandage,
  "Malestar / salud": Thermometer,
  "Otra": CircleAlert,
};

export function IncidentIcon({ type, className }: { type: string; className?: string }) {
  // Caída: la figura de una persona, inclinada como si cayera.
  if (type === "Caída") return <PersonStanding className={cn("-rotate-[55deg]", className)} aria-hidden />;
  const Icon = ICONS[type] ?? CircleAlert;
  return <Icon className={className} aria-hidden />;
}
