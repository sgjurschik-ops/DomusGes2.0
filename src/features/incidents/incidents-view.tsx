"use client";

// Pantalla "Incidencias": todas las del centro de trabajo activo.

import { IncidentsList } from "./incidents-list";

export function IncidentsView() {
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Caídas, atragantamientos, cambios de conducta… de todas las personas del centro. Pulsa una para verla o completarla.
      </p>
      <IncidentsList showPatient />
    </div>
  );
}
