import { createFileRoute, notFound } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { MapPin, MessageCircle, Wrench, Clock3, ShieldCheck, Camera, ClipboardCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { getHistorialPublico } from "@/lib/historial.functions";
import { solicitarRevisionGarantia } from "@/lib/garantias.functions";
import { linkWhatsApp } from "@/lib/whatsapp";

export const Route = createFileRoute("/historial/$token")({
  loader: async ({ params }) => {
    const h = await getHistorialPublico({ data: { token: params.token } }).catch(() => null);
    if (!h) throw notFound();
    return h;
  },
  head: ({ loaderData }) => {
    const t = loaderData ? `${loaderData.vehiculo.patente} · Historial en ${loaderData.taller.nombre}` : "Historial del vehículo · R&M Motors";
    const d = "Seguimiento de reparación e historial de servicio del vehículo.";
    return { meta: [{ title: t }, { name: "description", content: d }, { property: "og:title", content: t }, { property: "og:description", content: d }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] };
  },
  component: Historial,
  errorComponent: () => <Mensaje texto="No se pudo cargar el historial. Probá de nuevo en un rato." />,
  notFoundComponent: () => <Mensaje texto="Este código QR no corresponde a ningún vehículo." />,
});

const ESTADOS: Record<string, string> = {
  recibido: "Vehículo recibido",
  diagnostico: "En diagnóstico",
  esperando_autorizacion: "Esperando autorización",
  esperando_repuestos: "Esperando repuestos",
  reparacion: "En reparación",
  pruebas: "En pruebas",
  listo_para_retirar: "Listo para retirar",
  completado: "Trabajo completado",
  entregado: "Entregado",
  cancelado: "Cancelado",
  pendiente: "Pendiente",
  en_proceso: "En proceso",
  terminado: "Terminado",
  no_realizado: "No realizado",
};
const ESTADO_GARANTIA: Record<string, string> = {
  vigente: "Garantía vigente",
  vencida: "Garantía vencida",
  sin_garantia: "Sin garantía registrada",
};

function fechaAR(value: string | null) {
  if (!value) return null;
  const date = new Date(value.length === 10 ? `${value}T12:00:00` : value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("es-AR", { day: "2-digit", month: "long", year: "numeric" });
}
function fechaHoraAR(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" });
}

function Mensaje({ texto }: { texto: string }) {
  return <div className="grid min-h-screen place-items-center p-6 text-center text-muted-foreground">{texto}</div>;
}

function Historial() {
  const { taller, vehiculo, trabajos, seguimiento, garantias } = Route.useLoaderData();
  const router = useRouter();
  useEffect(() => {
    const timer = window.setInterval(() => { void router.invalidate(); }, 15000);
    return () => window.clearInterval(timer);
  }, [router]);
  const { token } = Route.useParams();
  const wa = linkWhatsApp(taller.telefono, `Hola, te escribo por mi vehículo patente ${vehiculo.patente}.`);
  const lista = [...trabajos].sort((a, b) => b.fecha.localeCompare(a.fecha));
  const [reclamoAbierto, setReclamoAbierto] = useState<string | null>(null);
  const [descripciones, setDescripciones] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState<string | null>(null);
  const [enviados, setEnviados] = useState<Record<string, string>>({});
  const [errores, setErrores] = useState<Record<string, string>>({});

  async function enviarReclamo(event: React.FormEvent<HTMLFormElement>, certificadoId: string) {
    event.preventDefault();
    const descripcion = descripciones[certificadoId] ?? "";
    setEnviando(certificadoId);
    setErrores((actual) => ({ ...actual, [certificadoId]: "" }));
    try {
      const result = await solicitarRevisionGarantia({ data: { token, certificadoId, descripcion } });
      setEnviados((actual) => ({ ...actual, [certificadoId]: result.id }));
      setDescripciones((actual) => ({ ...actual, [certificadoId]: "" }));
      setReclamoAbierto(null);
    } catch (error) {
      setErrores((actual) => ({
        ...actual,
        [certificadoId]: error instanceof Error ? error.message : "No se pudo enviar la solicitud.",
      }));
    } finally {
      setEnviando(null);
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="bg-sidebar text-sidebar-foreground">
        <div className="mx-auto max-w-2xl space-y-4 px-5 py-6">
          <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3">
            {taller.logoUrl ? <img src={taller.logoUrl} alt={`Logo de ${taller.nombre}`} className="size-14 rounded-xl object-cover" /> : <div className="grid size-14 place-items-center rounded-xl bg-sidebar-primary text-sidebar-primary-foreground"><Wrench className="size-6" /></div>}
            <div className="min-w-0">
              <h1 className="truncate font-display text-xl font-bold text-sidebar-accent-foreground">{taller.nombre}</h1>
              {taller.direccion && <p className="flex items-center gap-1 truncate text-sm"><MapPin className="size-3.5 shrink-0" />{taller.direccion}</p>}
            </div>
          </div>
          {wa && <a href={wa} target="_blank" rel="noreferrer" className="flex h-12 items-center justify-center gap-2 rounded-xl bg-[#25D366] font-semibold text-white"><MessageCircle className="size-5" /> Escribir por WhatsApp</a>}
        </div>
      </header>
      <main className="mx-auto max-w-2xl space-y-5 px-5 py-6">
        <section className="rounded-xl border bg-card p-5">
          <span className="inline-block rounded-md border-2 border-foreground px-3 py-1 font-mono text-2xl font-bold tracking-widest">{vehiculo.patente}</span>
          {vehiculo.fotoUrl && <img src={vehiculo.fotoUrl} alt={`Foto del vehículo ${vehiculo.patente}`} className="mt-4 max-h-72 w-full rounded-xl border object-cover" />}
          <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[["Marca", vehiculo.marca], ["Modelo", vehiculo.modelo], ["Año", vehiculo.anio], ["Motor", vehiculo.motor], ["Tipo", vehiculo.tipo], ["Uso", vehiculo.uso], ["Kilometraje", vehiculo.km != null ? `${vehiculo.km.toLocaleString("es-AR")} km` : null]].map(([l, val]) => (
              <div key={String(l)} className="min-w-0"><dt className="text-xs text-muted-foreground">{l}</dt><dd className="truncate font-medium">{val ?? "—"}</dd></div>
            ))}
          </dl>
        </section>

        {seguimiento && (
          <section className="space-y-3 rounded-xl border-2 border-primary/30 bg-card p-5">
            <div className="flex items-center justify-between gap-2">
              <div><p className="text-xs font-semibold uppercase tracking-wide text-primary">Seguimiento en tiempo real</p><h2 className="font-display text-xl font-bold">Orden #{seguimiento.numero}</h2></div>
              <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">{ESTADOS[seguimiento.estado] ?? seguimiento.estado}</span>
            </div>
            <p className="flex items-center gap-2 text-xs text-muted-foreground"><Clock3 className="size-3.5" />Última actualización: {fechaHoraAR(seguimiento.actualizado_en)} · Se actualiza automáticamente cada 15 segundos.</p>
            {seguimiento.fecha_estimada_entrega && <p className="rounded-lg bg-muted p-3 text-sm"><strong>Fecha estimada informada por el taller:</strong> {fechaHoraAR(seguimiento.fecha_estimada_entrega)}</p>}
            {seguimiento.trabajos.length > 0 && (
              <ul className="space-y-3 border-l-2 border-primary/20 pl-4">
                {seguimiento.trabajos.map((trabajo, index) => (
                  <li key={index} className="relative">
                    <span className="absolute -left-[22px] top-1.5 size-2.5 rounded-full bg-primary" />
                    <p className="text-sm font-medium">{trabajo.descripcion}</p>
                    <p className="text-xs text-muted-foreground">{ESTADOS[trabajo.estado] ?? trabajo.estado}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {garantias.length > 0 && (
          <section className="space-y-3">
            <h2 className="flex items-center gap-2 font-display text-lg font-bold"><ShieldCheck className="size-5" /> Garantías de reparaciones</h2>
            {garantias.map((garantia) => (
              <article key={garantia.id} className="space-y-3 rounded-xl border bg-card p-4">
                <div className="flex items-start justify-between gap-3">
                  <div><h3 className="font-semibold">{garantia.descripcion}</h3>{garantia.trabajo_descripcion && <p className="mt-1 text-xs text-muted-foreground">Trabajo: {garantia.trabajo_descripcion} · OT #{garantia.orden_numero}</p>}{garantia.estado_proceso && <p className="mt-1 text-xs font-medium text-primary">Estado del trabajo: {ESTADOS[garantia.estado_proceso] ?? garantia.estado_proceso}</p>}</div>
                  <span className="shrink-0 rounded-full bg-accent px-2.5 py-1 text-xs font-semibold">{ESTADO_GARANTIA[garantia.estado]}</span>
                </div>
                <dl className="grid grid-cols-2 gap-3 text-sm">
                  <div><dt className="text-xs text-muted-foreground">Inicio</dt><dd>{fechaAR(garantia.fecha_inicio)}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">Vencimiento</dt><dd>{fechaAR(garantia.fecha_vencimiento) ?? "No aplica"}</dd></div>
                </dl>
                {garantia.aplica && <p className="whitespace-pre-wrap rounded-lg bg-muted p-3 text-sm">{garantia.condiciones}</p>}
                {garantia.evidencias.length > 0 && (
                  <div className="space-y-2">
                    <p className="flex items-center gap-2 text-xs font-semibold text-muted-foreground"><Camera className="size-3.5" /> Fotos compartidas por el taller</p>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {garantia.evidencias.map((foto, index) => (
                        <a key={index} href={foto.url} target="_blank" rel="noreferrer" className="overflow-hidden rounded-lg border">
                          <img src={foto.url} alt={foto.leyenda} className="aspect-square w-full object-cover" />
                          <p className="p-2 text-xs">{foto.fase}: {foto.leyenda}</p>
                        </a>
                      ))}
                    </div>
                  </div>
                )}
                {garantia.aplica && (
                  <div className="border-t pt-3">
                    {enviados[garantia.id] ? (
                      <p className="flex items-start gap-2 text-sm text-green-700"><ClipboardCheck className="mt-0.5 size-4 shrink-0" />Solicitud enviada. El taller revisará tu caso. Número: {enviados[garantia.id]?.slice(0, 8)}</p>
                    ) : (
                      <>
                        <Button type="button" size="sm" variant="outline" onClick={() => setReclamoAbierto(reclamoAbierto === garantia.id ? null : garantia.id)}>
                          Solicitar revisión de esta garantía
                        </Button>
                        {reclamoAbierto === garantia.id && (
                          <form className="mt-3 space-y-2" onSubmit={(event) => enviarReclamo(event, garantia.id)}>
                            <label className="text-sm font-medium" htmlFor={`reclamo-${garantia.id}`}>Contanos qué problema presenta la reparación</label>
                            <Textarea id={`reclamo-${garantia.id}`} rows={4} minLength={15} maxLength={3000} required value={descripciones[garantia.id] ?? ""} onChange={(event) => setDescripciones((actual) => ({ ...actual, [garantia.id]: event.target.value }))} placeholder="Describí cuándo apareció el problema y qué síntomas presenta…" />
                            <p className="text-xs text-muted-foreground">La solicitud será revisada por una persona del taller. El envío no implica aprobación automática de la garantía.</p>
                            {errores[garantia.id] && <p className="text-sm text-destructive">{errores[garantia.id]}</p>}
                            <Button type="submit" disabled={enviando === garantia.id || (descripciones[garantia.id] ?? "").trim().length < 15}>
                              {enviando === garantia.id ? "Enviando…" : "Enviar solicitud"}
                            </Button>
                          </form>
                        )}
                      </>
                    )}
                  </div>
                )}
              </article>
            ))}
          </section>
        )}

        <section>
          <h2 className="mb-3 font-display text-lg font-bold">Historial de servicio</h2>
          {lista.length === 0 ? (
            <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">Todavía no hay trabajos registrados.</p>
          ) : (
            <ol className="relative space-y-4 border-l-2 border-primary/30 pl-5">
              {lista.map((t) => (
                <li key={t.numero} className="relative rounded-xl border bg-card p-4">
                  <span className="absolute -left-[29px] top-5 size-3 rounded-full bg-primary" />
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                    <p className="font-semibold">{fechaAR(t.fecha)}{t.km != null && <span className="font-normal text-muted-foreground"> · {t.km.toLocaleString("es-AR")} km</span>}</p>
                    <span className="shrink-0 self-start rounded-full bg-accent px-2.5 py-0.5 text-xs font-medium text-accent-foreground">{ESTADOS[t.estado] ?? t.estado}</span>
                  </div>
                  {t.descripcion && <p className="mt-1 text-sm">{t.descripcion}</p>}
                  {t.items.length > 0 && <ul className="mt-2 list-disc pl-5 text-sm text-muted-foreground">{t.items.map((item, index) => <li key={index}>{item}</li>)}</ul>}
                </li>
              ))}
            </ol>
          )}
        </section>
        <p className="text-center text-xs text-muted-foreground">Gestionado con R&M Motors</p>
      </main>
    </div>
  );
}
