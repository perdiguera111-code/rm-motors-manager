import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Bell, BellRing, CalendarClock, Car, CircleAlert, ClipboardList, Package, Wallet, Wrench, ArrowRight, LoaderCircle } from "lucide-react";
import { asistenteResumenQuery, obtenerNombreAsistente, type AlertaAsistente } from "@/lib/asistente";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

function formatoDinero(valor: number) {
  return new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(valor);
}

function iconoAlerta(alerta: AlertaAsistente) {
  if (alerta.regla.startsWith("stock")) return Package;
  if (alerta.regla.startsWith("turno")) return CalendarClock;
  if (alerta.regla.startsWith("cliente")) return Bell;
  if (alerta.regla.startsWith("vehiculo") || alerta.regla.startsWith("reincidencia")) return Car;
  if (alerta.regla.startsWith("deuda")) return Wallet;
  return ClipboardList;
}

export function AsistenteCampanita({ tallerId }: { tallerId: string }) {
  const { data } = useQuery({ ...asistenteResumenQuery(tallerId), enabled: Boolean(tallerId) });
  const { data: reclamosPendientes = 0 } = useQuery({
    queryKey: ["notificaciones-garantia", tallerId],
    enabled: Boolean(tallerId),
    refetchInterval: 30_000,
    queryFn: async () => {
      const { count, error } = await supabase.from("reclamos_garantia")
        .select("id", { count: "exact", head: true })
        .eq("taller_id", tallerId)
        .neq("estado", "aceptado").neq("estado", "rechazado");
      if (error) throw error;
      return count ?? 0;
    },
  });
  const { data: avisosStock = 0 } = useQuery({
    queryKey: ["avisos-stock-fluidos-campanita", tallerId],
    enabled: Boolean(tallerId),
    refetchInterval: 30_000,
    queryFn: async () => {
      const { count, error } = await supabase.from("avisos_stock_fluidos")
        .select("id", { count: "exact", head: true })
        .eq("taller_id", tallerId).is("leido_en", null);
      if (error) throw error;
      return count ?? 0;
    },
  });
  const cantidad = (data?.alertas.length ?? 0) + reclamosPendientes + avisosStock;
  return (
    <Link
      to={avisosStock > 0 ? "/panel/stock" : reclamosPendientes > 0 ? "/panel/garantias" : "/panel/ia"}
      aria-label={reclamosPendientes ? `${reclamosPendientes} solicitudes de garantía pendientes` : cantidad ? `R&M Asistente: ${cantidad} alertas pendientes` : "Abrir Asistente"}
      className="relative grid size-10 shrink-0 place-items-center rounded-lg border transition hover:bg-accent"
      title={avisosStock ? "Hay " + avisosStock + " aviso(s) de extracción de fluidos sin leer" : reclamosPendientes ? "Revisar " + reclamosPendientes + " solicitud(es) de garantía" : "R&M Asistente"}
    >
      {cantidad ? <BellRing className="size-5" /> : <Bell className="size-5" />}
      {cantidad > 0 && <span className="absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full bg-primary px-1 text-[10px] font-bold leading-5 text-primary-foreground">{cantidad > 99 ? "99+" : cantidad}</span>}
    </Link>
  );
}

export function AsistenteResumen({ tallerId, nombreTaller }: { tallerId: string; nombreTaller: string }) {
  const { data, isLoading, error, refetch, isFetching } = useQuery({ ...asistenteResumenQuery(tallerId), enabled: Boolean(tallerId) });
  const nombre = obtenerNombreAsistente(nombreTaller);

  if (isLoading) return <section className="rounded-2xl border bg-card p-5"><div className="flex items-center gap-2 text-muted-foreground"><LoaderCircle className="size-4 animate-spin" /> Preparando el resumen del taller…</div></section>;
  if (error || !data) return <section className="rounded-2xl border bg-card p-5"><div className="flex items-center gap-2 font-semibold"><CircleAlert className="size-5 text-destructive" /> No pudimos cargar el Asistente</div><p className="mt-1 text-sm text-muted-foreground">Revisá la conexión y volvé a intentar.</p><Button variant="outline" size="sm" className="mt-3" onClick={() => void refetch()}>Reintentar</Button></section>;

  const tarjetas = [
    { label: "Turnos de hoy", valor: data.turnosHoy, icon: CalendarClock },
    { label: "Órdenes abiertas", valor: data.ordenesAbiertas, icon: ClipboardList },
    { label: "Pendiente de cobro", valor: formatoDinero(data.saldoPendiente), icon: Wallet },
    { label: "Productos con stock bajo", valor: data.productosBajos, icon: Package },
  ];

  return (
    <section className="overflow-hidden rounded-2xl border border-primary/25 bg-card shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-primary/5 px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="grid size-10 place-items-center rounded-xl bg-primary text-primary-foreground"><Wrench className="size-5" /></div>
          <div><p className="text-xs font-semibold uppercase tracking-wide text-primary">{nombre}</p><h2 className="font-display text-lg font-bold">¡Buen día! Este es el estado del taller.</h2></div>
        </div>
        <Link to="/panel/ia" className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">Ver asistente <ArrowRight className="size-4" /></Link>
      </div>
      <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4 sm:p-5">
        {tarjetas.map(({ label, valor, icon: Icon }) => (
          <div key={label} className="rounded-xl border bg-background p-3">
            <Icon className="mb-2 size-4 text-muted-foreground" />
            <p className="break-words text-xl font-bold tabular-nums">{valor}</p>
            <p className="mt-1 text-xs text-muted-foreground">{label}</p>
          </div>
        ))}
      </div>
      <div className="border-t px-5 py-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="font-semibold">Lo que necesita atención</h3>
          <span className="rounded-full bg-muted px-2 py-1 text-xs font-medium">{data.alertas.length} alertas</span>
        </div>
        {data.alertas.length === 0 ? (
          <p className="rounded-lg bg-muted/50 p-3 text-sm text-muted-foreground">No hay alertas pendientes. ¡El taller está al día!</p>
        ) : (
          <div className="space-y-2">
            {data.alertas.slice(0, 4).map((alerta) => {
              const Icon = iconoAlerta(alerta);
              return <Link key={alerta.id} to={alerta.destino} className="flex items-start gap-3 rounded-lg border p-3 transition hover:bg-accent/50">
                <Icon className={`mt-0.5 size-4 shrink-0 ${alerta.nivel === "urgente" ? "text-destructive" : alerta.nivel === "aviso" ? "text-amber-600" : "text-muted-foreground"}`} />
                <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{alerta.titulo}</span><span className="block text-xs text-muted-foreground">{alerta.detalle}</span></span>
                <ArrowRight className="mt-1 size-4 shrink-0 text-muted-foreground" />
              </Link>;
            })}
            {data.alertas.length > 4 && <Link to="/panel/ia" className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">Ver las {data.alertas.length} alertas <ArrowRight className="size-4" /></Link>}
          </div>
        )}
        <p className="mt-3 text-[11px] text-muted-foreground">Actualización automática cada hora mientras la plataforma está abierta. {isFetching ? "Actualizando…" : ""}</p>
      </div>
    </section>
  );
}
