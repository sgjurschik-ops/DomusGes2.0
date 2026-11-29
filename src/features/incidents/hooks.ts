"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { fetcher, patientKeys } from "@/hooks/api";
import { useCenter } from "@/store/center";
import type { IncidentDTO, IncidentInput } from "@/lib/incidents";

export const incidentKeys = { all: ["incidents"] as const };

export function useIncidents(opts: { patientId?: string; status?: "abierta" | "cerrada"; limit?: number } = {}) {
  const { activeResource } = useCenter();
  const params = new URLSearchParams();
  if (opts.patientId) params.set("patientId", opts.patientId);
  else if (activeResource) params.set("resource", activeResource);
  if (opts.status) params.set("status", opts.status);
  if (opts.limit) params.set("limit", String(opts.limit));
  return useQuery<IncidentDTO[]>({
    queryKey: [...incidentKeys.all, opts.patientId ?? activeResource ?? "all", opts.status ?? "", opts.limit ?? 0],
    queryFn: () => fetcher(`/api/incidents?${params.toString()}`),
  });
}

export function useSaveIncident() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id?: string; data: IncidentInput }) =>
      id
        ? fetcher<IncidentDTO>(`/api/incidents/${id}`, { method: "PATCH", body: JSON.stringify(data) })
        : fetcher<IncidentDTO>(`/api/incidents`, { method: "POST", body: JSON.stringify(data) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: incidentKeys.all });
      qc.invalidateQueries({ queryKey: patientKeys.all });
    },
  });
}

export function useDeleteIncident() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => fetcher(`/api/incidents/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: incidentKeys.all });
      qc.invalidateQueries({ queryKey: patientKeys.all });
    },
  });
}
