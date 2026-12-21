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
  const [busqueda, setBusqueda] = useState("");
  const [accion, setAccion] = useState("todas");
  const [tabla, setTabla] = useState("todas");
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const sucursalesQuery = useQuery({
    queryKey: ["mis-sucursales"],
    enabled: taller?.rol === "dueno",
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

  const registros = useMemo(() => auditoriaQuery.data ?? [], [auditoriaQuery.data]);
  const tablas = useMemo(() => [...new Set(registros.map((r) => r.tabla))].sort(), [registros]);
  const registrosFiltrados = useMemo(() => registros.filter((r) => {
    if (accion !== "todas" && r.accion !== accion) return false;
    if (tabla !== "todas" && r.tabla !== tabla) return false;
    const fecha = new Date(r.ocurrido_en).toLocaleDateString("en-CA");
    if (desde && fecha < desde) return false;
    if (hasta && fecha > hasta) return false;
    const texto = [r.actor_nombre, r.actor_user_id, r.sucursal_nombre, r.tabla, r.registro_id, ...(r.campos_modificados ?? []), JSON.stringify(r.datos_anteriores ?? {}), JSON.stringify(r.datos_nuevos ?? {})].join(" ").toLocaleLowerCase("es");
    return texto.includes(busqueda.trim().toLocaleLowerCase("es"));
  }), [registros, accion, tabla, desde, hasta, busqueda]);
  if (taller?.rol !== "dueno") {
    return (
      <section className="rounded-xl border p-6 text-center">
        <ShieldCheck className="mx-auto size-9 text-muted-foreground" />
        <h1 className="mt-3 text-xl font-bold">Auditoría de la empresa</h1>
        <p className="mt-2 text-sm text-muted-foreground">Esta sección está disponible únicamente para los dueños autorizados.</p>
      </section>
    );
  }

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

      <div className="space-y-3 rounded-xl border bg-card p-3">
        <Input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar por usuario, sucursal, registro o campo modificado…" aria-label="Buscar auditoría" />
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <label className="space-y-1 text-xs font-medium text-muted-foreground">Sucursal
            <select value={sucursalId} onChange={(e) => setSucursalId(e.target.value)} className="h-10 w-full rounded-md border bg-background px-3 text-sm text-foreground">
              <option value="todas">Todas las sucursales</option>
              {(sucursalesQuery.data ?? []).map((s) => <option key={s.taller_id} value={s.taller_id}>{s.nombre}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-xs font-medium text-muted-foreground">Acción
            <select value={accion} onChange={(e) => setAccion(e.target.value)} className="h-10 w-full rounded-md border bg-background px-3 text-sm text-foreground">
              <option value="todas">Todas</option><option value="INSERT">Creaciones</option><option value="UPDATE">Modificaciones</option><option value="DELETE">Eliminaciones</option>
            </select>
          </label>
          <label className="space-y-1 text-xs font-medium text-muted-foreground">Sección
            <select value={tabla} onChange={(e) => setTabla(e.target.value)} className="h-10 w-full rounded-md border bg-background px-3 text-sm text-foreground">
              <option value="todas">Todas las secciones</option>{tablas.map((t) => <option key={t} value={t}>{t.replaceAll("_", " ")}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-xs font-medium text-muted-foreground">Desde
            <input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} className="h-10 w-full rounded-md border bg-background px-3 text-sm text-foreground" />
          </label>
          <label className="space-y-1 text-xs font-medium text-muted-foreground">Hasta
            <input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} className="h-10 w-full rounded-md border bg-background px-3 text-sm text-foreground" />
          </label>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground">Se consultan hasta 150 movimientos recientes. Mostrando {registrosFiltrados.length}.</span>
          <Button size="sm" variant="ghost" onClick={() => { setBusqueda(""); setAccion("todas"); setTabla("todas"); setDesde(""); setHasta(""); setSucursalId("todas"); }}>Limpiar filtros</Button>
        </div>
      </div>

      {auditoriaQuery.isPending ? (
        <div className="rounded-xl border p-8 text-center text-sm text-muted-foreground">Cargando historial…</div>
      ) : auditoriaQuery.error ? (
        <div className="rounded-xl border border-destructive/30 p-5 text-sm text-destructive">No se pudo cargar la auditoría: {auditoriaQuery.error instanceof Error ? auditoriaQuery.error.message : "Error desconocido"}</div>
      ) : registrosFiltrados.length === 0 ? (
        <div className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">Todavía no hay movimientos registrados para esta selección.</div>
      ) : (
        <div className="space-y-3">
          {registrosFiltrados.map((r) => (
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
              <p className="mt-1 text-xs text-muted-foreground">{new Date(r.ocurrido_en).toLocaleString("es-AR")} · {r.registro_id ? "Registro " + r.registro_id : "Movimiento de sucursal"}</p>{r.actor_user_id && <p className="mt-1 break-all text-[11px] text-muted-foreground">ID de usuario: {r.actor_user_id}</p>}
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
