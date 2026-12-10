import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Loader2, ShieldCheck, RefreshCw, Wrench } from "lucide-react";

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
      if (auth.user.app_metadata?.platform_admin !== true) {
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

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    const toCentavos = (value: string) => value.trim() === "" ? null : Math.round(Number(value.replace(",", ".")) * 100);
    const monthly = toCentavos(mensual);
    const lifetime = toCentavos(vida);
    if (monthly !== null && (!Number.isSafeInteger(monthly) || monthly <= 0)) return toast.error("Precio mensual inválido.");
    if (lifetime !== null && (!Number.isSafeInteger(lifetime) || lifetime <= 0)) return toast.error("Precio de por vida inválido.");
    if (monthly !== null && lifetime !== null && lifetime <= monthly) return toast.error("La licencia de por vida debe ser más cara que un mes.");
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
          <Button variant="outline" onClick={() => void cargar()}><RefreshCw className="mr-2 size-4" />Actualizar</Button>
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
          <h2 className="text-lg font-semibold">Últimos pagos</h2>
          {overview?.pagos.length ? <div className="mt-4 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b text-muted-foreground"><th className="p-2">Taller</th><th className="p-2">Modalidad</th><th className="p-2">Importe</th><th className="p-2">Estado</th><th className="p-2">Fecha</th></tr></thead><tbody>{overview.pagos.map((p) => <tr key={p.id} className="border-b"><td className="p-2">{p.talleres?.nombre ?? p.taller_id}</td><td className="p-2">{p.modalidad === "mensual" ? "Mensual" : "De por vida"}</td><td className="p-2 tabular-nums">{money(p.importe_centavos)}</td><td className="p-2">{p.estado}</td><td className="p-2">{new Date(p.creado_en).toLocaleString("es-AR")}</td></tr>)}</tbody></table></div> : <p className="mt-3 text-sm text-muted-foreground">Todavía no hay pagos registrados.</p>}
        </section>
      </div>
    </main>
  );
}
