import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { History, RefreshCw, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { miTallerQuery } from "@/lib/taller";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/panel/auditoria")({
  head: () => ({ meta: [{ title: "AuditorÃ­a Â· R&M Motors" }] }),
  component: AuditoriaPage,
});

type Sucursal = {
  taller_id: string;
  nombre: string;
  direccion: string | null;
  telefono: string | null;
  rol: string;
  es_activa: boolean;
};

type RegistroAuditoria = {
  id: number;
  sucursal_id: string | null;
  sucursal_nombre: string;
  actor_user_id: string | null;
  actor_nombre: string;
  tabla: string;
  registro_id: string | null;
  accion: "INSERT" | "UPDATE" | "DELETE";
  campos_modificados: string[];
  datos_anteriores: Json | null;
  datos_nuevos: Json | null;
  ocurrido_en: string;
};

function AuditoriaPage() {
  const { data: taller } = useSuspenseQuery(miTallerQuery);
  const [sucursalId, setSucursalId] = useState("todas");
  const [busqueda, setBusqueda] = useState("");
  const [accion, setAccion] = useState("todas");
  const [tabla, setTabla] = useSta¶»§q«^