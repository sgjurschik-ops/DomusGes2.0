// Aviso de "cambios sin guardar".
//
// Cualquier formulario o bloque en modo edición se apunta aquí mientras tenga
// cambios sin guardar (hook useUnsavedChanges). Antes de cambiar de pantalla,
// de pestaña, de usuario/a o de cerrar un diálogo, se llama a confirmLeave():
// si hay cambios pendientes se muestra el aviso (UnsavedChangesDialog) y la
// acción solo se hace si la persona elige "Salir sin guardar".
// Además, al recargar o cerrar la pestaña del navegador sale el aviso nativo.

"use client";

import { useEffect, useId } from "react";
import { create } from "zustand";

interface UnsavedState {
  dirty: Record<string, true>;
  // Acciones en espera de que la persona confirme (se ejecutan en orden).
  pending: (() => void)[];
  setDirty: (id: string, dirty: boolean) => void;
}

export const useUnsavedStore = create<UnsavedState>((set) => ({
  dirty: {},
  pending: [],
  setDirty: (id, dirty) =>
    set((s) => {
      if (dirty === !!s.dirty[id]) return s;
      const next = { ...s.dirty };
      if (dirty) next[id] = true;
      else delete next[id];
      return { dirty: next };
    }),
}));

export function hasUnsavedChanges(): boolean {
  return Object.keys(useUnsavedStore.getState().dirty).length > 0;
}

// Ejecuta `action` ya si no hay nada pendiente de guardar; si lo hay, pregunta
// primero. Varias llamadas seguidas (p. ej. elegir usuario/a + cambiar de
// pantalla) se agrupan en un solo aviso.
export function confirmLeave(action: () => void): void {
  if (!hasUnsavedChanges()) {
    action();
    return;
  }
  useUnsavedStore.setState((s) => ({ pending: [...s.pending, action] }));
}

// Para diálogos y formularios con su propio estado: pregunta solo si ESE
// formulario tiene cambios.
export function confirmDiscard(isDirty: boolean, action: () => void): void {
  if (!isDirty) {
    action();
    return;
  }
  useUnsavedStore.setState((s) => ({ pending: [...s.pending, action] }));
}

// "Salir sin guardar": se hacen las acciones en espera. Los formularios que
// se cierran o desaparecen con ellas se quitan solos de la lista de cambios.
export function discardAndContinue(): void {
  const { pending } = useUnsavedStore.getState();
  useUnsavedStore.setState({ pending: [] });
  for (const action of pending) action();
}

// Tras guardar con éxito justo antes de cambiar de pantalla: ya no hay nada
// pendiente, así que no debe salir el aviso.
export function clearUnsavedChanges(): void {
  useUnsavedStore.setState({ dirty: {} });
}

// "Seguir editando": no se hace nada.
export function cancelLeave(): void {
  useUnsavedStore.setState({ pending: [] });
}

// Apunta el componente como "con cambios sin guardar" mientras isDirty sea true.
export function useUnsavedChanges(isDirty: boolean): void {
  const id = useId();
  const setDirty = useUnsavedStore((s) => s.setDirty);
  useEffect(() => {
    setDirty(id, isDirty);
    return () => setDirty(id, false);
  }, [id, isDirty, setDirty]);
}

// Aviso nativo del navegador al recargar o cerrar la pestaña.
if (typeof window !== "undefined") {
  window.addEventListener("beforeunload", (e) => {
    if (hasUnsavedChanges()) {
      e.preventDefault();
      e.returnValue = "";
    }
  });
}

// Compara dos valores "de formulario" (objetos JSON sencillos).
export function sameData(a: unknown, b: unknown): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}
