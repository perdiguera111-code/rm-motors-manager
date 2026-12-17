import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { CreditCard, ExternalLink, Loader2, RefreshCw, ShieldCheck, HandHeart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { miTallerQuery } from "@/lib/taller";
import { supabase } from "@/integrations/supabase/client";

type BillingData = {
  subscription: {
    modalidad: "mensual" | "de_por_vida";
    estado: string;
    periodo_hasta: string | null;
    gracia_hasta: string | null;
    licencia_de_por_vida_otorgada_en: string | null;
    pago_dividido_habilitado?: boolean;
    pago_dividido_bloqueado?: boolean;
    oportunidades_regularizacion_usadas?: number;
    saldo_pendiente_centavos?: number;
    sucursales_facturadas?: number;
    precio_base_centavos?: number | null;
    adicional_centavos?: number;
    importe_total_centavos?: number | null;
  } | null;
  assistance_requests?: Array<{
    id: string; motivo: string; importe_disponible_centavos: number | null;
    fecha_compromiso: string | null; estado: string; respuesta_admin: string | null; creado_en: string;
  }>;
  organization?: {
    id: string; nombre: string; sucursales_activas: number; sucursales_incluidas: number;
    precio_base_centavos: number; sucursales_adicionales: number; adicional_centavos: number; total_mensual_centavos: number;
  };
  payments: Array<{
    id: string;
    modalidad: "mensual" | "de_por_vida";
    importe_centavos: number;
    moneda: string;
    estado: string;
    pagado_en: string | null;
    creado_en: string;
    sucursales_facturadas?: number | null;
    precio_base_centavos?: number | null;
    adicional_centavos?: number;
  }>;
};

export const Route = createFileRoute("/_authenticated/panel/facturacion")({
  head: () => ({ meta: [{ title: "Mi plan y pagos · R&M Motors" }] }),
  component: Facturacion,
});

const importe = (centavos: number, moneda = "ARS") =>
  new Intl.NumberFormat("es-AR", { style: "currency", currency: moneda }).format(centavos / 100);

function Facturacion() {
  const { data: taller } = useSuspenseQuery(miTallerQuery);
  const [data, setData] = useState<BillingData | null>(null);
  const [cargando, setCargando] = useState(true);
  const [comprando, setComprando] = useState<"mensual" | "de_por_vida" | null>(null);
  const [cancelando, setCancelando] = useState(false);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [motivoAyuda, setMotivoAyuda] = useState("");
  const [importeDisponible, setImporteDisponible] = useState("");
  const [fechaCompromiso, setFechaCompromiso] = useState("");
  const [enviandoAyuda, setEnviandoAyuda] = useState(false);

  async function cargar() {
    setCargando(true);
    try {
      const { data: result, error } = await supabase.functions.invoke("billing-checkout", { body: { action: "status" } });
      if (error) throw error;
      if (result?.error) throw new Error(result.error);
      setData(result as BillingData);
      setErrorCarga(null);
    } catch (error) {
      setData(null);
      setErrorCarga(error instanceof Error ? error.message : "No se pudo consultar la facturación.");
      toast.error("No se pudo verificar el servicio de facturación.");
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => { void cargar(); }, []);

  async function cancelarRenovacion() {
    if (!window.confirm("¿Querés cancelar la renovación mensual? Vas a conservar el acceso hasta el final del período ya abonado.")) return;
    setCancelando(true);
    try {
      const { data: result, error } = await supabase.functions.invoke("billing-checkout", { body: { action: "cancel" } });
      if (error) throw error;
      if (result?.error) throw new Error(result.error);
      toast.success("Renovación cancelada. Conservás el acceso hasta el final del período abonado.");
      await cargar();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo cancelar la renovación.");
    } finally {
      setCancelando(false);
    }
  }

  async function solicitarAyuda(e: React.FormEvent) {
    e.preventDefault();
    if (motivoAyuda.trim().length < 20) { toast.error("Contanos un poco más sobre tu situación (mínimo 20 caracteres)."); return; }
    setEnviandoAyuda(true);
    try {
      const { data: result, error } = await supabase.functions.invoke("billing-checkout", {
        body: {
          action: "request-payment-help",
          motivo: motivoAyuda.trim(),
          importe_disponible_centavos: importeDisponible.trim() ? Math.round(Number(importeDisponible.replace(",", ".")) * 100) : null,
          fecha_compromiso: fechaCompromiso || null,
        },
      });
      if (error) throw error;
      if (result?.error) throw new Error(result.error);
      toast.success("Solicitud enviada. La administración revisará tu situación.");
      setMotivoAyuda(""); setImporteDisponible(""); setFechaCompromiso("");
      await cargar();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo enviar la solicitud.");
    } finally { setEnviandoAyuda(false); }
  }

  async function comprar(modalidad: "mensual" | "de_por_vida") {
    setComprando(modalidad);
    try {
      const { data: result, error } = await supabase.functions.invoke("billing-checkout", { body: { modalidad } });
      if (error) throw error;
      if (result?.error) throw new Error(result.error);
      if (!result?.checkout_url || typeof result.checkout_url !== "string") throw new Error("Mercado Pago no devolvió un enlace de pago.");
      if (typeof result.importe_centavos === "number") toast.success(`Checkout por ${importe(result.importe_centavos)} para ${result.sucursales_facturadas ?? "la"} sucursal(es).`);
      window.location.assign(result.checkout_url);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo iniciar el pago.");
      setComprando(null);
    }
  }

  if (taller?.rol !== "dueno") {
    return <section className="rounded-2xl border bg-card p-6"><ShieldCheck className="size-8 text-muted-foreground" /><h1 className="mt-3 text-xl font-bold">Acceso del dueño</h1><p className="mt-1 text-sm text-muted-foreground">La facturación del taller sólo puede verla y gestionarla su dueño.</p></section>;
  }

  const subscription = data?.subscription;
  const permanente = subscription?.modalidad === "de_por_vida" && subscription.estado === "activa" && Boolean(subscription.licencia_de_por_vida_otorgada_en);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div><p className="text-sm text-muted-foreground">Organización: {data?.organization?.nombre ?? taller?.nombre}</p><h1 className="font-display text-2xl font-bold">Mi plan y pagos</h1></div>
        <Button variant="outline" onClick={() => void cargar()} disabled={cargando}><RefreshCw className="mr-2 size-4" />Actualizar</Button>
      </header>

      {errorCarga && !cargando && <section role="alert" className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-4 text-sm"><p className="font-semibold">Facturación no disponible</p><p className="mt-1 text-muted-foreground">No se pudo consultar el estado de pagos. No inicies una compra hasta que el servicio de facturación esté desplegado y verificado. Actualizá para volver a intentar.</p></section>}
      {data?.organization && <section className="rounded-xl border bg-card p-5">
        <h2 className="font-semibold">Facturación de la organización</h2>
        <p className="mt-1 text-sm text-muted-foreground">Una sola suscripción y una sola factura para todas las sucursales activas.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <div className="rounded-lg bg-muted/50 p-3"><p className="text-xs text-muted-foreground">Sucursales activas</p><p className="text-xl font-bold">{data.organization.sucursales_activas}</p></div>
          <div className="rounded-lg bg-muted/50 p-3"><p className="text-xs text-muted-foreground">Incluidas en la base</p><p className="text-xl font-bold">{data.organization.sucursales_incluidas}</p></div>
          <div className="rounded-lg bg-muted/50 p-3"><p className="text-xs text-muted-foreground">Cuota mensual estimada</p><p className="text-xl font-bold">{importe(data.organization.total_mensual_centavos)}</p></div>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">Base: {importe(data.organization.precio_base_centavos)} · Sucursales adicionales: {data.organization.sucursales_adicionales} × {data.organization.sucursales_adicionales ? importe(data.organization.adicional_centavos / data.organization.sucursales_adicionales) : importe(10000000)} = {importe(data.organization.adicional_centavos)}. Se cobra el total a la organización principal.</p>
      </section>}
      <section className="rounded-2xl border bg-card p-5">
        <div className="flex items-center gap-3"><div className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary"><CreditCard /></div><div><h2 className="font-semibold">Un solo producto. Todas las funciones.</h2><p className="text-sm text-muted-foreground">Elegí cómo pagar; las herramientas son exactamente las mismas.</p></div></div>
        {cargando ? <div className="mt-5"><Loader2 className="size-5 animate-spin" /></div> : subscription ? (
          <div className="mt-5 rounded-xl bg-muted/50 p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Estado actual</p>
            <p className="mt-1 text-lg font-bold">{permanente ? "Licencia de por vida activa" : subscription.modalidad === "mensual" ? "Suscripción mensual" : "Compra de por vida pendiente"} · {subscription.estado}</p>
            {permanente ? <p className="mt-1 text-sm text-muted-foreground">Licencia permanente registrada.</p> : subscription.periodo_hasta ? <p className="mt-1 text-sm text-muted-foreground">Acceso abonado hasta {new Date(subscription.periodo_hasta).toLocaleDateString("es-AR")}.</p> : null}
            {subscription.gracia_hasta && <p className="mt-1 text-sm text-muted-foreground">Período de gracia hasta {new Date(subscription.gracia_hasta).toLocaleDateString("es-AR")}.</p>}
            {subscription.modalidad === "mensual" && subscription.estado === "activa" && <Button variant="outline" size="sm" className="mt-3" onClick={() => void cancelarRenovacion()} disabled={cancelando}>{cancelando && <Loader2 className="mr-2 size-4 animate-spin" />}Cancelar renovación mensual</Button>}
            {subscription.modalidad === "mensual" && subscription.estado === "cancelada" && <p className="mt-2 text-sm font-medium">La renovación está cancelada.</p>}
          </div>
        ) : <p className="mt-5 rounded-xl bg-muted/50 p-4 text-sm text-muted-foreground">Todavía no hay una suscripción ni licencia asociada a esta organización.</p>}
      </section>

      {!permanente && (
        <section className="grid gap-4 md:grid-cols-2">
          <article className="rounded-2xl border bg-card p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Pago recurrente</p><h2 className="mt-2 text-xl font-bold">Mensual</h2><p className="mt-2 text-sm text-muted-foreground">Un cobro por mes para toda la organización. Incluye hasta 3 sucursales activas; desde la cuarta se suma ARS 100.000 por cada sucursal adicional. Podés cancelar la renovación y conservar el acceso hasta el período ya abonado.</p>
            <Button className="mt-5 w-full" onClick={() => void comprar("mensual")} disabled={Boolean(comprando) || cargando || Boolean(errorCarga)}>{comprando === "mensual" && <Loader2 className="mr-2 size-4 animate-spin" />}Continuar con pago mensual <ExternalLink className="ml-2 size-4" /></Button>
          </article>
          <article className="rounded-2xl border bg-card p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Pago único</p><h2 className="mt-2 text-xl font-bold">De por vida</h2><p className="mt-2 text-sm text-muted-foreground">Un único pago mayor. La licencia permanente incluye el mismo producto y las mismas funciones.</p>
            <Button variant="outline" className="mt-5 w-full" onClick={() => void comprar("de_por_vida")} disabled={Boolean(comprando) || cargando || Boolean(errorCarga)}>{comprando === "de_por_vida" && <Loader2 className="mr-2 size-4 animate-spin" />}Comprar licencia permanente <ExternalLink className="ml-2 size-4" /></Button>
          </article>
        </section>
      )}

      <section className="rounded-2xl border bg-card p-5">
        <div className="flex items-center gap-3"><HandHeart className="size-6 text-primary" /><div><h2 className="font-semibold">Solicitar ayuda de pago</h2><p className="text-sm text-muted-foreground">Si estás atravesando un problema financiero, podés explicar tu situación y pedir una facilidad de pago.</p></div></div>
        {subscription?.pago_dividido_habilitado && !subscription.pago_dividido_bloqueado && <p className="mt-3 rounded-lg bg-emerald-500/10 p-3 text-sm">Tenés habilitado el beneficio de pago dividido. Los saldos pendientes se acumulan; no se condona ninguna mensualidad.</p>}
        {subscription?.pago_dividido_bloqueado && <p className="mt-3 rounded-lg bg-amber-500/10 p-3 text-sm">El beneficio de pago dividido está suspendido. Podés solicitar una revisión a la administración.</p>}
        {subscription?.saldo_pendiente_centavos ? <p className="mt-2 text-sm">Saldo pendiente registrado: <strong>{importe(subscription.saldo_pendiente_centavos)}</strong>.</p> : null}
        <form onSubmit={solicitarAyuda} className="mt-4 grid gap-3">
          <label className="grid gap-1 text-sm"><span className="font-medium">Contanos qué situación estás atravesando</span><textarea required minLength={20} maxLength={1500} rows={4} value={motivoAyuda} onChange={(e) => setMotivoAyuda(e.target.value)} placeholder="Por ejemplo: este mes bajó el trabajo y necesito organizar el pago..." className="w-full rounded-lg border bg-background px-3 py-2" /></label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-sm"><span className="font-medium">¿Cuánto podrías abonar ahora? (ARS, opcional)</span><input type="number" min="0" step="0.01" value={importeDisponible} onChange={(e) => setImporteDisponible(e.target.value)} placeholder="Ej. 100000" className="w-full rounded-lg border bg-background px-3 py-2" /></label>
            <label className="grid gap-1 text-sm"><span className="font-medium">Fecha estimada para completar (opcional)</span><input type="date" value={fechaCompromiso} onChange={(e) => setFechaCompromiso(e.target.value)} className="w-full rounded-lg border bg-background px-3 py-2" /></label>
          </div>
          <p className="text-xs text-muted-foreground">Enviar la solicitud no pausa vencimientos, no elimina deudas ni garantiza su aprobación. La administración te responderá desde el panel.</p>
          <Button type="submit" disabled={enviandoAyuda || cargando || !motivoAyuda.trim()}>{enviandoAyuda && <Loader2 className="mr-2 size-4 animate-spin" />}Enviar solicitud de ayuda</Button>
        </form>
        {data?.assistance_requests?.length ? <div className="mt-5 space-y-2"><h3 className="text-sm font-semibold">Tus solicitudes anteriores</h3>{data.assistance_requests.map((request) => <article key={request.id} className="rounded-lg border p-3 text-sm"><div className="flex flex-wrap justify-between gap-2"><strong className="capitalize">{request.estado}</strong><span className="text-muted-foreground">{new Date(request.creado_en).toLocaleDateString("es-AR")}</span></div><p className="mt-1 whitespace-pre-wrap">{request.motivo}</p>{request.respuesta_admin && <p className="mt-2 text-muted-foreground">Respuesta: {request.respuesta_admin}</p>}</article>)}</div> : null}
      </section>

      <section className="rounded-2xl border bg-card p-5">
        <h2 className="font-semibold">Historial de pagos</h2>
        {data?.payments.length ? <div className="mt-3 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b text-muted-foreground"><th className="p-2">Fecha</th><th className="p-2">Modalidad</th><th className="p-2">Importe</th><th className="p-2">Estado</th></tr></thead><tbody>{data.payments.map((payment) => <tr key={payment.id} className="border-b"><td className="p-2">{new Date(payment.creado_en).toLocaleDateString("es-AR")}</td><td className="p-2">{payment.modalidad === "mensual" ? "Mensual" : "De por vida"}</td><td className="p-2 tabular-nums">{importe(payment.importe_centavos, payment.moneda)}</td><td className="p-2">{payment.estado}</td></tr>)}</tbody></table></div> : <p className="mt-3 text-sm text-muted-foreground">Todavía no hay pagos registrados.</p>}
      </section>
      <p className="text-xs text-muted-foreground">Los pagos se procesan en Mercado Pago. El acceso se habilita al confirmar el pago desde el servidor; volver desde la pantalla de pago no alcanza como comprobante.</p>
    </div>
  );
}
