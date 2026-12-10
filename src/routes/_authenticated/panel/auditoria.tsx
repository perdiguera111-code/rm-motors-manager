import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { History, RefreshCw, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { miTallerQuery } from "@/lib/taller";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/panel/auditoria")({
  head: () => ({ meta: [{ title: "Auditoría · R&M Motors" }] }),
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
  const sucursalesQuery = useQuery({
    queryKey: ["mis-sucursales"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("mis_sucursales");
      if (error) throw error;
      return data as Sucursal[];
    },
  });
  const auditoriaQuery = useQuery({
    queryKey: ["auditoria-actividad", sucursalId],
    queryFn: async () => {
      let consulta = supabase
        .from("auditoria_actividad")
        .select("*")
        .order("ocurrido_en", { ascending: false })
        .limit(150);
      if (sucursalId !== "todas") consulta = consulta.eq("sucursal_id", sucursalId);
      const { data, error } = await consulta;
      if (error) throw error;
      return (data ?? []) as RegistroAuditoria[];
    },
    enabled: taller?.rol === "dueno",
  });

  if (taller?.rol !== "dueno") {
    return (
      <section className="rounded-xl border p-6 text-center">
        <ShieldCheck className="mx-auto size-9 text-muted-foreground" />
        <h1 className="mt-3 text-xl font-bold">Auditoría de la empresa</h1>
        <p className="mt-2 text-sm text-muted-foreground">Esta sección está disponible únicamente para los dueños autorizados.</p>
      </section>
    );
  }

  const registros = auditoriaQuery.data ?? [];
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-sm text-muted-foreground"><History className="size-4" /> Control de actividad</p>
          <h1 className="font-display text-2xl font-bold">Auditoría de sucursales</h1>
          <p className="mt-1 text-sm text-muted-foreground">Quién hizo cada cambio, qué modificó, en qué sucursal y cuándo.</p>
        </div>
        <Button variant="outline" onClick={() => void auditoriaQuery.refetch()} disabled={auditoriaQuery.isFetching}>
          <RefreshCw className={auditoriaQuery.isFetching ? "size-4 animate-spin" : "size-4"} /> Actualizar
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-3">
        <label htmlFor="auditoria-sucursal" className="text-sm font-medium">Sucursal</label>
        <select id="auditoria-sucursal" value={sucursalId} onChange={(e) => setSucursalId(e.target.value)} className="min-w-48 rounded-md border bg-background px-3 py-2 text-sm">
          <option value="todas">Todas las sucursales</option>
          {(sucursalesQuery.data ?? []).map((s) => <option key={s.taller_id} value={s.taller_id}>{s.nombre}</option>)}
        </select>
        <span className="text-xs text-muted-foreground">Se muestran hasta 150 movimientos recientes.</span>
      </div>

      {auditoriaQuery.isPending ? (
        <div className="rounded-xl border p-8 text-center text-sm text-muted-foreground">Cargando historial…</div>
      ) : auditoriaQuery.error ? (
        <div className="rounded-xl border border-destructive/30 p-5 text-sm text-destructive">No se pudo cargar la auditoría: {auditoriaQuery.error instanceof Error ? auditoriaQuery.error.message : "Error desconocido"}</div>
      ) : registros.length === 0 ? (
        <div className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">Todavía no hay movimientos registrados para esta selección.</div>
      ) : (
        <div className="space-y-3">
          {registros.map((r) => (
            <article key={r.id} className="rounded-xl border bg-card p-4 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold">{r.actor_nombre}</p>
                  <p className="mt-0.5 text-sm text-muted-foreground">{r.sucursal_nombre} · {r.tabla.replaceAll("_", " ")}</p>
                </div>
                <span className={"rounded-full px-2.5 py-1 text-xs font-semibold " + (r.accion === "DELETE" ? "bg-red-100 text-red-800" : r.accion === "INSERT" ? "bg-emerald-100 text-emerald-800" : "bg-blue-100 text-blue-800")}>
                  {r.accion === "INSERT" ? "Creó" : r.accion === "UPDATE" ? "Modificó" : "Eliminó"}
                </span>
              </div>
              <p className="mt-3 text-sm"><span className="font-medium">Campos:</span> {r.campos_modificados?.length ? r.campos_modificados.join(", ") : "Sin detalle de campos"}</p>
              <p className="mt-1 text-xs text-muted-foreground">{new Date(r.ocurrido_en).toLocaleString("es-AR")} · {r.registro_id ? "Registro " + r.registro_id : "Movimiento de sucursal"}</p>
              {(r.datos_anteriores || r.datos_nuevos) && (
                <details className="mt-3 rounded-lg bg-muted/50 p-3">
                  <summary className="cursor-pointer text-sm font-medium">Ver datos anteriores y posteriores</summary>
                  <div className="mt-3 grid gap-3 md:grid-cols-2">
                    {r.datos_anteriores && <div><p className="mb-1 text-xs font-semibold text-muted-foreground">ANTES</p><pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words text-xs">{JSON.stringify(r.datos_anteriores, null, 2)}</pre></div>}
                    {r.datos_nuevos && <div><p className="mb-1 text-xs font-semibold text-muted-foreground">DESPUÉS</p><pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words text-xs">{JSON.stringify(r.datos_nuevos, null, 2)}</pre></div>}
                  </div>
                </details>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
