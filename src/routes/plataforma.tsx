import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Loader2, ShieldCheck, RefreshCw, Wrench, ArrowLeft } from "lucide-react";

type Overview = {
  config: {
    precio_mensual_centavos: number | null;
    precio_de_por_vida_centavos: number | null;
    dias_gracia: number;
  };
  talleres: Array<{
    taller_id: string; modalidad: string; estado: string; periodo_hasta: string | null;
    gracia_hasta: string | null; licencia_de_por_vida_otorgada_en: string | null;
    talleres?: { nombre?: string } | null;
  }>;
  pagos: Array<{
    id: string; taller_id: string; modalidad: string; importe_centavos: number;
    moneda: string; estado: string; creado_en: string; pagado_en: string | null;
    talleres?: { nombre?: string } | null;
  }>;
  solicitudes?: Array<{
    id: string; taller_id: string; motivo: string; importe_disponible_centavos: number | null;
    fecha_compromiso: string | null; estado: string; respuesta_admin: string | null; creado_en: string;
    talleres?: { nombre?: string } | null;
  }>;
};

export const Route = createFileRoute("/plataforma")({
  ssr: false,
  head: () => ({ meta: [{ title: "Administración de plataforma · R&M Motors" }] }),
  component: Plataforma,
});

const money = (centavos: number | null | undefined) =>
  centavos == null ? "Sin configurar" : new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(centavos / 100);

function Plataforma() {
  const [cargando, setCargando] = useState(true);
  const [noAutorizado, setNoAutorizado] = useState(false);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [mensual, setMensual] = useState("");
  const [vida, setVida] = useState("");
  const [gracia, setGracia] = useState("5");
  const [guardando, setGuardando] = useState(false);

  const llamar = useCallback(async (action: string, extra: Record<string, unknown> = {}) => {
    const { data, error } = await supabase.functions.invoke("billing-admin", { body: { action, ...extra } });
    if (error) throw error;
    if (data?.error) throw new Error(data.error);
    return data;
  }, []);

  const cargar = useCallback(async () => {
    setCargando(true);
    setNoAutorizado(false);
    try {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) {
        setNoAutorizado(true);
        return;
      }
      if (auth.user.app_metadata?.["platform_admin"] !== true) {
        setNoAutorizado(true);
        return;
      }
      const data = await llamar("overview") as Overview;
      setOverview(data);
      setMensual(data.config.precio_mensual_centavos == null ? "" : String(data.config.precio_mensual_centavos / 100));
      setVida(data.config.precio_de_por_vida_centavos == null ? "" : String(data.config.precio_de_por_vida_centavos / 100));
      setGracia(String(data.config.dias_gracia));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo cargar la administración.");
    } finally {
      setCargando(false);
    }
  }, [llamar]);

  useEffect(() => { void cargar(); }, [cargar]);

  async function resolverSolicitud(id: string, decision: "aprobada" | "rechazada") {
    const respuesta = window.prompt(decision === "aprobada" ? "Nota para el taller (opcional):" : "Motivo del rechazo:");
    if (respuesta === null) return;
    try {
      await llamar("resolve-assistance", { request_id: id, decision, respuesta_admin: respuesta });
      toast.success(decision === "aprobada" ? "Solicitud aprobada y beneficio habilitado." : "Solicitud rechazada.");
      await cargar();
    } catch (error) { toast.error(error instanceof Error ? error.message : "No se pudo resolver la solicitud."); }
  }

  async function cambiarBeneficio(tallerId: string, habilitado: boolean) {
    try {
      await llamar("set-split-benefit", { taller_id: tallerId, habilitado });
      toast.success(habilitado ? "Beneficio restituido." : "Beneficio suspendido.");
      await cargar();
    } catch (error) { toast.error(error instanceof Error ? error.message : "No se pudo actualizar el beneficio."); }
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    const toCentavos = (value: string) => value.trim() === "" ? null : Math.round(Number(value.replace(",", ".")) * 100);
    const monthly = toCentavos(mensual);
    const lifetime = toCentavos(vida);
    if (monthly !== null && (!Number.isSafeInteger(monthly) || monthly <= 0)) { toast.error("Precio mensual inválido."); return; }
    if (lifetime !== null && (!Number.isSafeInteger(lifetime) || lifetime <= 0)) { toast.error("Precio de por vida inválido."); return; }
    if (monthly !== null && lifetime !== null && lifetime <= monthly) { toast.error("La licencia de por vida debe ser más cara que un mes."); return; }
    setGuardando(true);
    try {
      await llamar("set-prices", {
        precio_mensual_centavos: monthly,
        precio_de_por_vida_centavos: lifetime,
        dias_gracia: Number(gracia),
      });
      toast.success("Configuración comercial guardada.");
      await cargar();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo guardar.");
    } finally {
      setGuardando(false);
    }
  }

  if (cargando) return <div className="grid min-h-screen place-items-center"><Loader2 className="size-7 animate-spin" /></div>;
  if (noAutorizado) return (
    <main className="grid min-h-screen place-items-center bg-background px-4">
      <div className="max-w-md text-center">
        <ShieldCheck className="mx-auto size-10 text-muted-foreground" />
        <h1 className="mt-4 text-2xl font-bold">Acceso restringido</h1>
        <p className="mt-2 text-sm text-muted-foreground">Esta sección es exclusiva para la administración central de R&M Motors Manager.</p>
        <Button asChild className="mt-5"><Link to="/auth">Ingresar</Link></Button>
      </div>
    </main>
  );

  return (
    <main className="min-h-screen bg-muted/30 px-4 py-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="grid size-11 place-items-center rounded-xl bg-primary text-primary-foreground"><Wrench /></div>
            <div><p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">R&M Motors Manager</p><h1 className="text-2xl font-bold">Administración central</h1></div>
          </div>
          <div className="flex flex-wrap gap-2"><Button variant="outline" asChild><Link to="/panel"><ArrowLeft className="mr-2 size-4" />Volver al panel</Link></Button><Button variant="outline" onClick={() => void cargar()}><RefreshCw className="mr-2 size-4" />Actualizar</Button></div>
        </header>

        <section className="rounded-2xl border bg-card p-5">
          <h2 className="text-lg font-semibold">Producto único · todas las funciones</h2>
          <p className="mt-1 text-sm text-muted-foreground">Una suscripción mensual o una licencia de por vida. Ninguna modalidad cambia las herramientas disponibles.</p>
          <form onSubmit={guardar} className="mt-5 grid gap-4 sm:grid-cols-3">
            <div className="space-y-2"><Label htmlFor="mensual">Precio mensual (ARS)</Label><Input id="mensual" inputMode="decimal" placeholder="Ej. 25000" value={mensual} onChange={(e) => setMensual(e.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="vida">Licencia de por vida (ARS)</Label><Input id="vida" inputMode="decimal" placeholder="Ej. 1000000" value={vida} onChange={(e) => setVida(e.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="gracia">Días de gracia (0 a 30)</Label><Input id="gracia" type="number" min="0" max="30" value={gracia} onChange={(e) => setGracia(e.target.value)} /></div>
            <div className="sm:col-span-3"><Button type="submit" disabled={guardando}>{guardando && <Loader2 className="mr-2 size-4 animate-spin" />}Guardar configuración</Button></div>
          </form>
          <p className="mt-3 text-xs text-muted-foreground">Precios actuales: mensual {money(overview?.config.precio_mensual_centavos)} · de por vida {money(overview?.config.precio_de_por_vida_centavos)}. Los campos vacíos deshabilitan esa modalidad de compra.</p>
        </section>

        <section className="rounded-2xl border bg-card p-5">
          <h2 className="text-lg font-semibold">Talleres y licencias</h2>
          {overview?.talleres.length ? <div className="mt-4 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b text-muted-foreground"><th className="p-2">Taller</th><th className="p-2">Modalidad</th><th className="p-2">Estado</th><th className="p-2">Vigencia</th></tr></thead><tbody>{overview.talleres.map((t) => <tr key={t.taller_id} className="border-b"><td className="p-2 font-medium">{t.talleres?.nombre ?? t.taller_id}</td><td className="p-2">{t.modalidad === "mensual" ? "Mensual" : "De por vida"}</td><td className="p-2">{t.estado}</td><td className="p-2">{t.licencia_de_por_vida_otorgada_en ? "Permanente" : t.periodo_hasta ? new Date(t.periodo_hasta).toLocaleDateString("es-AR") : "—"}</td></tr>)}</tbody></table></div> : <p className="mt-3 text-sm text-muted-foreground">Todavía no hay licencias registradas.</p>}
        </section>

        <section className="rounded-2xl border bg-card p-5">
          <h2 className="text-lg font-semibold">Solicitudes de ayuda de pago</h2>
          <p className="mt-1 text-sm text-muted-foreground">Revisá la situación del taller y decidí si habilitás el pago dividido. Aprobar la solicitud no condona deuda.</p>
          {overview?.solicitudes?.length ? <div className="mt-4 space-y-3">{overview.solicitudes.map((s) => <article key={s.id} className="rounded-xl border p-4"><div className="flex flex-wrap items-center justify-between gap-2"><strong>{s.talleres?.nombre ?? s.taller_id}</strong><span className="rounded-full bg-muted px-2 py-1 text-xs capitalize">{s.estado}</span></div><p className="mt-2 whitespace-pre-wrap text-sm">{s.motivo}</p><div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground"><span>Disponible: {money(s.importe_disponible_centavos)}</span><span>Fecha estimada: {s.fecha_compromiso ? new Date(s.fecha_compromiso).toLocaleDateString("es-AR") : "No indicada"}</span><span>Solicitud: {new Date(s.creado_en).toLocaleString("es-AR")}</span></div>{s.respuesta_admin && <p className="mt-2 text-sm">Respuesta: {s.respuesta_admin}</p>}{s.estado === "pendiente" && <div className="mt-3 flex flex-wrap gap-2"><Button size="sm" onClick={() => void resolverSolicitud(s.id, "aprobada")}>Aprobar y habilitar pago dividido</Button><Button size="sm" variant="outline" onClick={() => void resolverSolicitud(s.id, "rechazada")}>Rechazar</Button></div>}</article>)}</div> : <p className="mt-3 text-sm text-muted-foreground">No hay solicitudes de ayuda.</p>}
        </section>

        <section className="rounded-2xl border bg-card p-5">
          <h2 className="text-lg font-semibold">Beneficios de pago dividido</h2>
          <div className="mt-3 space-y-2">{overview?.talleres.filter((t) => t.modalidad === "mensual").map((t) => <div key={t.taller_id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-sm"><div><strong>{t.talleres?.nombre ?? t.taller_id}</strong><p className="text-muted-foreground">Saldo: {money((t as typeof t & { saldo_pendiente_centavos?: number }).saldo_pendiente_centavos)} · Oportunidades usadas: {(t as typeof t & { oportunidades_regularizacion_usadas?: number }).oportunidades_regularizacion_usadas ?? 0}/3 · {(t as typeof t & { pago_dividido_bloqueado?: boolean }).pago_dividido_bloqueado ? "Beneficio suspendido" : (t as typeof t & { pago_dividido_habilitado?: boolean }).pago_dividido_habilitado ? "Habilitado" : "No habilitado"}</p></div><Button size="sm" variant="outline" onClick={() => void cambiarBeneficio(t.taller_id, !(t as typeof t & { pago_dividido_habilitado?: boolean }).pago_dividido_habilitado || Boolean((t as typeof t & { pago_dividido_bloqueado?: boolean }).pago_dividido_bloqueado))}>{(t as typeof t & { pago_dividido_habilitado?: boolean }).pago_dividido_habilitado && !(t as typeof t & { pago_dividido_bloqueado?: boolean }).pago_dividido_bloqueado ? "Suspender" : "Restituir beneficio"}</Button></div>)}</div>
        </section>

        <section className="rounded-2xl border bg-card p-5">
          <h2 className="text-lg font-semibold">Últimos pagos</h2>
          {overview?.pagos.length ? <div className="mt-4 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b text-muted-foreground"><th className="p-2">Taller</th><th className="p-2">Modalidad</th><th className="p-2">Importe</th><th className="p-2">Estado</th><th className="p-2">Fecha</th></tr></thead><tbody>{overview.pagos.map((p) => <tr key={p.id} className="border-b"><td className="p-2">{p.talleres?.nombre ?? p.taller_id}</td><td className="p-2">{p.modalidad === "mensual" ? "Mensual" : "De por vida"}</td><td className="p-2 tabular-nums">{money(p.importe_centavos)}</td><td className="p-2">{p.estado}</td><td className="p-2">{new Date(p.creado_en).toLocaleString("es-AR")}</td></tr>)}</tbody></table></div> : <p className="mt-3 text-sm text-muted-foreground">Todavía no hay pagos registrados.</p>}
        </section>
      </div>
    </main>
  );
}
