import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { LoaderCircle, RefreshCw, ShieldCheck, ShieldAlert, Trash2, UserPlus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { miTallerQuery } from "@/lib/taller";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/panel/empleados")({
  head: () => ({ meta: [{ title: "Empleados y permisos Â· R&M Motors" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(miTallerQuery),
  component: EmpleadosPage,
});

type Sucursal = { id: string; nombre: string };
type AccesoSucursal = { taller_id: string; nombre: string; puede_administrar: boolean };
type Integrante = {
  user_id: string;
  email: string;
  nombre: string;
  rol: "propietario" | "encargado" | "empleado";
  acceso_completo: boolean;
  sucursales: AccesoSucursal[];
  creado_en: string | null;
  invitacion_pendiente?: boolean;
};
type EquipoData = { members: Integrante[]; sucursales: Sucursal[]; puede_crear_propietarios: boolean };

async function ejecutarAccion(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke("gestion-empl¶»§q«^