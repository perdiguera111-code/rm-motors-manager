import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { CreditCard, ExternalLink, Loader2, RefreshCw, ShieldCheck } from "lucide-react";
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
  } | null;
  payments: Array<{
    id: string;
    modalidad: "mensual" | "de_por_vida";
    importe_centavos: number;
    moneda: string;
    estado: string;
    pagado_en: string | null;
    creado_en: string;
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

  async function comprar(modalidad: "mensual" | "de_por_vida") {
    setComprando(modalidad);
    try {
      const { data: result, error } = await supabase.functions.invoke("billing-checkout", { body: { modalidad } });
      if (error) throw error;
      if (result?.error) throw new Error(result.error);
      if (!result?.checkout_url || typeof result.checkout_url !== "string") throw new Error("Mercado Pago no devolvió un enlace de pago.");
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
        <div><p className="text-sm text-muted-foreground">Cuenta de {taller?.nombre}</p><h1 className="font-display text-2xl font-bold">Mi plan y pagos</h1></div>
        <Button variant="outline" onClick={() => void cargar()} disabled={cargando}><RefreshCw className="mr-2 size-4" />Actualizar</Button>
      </header>

      {errorCarga && !cargando && <section role="alert" className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-4 text-sm"><p className="font-semibold">Facturación no disponible</p><p className="mt-1 text-muted-foreground">No se pudo consultar el estado de pagos. No inicies una compra hasta que el servicio de facturación esté desplegado y verificado. Actualizá para volver a intentar.</p></section>}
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
        ) : <p className="mt-5 rounded-xl bg-muted/50 p-4 text-sm text-muted-foreground">Todavía no hay una suscripción ni licencia asociada a este taller.</p>}
      </section>

      {!permanente && (
        <section className="grid gap-4 md:grid-cols-2">
          <article className="rounded-2xl border bg-card p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Pago recurrente</p><h2 className="mt-2 text-xl font-bold">Mensual</h2><p className="mt-2 text-sm text-muted-foreground">Un cobro por mes. Podés cancelar la renovación y conservar el acceso hasta el período ya abonado.</p>
            <Button className="mt-5 w-full" onClick={() => void comprar("mensual")} disabled={Boolean(comprando) || cargando || Boolean(errorCarga)}>{comprando === "mensual" && <Loader2 className="mr-2 size-4 animate-spin" />}Continuar con pago mensual <ExternalLink className="ml-2 size-4" /></Button>
          </article>
          <article className="rounded-2xl border bg-card p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Pago único</p><h2 className="mt-2 text-xl font-bold">De por vida</h2><p className="mt-2 text-sm text-muted-foreground">Un único pago mayor. La licencia permanente incluye el mismo producto y las mismas funciones.</p>
            <Button variant="outline" className="mt-5 w-full" onClick={() => void comprar("de_por_vida")} disabled={Boolean(comprando) || cargando || Boolean(errorCarga)}>{comprando === "de_por_vida" && <Loader2 className="mr-2 size-4 animate-spin" />}Comprar licencia permanente <ExternalLink className="ml-2 size-4" /></Button>
          </article>
        </section>
      )}

      <section className="rounded-2xl border bg-card p-5">
        <h2 className="font-semibold">Historial de pagos</h2>
        {data?.payments.length ? <div className="mt-3 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b text-muted-foreground"><th className="p-2">Fecha</th><th className="p-2">Modalidad</th><th className="p-2">Importe</th><th className="p-2">Estado</th></tr></thead><tbody>{data.payments.map((payment) => <tr key={payment.id} className="border-b"><td className="p-2">{new Date(payment.creado_en).toLocaleDateString("es-AR")}</td><td className="p-2">{payment.modalidad === "mensual" ? "Mensual" : "De por vida"}</td><td className="p-2 tabular-nums">{importe(payment.importe_centavos, payment.moneda)}</td><td className="p-2">{payment.estado}</td></tr>)}</tbody></table></div> : <p className="mt-3 text-sm text-muted-foreground">Todavía no hay pagos registrados.</p>}
      </section>
      <p className="text-xs text-muted-foreground">Los pagos se procesan en Mercado Pago. El acceso se habilita al confirmar el pago desde el servidor; volver desde la pantalla de pago no alcanza como comprobante.</p>
    </div>
  );
}
