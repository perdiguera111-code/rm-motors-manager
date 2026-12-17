import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { BellRing, CircleAlert, Clock3, LoaderCircle, RefreshCw, ShieldCheck, Wrench } from "lucide-react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { miTallerQuery } from "@/lib/taller";
import { supabase } from "@/integrations/supabase/client";
import { asistenteResumenQuery, obtenerNombreAsistente, type AlertaAsistente } from "@/lib/asistente";
import { Button } from "@/components/ui/button";
import { AsistenteBienvenida } from "@/components/AsistenteBienvenida";
import { RecordatoriosPanel } from "./recordatorios";

export const Route = createFileRoute("/_authenticated/panel/ia")({
  head: () => ({ meta: [{ title: "Asistente · R&M Motors" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(miTallerQuery),
  component: AsistentePage,
});

function prioridad(alerta: AlertaAsistente) {
  return alerta.nivel === "urgente" ? "border-l-destructive" : alerta.nivel === "aviso" ? "border-l-amber-500" : "border-l-muted-foreground/40";
}

function AsistentePage() {
  const { data: taller } = useSuspenseQuery(miTallerQuery);
  const { data, isLoading, error, refetch, isFetching } = useQuery({
    ...asistenteResumenQuery(taller?.id ?? ""),
    enabled: Boolean(taller?.id),
  });
  const reclamosGarantia = useQuery({
    queryKey: ["asistente-reclamos-garantia", taller?.id],
    enabled: Boolean(taller?.id),
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error, count } = await supabase.from("reclamos_garantia")
        .select("id,descripcion_cliente,estado,created_at", { count: "exact" })
        .eq("taller_id", taller!.id)
        .neq("estado", "aceptado").neq("estado", "rechazado")
        .order("created_at", { ascending: false }).limit(5);
      if (error) throw error;
      return { items: data ?? [], total: count ?? 0 };
    },
  });

  return (
    <div className="space-y-6">
      {taller && <AsistenteBienvenida tallerId={taller.id} nombreTaller={obtenerNombreAsistente(taller.nombre).replace(/ Asistente$/, "")} />}
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="grid size-11 place-items-center rounded-xl bg-primary text-primary-foreground"><Wrench className="size-6" /></div>
          <div><p className="text-sm font-semibold text-primary">{taller ? obtenerNombreAsistente(taller.nombre) : "Asistente"}</p><h1 className="font-display text-2xl font-bold sm:text-3xl">El encargado digital de tu taller</h1><p className="mt-1 max-w-2xl text-sm text-muted-foreground">Lee los movimientos registrados y te avisa qué necesita atención. No inventa datos ni realiza acciones por su cuenta.</p></div>
        </div>
        <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isFetching}><RefreshCw className={`mr-2 size-4 ${isFetching ? "animate-spin" : ""}`} /> Actualizar</Button>
      </header>

      <section className="space-y-3 rounded-2xl border border-amber-500/30 bg-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div><h2 className="flex items-center gap-2 font-semibold"><ShieldCheck className="size-5 text-amber-600" /> Solicitudes de garantía</h2><p className="text-sm text-muted-foreground">Avisos de clientes que pidieron revisar una reparación en garantía.</p></div>
          <span className="rounded-full bg-amber-500/10 px-3 py-1 text-sm font-semibold">{reclamosGarantia.data?.total ?? 0} pendientes</span>
        </div>
        {reclamosGarantia.isLoading ? <p className="text-sm text-muted-foreground">Consultando solicitudes…</p>
          : reclamosGarantia.error ? <p className="text-sm text-destructive">No se pudieron consultar las solicitudes de garantía.</p>
          : reclamosGarantia.data?.total ? <div className="space-y-2">
            {reclamosGarantia.data.items.map((reclamo: { id: string; descripcion_cliente: string; estado: string; created_at: string }) => <article key={reclamo.id} className="rounded-lg border p-3">
              <p className="text-xs text-muted-foreground">{new Date(reclamo.created_at).toLocaleString("es-AR")} · {reclamo.estado === "evaluando" ? "En evaluación" : "Nueva solicitud"}</p>
              <p className="mt-1 whitespace-pre-wrap text-sm">{reclamo.descripcion_cliente}</p>
            </article>)}
            <Link to="/panel/garantias" className="inline-flex items-center rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground">Revisar solicitudes en Garantías</Link>
          </div>
          : <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">No hay solicitudes de garantía pendientes.</p>}
      </section>

      <section className="rounded-2xl border bg-card p-4 sm:p-5">
        <div className="flex items-center gap-2"><BellRing className="size-5 text-primary" /><h2 className="font-semibold">Resumen de hoy</h2></div>
        {isLoading ? <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" /> Consultando los datos del taller…</div>
          : error || !data ? <div className="py-6"><p className="text-sm text-destructive">No se pudo consultar la información del taller.</p><Button variant="outline" size="sm" className="mt-3" onClick={() => void refetch()}>Reintentar</Button></div>
          : <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl bg-muted/60 p-3"><p className="text-2xl font-bold tabular-nums">{data.turnosHoy}</p><p className="text-xs text-muted-foreground">Turnos de hoy</p></div>
            <div className="rounded-xl bg-muted/60 p-3"><p className="text-2xl font-bold tabular-nums">{data.ordenesAbiertas}</p><p className="text-xs text-muted-foreground">Órdenes abiertas</p></div>
            <div className="rounded-xl bg-muted/60 p-3"><p className="text-xl font-bold tabular-nums">{new Intl.NumberFormat("es-AR",{style:"currency",currency:"ARS",maximumFractionDigits:0}).format(data.saldoPendiente)}</p><p className="text-xs text-muted-foreground">Saldo pendiente estimado</p></div>
            <div className="rounded-xl bg-muted/60 p-3"><p className="text-2xl font-bold tabular-nums">{data.productosBajos}</p><p className="text-xs text-muted-foreground">Productos con stock bajo</p></div>
          </div>}
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-lg font-bold">Alertas y recordatorios</h2><p className="text-sm text-muted-foreground">Se calculan a partir de los registros de esta sucursal.</p></div>{data && <span className="rounded-full bg-primary/10 px-3 py-1 text-sm font-semibold text-primary">{data.alertas.length} activas</span>}</div>
        {isLoading ? <div className="rounded-xl border p-8 text-center text-sm text-muted-foreground"><LoaderCircle className="mx-auto mb-2 size-5 animate-spin" /> Cargando alertas…</div>
          : error || !data ? null
          : data.alertas.length === 0 ? <div className="rounded-xl border border-dashed p-8 text-center"><ShieldCheck className="mx-auto mb-3 size-9 text-emerald-600" /><p className="font-semibold">No hay alertas pendientes</p><p className="mt-1 text-sm text-muted-foreground">Cuando un dato requiera atención, aparecerá acá.</p></div>
          : <div className="space-y-2">{data.alertas.map((alerta) => <article key={alerta.id} className={`rounded-xl border border-l-4 bg-card p-4 ${prioridad(alerta)}`}>
            <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0 flex-1"><div className="flex items-center gap-2"><CircleAlert className={`size-4 shrink-0 ${alerta.nivel === "urgente" ? "text-destructive" : alerta.nivel === "aviso" ? "text-amber-600" : "text-muted-foreground"}`} /><h3 className="font-semibold">{alerta.titulo}</h3></div><p className="mt-1 pl-6 text-sm text-muted-foreground">{alerta.detalle}</p></div><Link to={alerta.destino} className="inline-flex shrink-0 items-center gap-1 rounded-lg border px-3 py-2 text-sm font-medium hover:bg-accent">Ver detalle <Clock3 className="size-4" /></Link></div>
          </article>)}</div>}
      </section>

      <RecordatoriosPanel />

      <section className="rounded-xl border bg-muted/30 p-4">
        <div className="flex items-center gap-2 font-semibold"><ShieldCheck className="size-5 text-primary" /> Control humano y privacidad</div>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          <li>El Asistente consulta únicamente los datos a los que tu usuario tiene acceso dentro de esta sucursal.</li>
          <li>Las sugerencias mecánicas son orientativas y deben verificarse con inspecciones y mediciones.</li>
          <li>No cobra, contacta clientes, cambia órdenes ni agrega trabajos sin confirmación.</li>
          <li>Las alertas se actualizan al abrir el apartado y cada hora mientras la plataforma permanece abierta.</li>
        </ul>
      </section>
    </div>
  );
}
