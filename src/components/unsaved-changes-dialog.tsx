"use client";

// Aviso común de "cambios sin guardar" (ver src/store/unsaved.ts).

import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cancelLeave, discardAndContinue, useUnsavedStore } from "@/store/unsaved";

export function UnsavedChangesDialog() {
  const open = useUnsavedStore((s) => s.pending.length > 0);
  return (
    <AlertDialog open={open} onOpenChange={(o) => !o && cancelLeave()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Tienes cambios sin guardar</AlertDialogTitle>
          <AlertDialogDescription>
            Si sales ahora, se perderán los cambios que no has guardado.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={cancelLeave}>Seguir editando</AlertDialogCancel>
          <AlertDialogAction onClick={discardAndContinue} className="bg-destructive text-white hover:bg-destructive/90">
            Salir sin guardar
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
