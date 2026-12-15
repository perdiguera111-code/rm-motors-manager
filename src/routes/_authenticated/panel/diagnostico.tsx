import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Activity, FilePlus2, LoaderCircle, Printer, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { miTallerQuery } from "@/lib/taller";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/panel/diagnostico")({
  head: () => ({ meta: [{ title: "Diagnóstico automotor · R&M Motors" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(miTallerQuery),
  component: DiagnosticoPage,
});

type Vehiculo = { id: string; patente: string; marca: string | null; modelo: string | null; anio: number | null; motor: string | null; km: number | null };
type Orden = { id: string; numero: number; vehiculo_id: string | null };
type CasoCompartido = { id: string; codigo_dtc: string; marca: string | null; modelo: string | null; anio: number | null; motor: string | null; sintomas: string; pruebas_realizadas: string | null; solucion: string | null; estado: "resuelto" | "no_resuelto" | "pendiente"; created_at: string };
type CodigoDtc = { codigo: string; descripcion: string; categoria: string };
type Diagnostico = {
  id: string; vehiculo_id: string; orden_id: string | null; kilometraje: number | null;
  sistema: string; sintomas: string; codigos_dtc: string[]; datos_registrados: string[];
  pruebas_realizadas: string | null; diagnostico: string | null; recomendacion: string | null;
  estado: "borrador" | "confirmado" | "resuelto"; created_at: string;
};
const lineas = (value: string) => value.split("\n").map(v => v.trim()).filter(Boolean);

function DiagnosticoPage() {
  const { data: taller } = useSuspenseQuery(miTallerQuery);
  const qc = useQueryClient();
  const [vehiculoId, setVehiculoId] = useState("");
  const [ordenId, setOrdenId] = useState("");
  const [kilometraje, setKilometraje] = useState("");
  const [sistema, setSistema] = useState("General");
  const [sintomas, setSintomas] = useState("");
  const [dtc, setDtc] = useState("");
  const [datos, setDatos] = useState("");
  const [pruebas, setPruebas] = useState("");
  const [resultado, setResultado] = useState("");
  const [recomendacion, setRecomendacion] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [estadoCompartido, setEstadoCompartido] = useState<"resuelto" | "no_resuelto" | "pendiente">("pendiente");

  const vehiculos = useQuery({
    queryKey: ["diagnostico-vehiculos", taller?.id], enabled: !!taller?.id,
    queryFn: async (): Promise<Vehiculo[]> => {
      const { data, error } = await supabase.from("vehiculos")
        .select("id,patente,marca,modelo,anio,motor,km").eq("taller_id", taller!.id).order("patente");
      if (error) throw error;
      return (data ?? []) as Vehiculo[];
    },
  });
  const ordenes = useQuery({
    queryKey: ["diagnostico-ordenes", taller?.id], enabled: !!taller?.id,
    queryFn: async (): Promise<Orden[]> => {
      const { data, error } = await supabase.from("ordenes_trabajo")
        .select("id,numero,vehiculo_id").eq("taller_id", taller!.id)
        .order("fecha_ingreso", { ascending: false }).limit(200);
      if (error) throw error;
      return (data ?? []) as Orden[];
    },
  });
  const registros = useQuery({
    queryKey: ["diagnosticos", taller?.id], enabled: !!taller?.id,
    queryFn: async (): Promise<Diagnostico[]> => {
      const { data, error } = await supabase.from("diagnosticos")
        .select("id,vehiculo_id,orden_id,kilometraje,sistema,sintomas,codigos_dtc,datos_registrados,pruebas_realizadas,diagnostico,recomendacion,estado,created_at")
        .eq("taller_id", taller!.id).order("created_at", { ascending: false }).limit(200);
      if (error) throw error;
      return (data ?? []) as unknown as Diagnostico[];
    },
  });

  const catalogoDtc = useQuery({
    queryKey: ["catalogo-dtc"],
    queryFn: async (): Promise<CodigoDtc[]> => { const { data, error } = await supabase.from("catalogo_dtc").select("codigo,descripcion,categoria").order("codigo"); if (error) throw error; return (data ?? []) as CodigoDtc[]; },
  });
  const casosCompartidos = useQuery({
    queryKey: ["casos-diagnostico-compartidos"],
    queryFn: async (): Promise<CasoCompartido[]> => { const { data, error } = await supabase.from("casos_diagnostico_compartidos").select("id,codigo_dtc,marca,modelo,anio,motor,sintomas,pruebas_realizadas,solucion,estado,created_at").order("created_at", { ascending: false }).limit(300); if (error) throw error; return (data ?? []) as CasoCompartido[]; },
  });

  const guardar = useMutation({
    mutationFn: async () => {
      const km = kilometraje.trim() ? Number(kilometraje) : null;
      if (!vehiculoId) throw new Error("Seleccioná un vehículo.");
      if (sintomas.trim().length < 3) throw new Error("Describí los síntomas del vehículo.");
      if (km !== null && (!Number.isInteger(km) || km < 0)) throw new Error("El kilometraje no es válido.");
      const { error } = await supabase.from("diagnosticos").insert({
        taller_id: taller!.id, vehiculo_id: vehiculoId, orden_id: ordenId || null,
        kilometraje: km, sistema: sistema.trim() || "General", sintomas: sintomas.trim(),
        codigos_dtc: lineas(dtc), datos_registrados: lineas(datos),
        pruebas_realizadas: pruebas.trim() || null, diagnostico: resultado.trim() || null,
        recomendacion: recomendacion.trim() || null, estado: "borrador",
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["diagnosticos", taller?.id] });
      toast.success("Diagnóstico guardado");
      setOrdenId(""); setKilometraje(""); setSistema("General"); setSintomas("");
      setDtc(""); setDatos(""); setPruebas(""); setResultado(""); setRecomendacion("");
    },
    onError: error => toast.error(error instanceof Error ? error.message : "No se pudo guardar el diagnóstico"),
  });

  const compartirCaso = useMutation({
    mutationFn: async (d: Diagnostico) => {
      const codigos = [...new Set(d.codigos_dtc.map((valor) => valor.trim().toUpperCase().match(/[PBCU]\d{4}/i)?.[0]).filter((valor): valor is string => Boolean(valor)))];
      if (!codigos.length) throw new Error("Este diagnóstico no tiene códigos DTC reconocibles para compartir.");
      const v = (vehiculos.data ?? []).find((item) => item.id === d.vehiculo_id);
      const { error } = await supabase.from("casos_diagnostico_compartidos").insert(codigos.map((codigo) => ({
        codigo_dtc: codigo, marca: v?.marca ?? null, modelo: v?.modelo ?? null, anio: v?.anio ?? null, motor: v?.motor ?? null,
        sintomas: d.sintomas, pruebas_realizadas: d.pruebas_realizadas,
        solucion: [d.diagnostico, d.recomendacion].filter(Boolean).join("\n") || null,
        estado: estadoCompartido, taller_origen_id: taller!.id,
      })));
      if (error) throw error;
      return codigos.length;
    },
    onSuccess: async (cantidad) => { await qc.invalidateQueries({ queryKey: ["casos-diagnostico-compartidos"] }); toast.success(`${cantidad} caso(s) técnico(s) compartido(s) sin datos del cliente ni del vehículo identificable.`); },
    onError: (error) => toast.error(error instanceof Error ? error.message : "No se pudo compartir el caso."),
  });

  const cambiarEstado = useMutation({
    mutationFn: async ({ id, estado }: { id: string; estado: Diagnostico["estado"] }) => {
      const { error } = await supabase.from("diagnosticos").update({ estado })
        .eq("id", id).eq("taller_id", taller!.id);
      if (error) throw error;
    },
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: ["diagnosticos", taller?.id] }); toast.success("Estado actualizado"); },
    onError: error => toast.error(error instanceof Error ? error.message : "No se pudo actualizar"),
  });
  const eliminar = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("diagnosticos").delete().eq("id", id).eq("taller_id", taller!.id);
      if (error) throw error;
    },
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: ["diagnosticos", taller?.id] }); toast.success("Registro eliminado"); },
    onError: error => toast.error(error instanceof Error ? error.message : "No se pudo eliminar"),
  });

  const lista = useMemo(() => registros.data ?? [], [registros.data]);
  const mapaVehiculos = useMemo(() => new Map((vehiculos.data ?? []).map(v => [
    v.id, [v.patente, v.marca, v.modelo].filter(Boolean).join(" · "),
  ])), [vehiculos.data]);
  const catalogoFiltrado = (catalogoDtc.data ?? []).filter((item) => {
    const termino = busqueda.trim().toUpperCase();
    if (!termino) return true;
    const [desde, hasta] = item.codigo.split("-");
    const esCodigo = /^[PBCU]\\d{4}$/.test(termino);
    if (esCodigo && desde && hasta && termino[0] === desde[0] && hasta[0] === termino[0]) {
      const numero = Number(termino.slice(1));
      return numero >= Number(desde.slice(1)) && numero <= Number(hasta.slice(1));
    }
    return [item.codigo,item.descripcion,item.categoria].join(" ").toLocaleLowerCase("es").includes(termino.toLocaleLowerCase("es"));
  });
  const casosFiltrados = (casosCompartidos.data ?? []).filter((item) => !busqueda.trim() || [item.codigo_dtc,item.marca ?? "",item.modelo ?? "",item.motor ?? "",item.sintomas,item.pruebas_realizadas ?? "",item.solucion ?? ""].join(" ").toLocaleLowerCase("es").includes(busqueda.trim().toLocaleLowerCase("es")));
  const ordenesVehiculo = (ordenes.data ?? []).filter(o => o.vehiculo_id === vehiculoId);
  const filtrados = lista.filter(d => {
    const texto = [mapaVehiculos.get(d.vehiculo_id) ?? "", d.sistema, d.sintomas, ...d.codigos_dtc].join(" ").toLocaleLowerCase("es");
    return !busqueda.trim() || texto.includes(busqueda.trim().toLocaleLowerCase("es"));
  });

  return <div className="space-y-5">
    <header>
      <h1 className="font-display text-2xl font-bold">Diagnóstico automotor</h1>
      <p className="text-sm text-muted-foreground">Registrá fallas, códigos DTC, mediciones, pruebas y conclusiones por vehículo u orden de trabajo.</p>
    </header>

    <section className="space-y-3 rounded-xl border bg-card p-4">
      <h2 className="flex items-center gap-2 font-semibold"><FilePlus2 className="size-4"/> Nuevo registro de diagnóstico</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="space-y-1 text-sm">Vehículo<select className="h-10 w-full rounded-md border bg-background px-3" value={vehiculoId} onChange={e => { setVehiculoId(e.target.value); setOrdenId(""); }}><option value="">Seleccionar vehículo</option>{(vehiculos.data ?? []).map(v => <option key={v.id} value={v.id}>{[v.patente,v.marca,v.modelo].filter(Boolean).join(" · ")}</option>)}</select></label>
        <label className="space-y-1 text-sm">Orden relacionada (opcional)<select className="h-10 w-full rounded-md border bg-background px-3" value={ordenId} onChange={e => setOrdenId(e.target.value)}><option value="">Sin orden</option>{ordenesVehiculo.map(o => <option key={o.id} value={o.id}>Orden #{o.numero}</option>)}</select></label>
        <label className="space-y-1 text-sm">Kilometraje<Input type="number" min="0" step="1" value={kilometraje} onChange={e => setKilometraje(e.target.value)} placeholder="Km actuales"/></label>
        <label className="space-y-1 text-sm">Sistema / módulo<Input value={sistema} onChange={e => setSistema(e.target.value)} placeholder="Motor, ABS, transmisión…"/></label>
        <label className="space-y-1 text-sm sm:col-span-2">Síntomas y motivo de consulta<textarea className="min-h-20 w-full rounded-md border bg-background px-3 py-2" value={sintomas} onChange={e => setSintomas(e.target.value)} placeholder="Describir qué manifiesta el vehículo…"/></label>
        <label className="space-y-1 text-sm">Códigos DTC (uno por línea)<textarea className="min-h-24 w-full rounded-md border bg-background px-3 py-2 font-mono text-sm" value={dtc} onChange={e => setDtc(e.target.value)} placeholder={"P0300 — Fallos de combustión aleatorios\nP0171 — Mezcla pobre"}/></label>
        <label className="space-y-1 text-sm">Datos registrados / valores en vivo<textarea className="min-h-24 w-full rounded-md border bg-background px-3 py-2 font-mono text-sm" value={datos} onChange={e => setDatos(e.target.value)} placeholder={"RPM: 780\nECT: 92 °C\nMAP: 35 kPa\nSTFT: +3 %"} /></label>
        <label className="space-y-1 text-sm">Pruebas realizadas<textarea className="min-h-20 w-full rounded-md border bg-background px-3 py-2" value={pruebas} onChange={e => setPruebas(e.target.value)} placeholder="Mediciones, inspecciones, pruebas eléctricas…"/></label>
        <label className="space-y-1 text-sm">Diagnóstico / conclusión<textarea className="min-h-20 w-full rounded-md border bg-background px-3 py-2" value={resultado} onChange={e => setResultado(e.target.value)} placeholder="Causa probable o confirmada…"/></label>
        <label className="space-y-1 text-sm">Recomendación<textarea className="min-h-20 w-full rounded-md border bg-background px-3 py-2" value={recomendacion} onChange={e => setRecomendacion(e.target.value)} placeholder="Reparación sugerida y próximos pasos…"/></label>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">Los valores se guardan como registro técnico; la conexión directa a un escáner OBD requiere una integración de hardware compatible.</p>
        <Button disabled={guardar.isPending || !vehiculoId} onClick={() => guardar.mutate()}>{guardar.isPending ? "Guardando…" : "Guardar diagnóstico"}</Button>
      </div>
    </section>

    <section className="space-y-3 rounded-xl border bg-card p-4">
      <div><h2 className="font-semibold">Biblioteca colaborativa de fallas</h2><p className="text-xs text-muted-foreground">Casos compartidos de forma anónima por talleres participantes. Una coincidencia no confirma una reparación: compará motor, síntomas y pruebas.</p></div>
      <div className="flex flex-wrap items-center gap-2"><label htmlFor="estado-compartido" className="text-sm">Estado del caso que vas a compartir</label><select id="estado-compartido" className="h-9 rounded-md border bg-background px-2 text-sm" value={estadoCompartido} onChange={(e) => setEstadoCompartido(e.target.value as typeof estadoCompartido)}><option value="pendiente">Pendiente de solución</option><option value="no_resuelto">No se resolvió</option><option value="resuelto">Resuelto</option></select></div>
      {catalogoDtc.isLoading ? <p className="text-sm text-muted-foreground">Cargando catálogo DTC…</p> : <div className="space-y-2"><h3 className="text-sm font-semibold">Familias de códigos conocidas</h3>{catalogoFiltrado.map((item) => <div key={item.codigo} className="rounded-lg border p-3"><p className="font-mono text-sm font-bold">{item.codigo}</p><p className="text-sm">{item.descripcion}</p><p className="text-xs text-muted-foreground">{item.categoria}</p></div>)}</div>}
      <div className="space-y-2"><h3 className="text-sm font-semibold">Experiencias de otros talleres</h3>{casosCompartidos.isLoading ? <p className="text-sm text-muted-foreground">Buscando casos compartidos…</p> : casosFiltrados.length ? casosFiltrados.slice(0,30).map((caso) => <article key={caso.id} className="rounded-lg border p-3"><div className="flex flex-wrap items-center justify-between gap-2"><p className="font-mono font-bold">{caso.codigo_dtc}</p><span className="rounded-full bg-muted px-2 py-1 text-xs">{caso.estado === "resuelto" ? "Resuelto" : caso.estado === "no_resuelto" ? "No resuelto" : "Pendiente"}</span></div><p className="mt-1 text-sm font-medium">{[caso.marca,caso.modelo,caso.anio,caso.motor].filter(Boolean).join(" · ") || "Vehículo no especificado"}</p><p className="mt-1 text-sm">{caso.sintomas}</p>{caso.pruebas_realizadas && <p className="mt-1 text-xs text-muted-foreground"><b>Pruebas:</b> {caso.pruebas_realizadas}</p>}{caso.solucion && <p className="mt-1 text-sm"><b>Solución / conclusión:</b> {caso.solucion}</p>}</article>) : <p className="text-sm text-muted-foreground">Todavía no hay casos compartidos que coincidan con la búsqueda.</p>}</div>
    </section>

    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Historial de diagnósticos</h2><span className="text-xs text-muted-foreground">{filtrados.length} registros</span></div>
      <div className="relative"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"/><Input className="pl-9" placeholder="Buscar patente, sistema, síntoma o DTC…" value={busqueda} onChange={e => setBusqueda(e.target.value)}/></div>
      {registros.isLoading ? <div className="flex justify-center p-8"><LoaderCircle className="size-5 animate-spin"/></div> : registros.error ? <p role="alert" className="rounded-lg border border-destructive/40 p-4 text-sm text-destructive">{String(registros.error)}</p> : !filtrados.length ? <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">Todavía no hay diagnósticos registrados.</div> : <div className="space-y-3">{filtrados.map(d => <article key={d.id} className="space-y-3 rounded-xl border bg-card p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div><h3 className="font-semibold">{mapaVehiculos.get(d.vehiculo_id) ?? "Vehículo"}</h3><p className="text-xs text-muted-foreground">{d.sistema} · {new Date(d.created_at).toLocaleString("es-AR")}{d.kilometraje !== null ? " · " + d.kilometraje.toLocaleString("es-AR") + " km" : ""}</p></div>
          <select aria-label="Estado del diagnóstico" className="h-9 rounded-md border bg-background px-2 text-xs" value={d.estado} onChange={e => cambiarEstado.mutate({ id: d.id, estado: e.target.value as Diagnostico["estado"] })}><option value="borrador">Borrador</option><option value="confirmado">Confirmado</option><option value="resuelto">Resuelto</option></select>
        </div>
        <p className="text-sm">{d.sintomas}</p>
        {!!d.codigos_dtc.length && <div className="flex flex-wrap gap-2">{d.codigos_dtc.map((code,i) => <span key={i} className="rounded-md bg-muted px-2 py-1 font-mono text-xs">{code}</span>)}</div>}
        {!!d.datos_registrados.length && <div className="rounded-lg bg-muted/50 p-3"><p className="mb-1 text-xs font-semibold">Datos registrados</p><ul className="grid gap-1 text-xs sm:grid-cols-2">{d.datos_registrados.map((v,i) => <li key={i}>{v}</li>)}</ul></div>}
        {d.pruebas_realizadas && <p className="text-sm"><b>Pruebas:</b> {d.pruebas_realizadas}</p>}
        {d.diagnostico && <p className="text-sm"><b>Conclusión:</b> {d.diagnostico}</p>}
        {d.recomendacion && <p className="text-sm"><b>Recomendación:</b> {d.recomendacion}</p>}
        <div className="flex flex-wrap justify-end gap-2 border-t pt-2"><Button size="sm" variant="outline" onClick={() => window.print()}><Printer className="size-3.5"/> Imprimir</Button><Button size="sm" variant="outline" disabled={compartirCaso.isPending || !d.codigos_dtc.length} onClick={() => compartirCaso.mutate(d)}>{compartirCaso.isPending ? "Compartiendo…" : "Compartir caso anónimo"}</Button><Button size="sm" variant="ghost" disabled={eliminar.isPending} onClick={() => { if (window.confirm("¿Eliminar este diagnóstico?")) eliminar.mutate(d.id); }}><Trash2 className="size-3.5 text-destructive"/> Eliminar</Button></div>
      </article>)}</div>}
    </section>
    <p className="text-xs text-muted-foreground"><Activity className="mr-1 inline size-3"/> Este módulo conserva el historial técnico del taller. No sustituye las pruebas de confirmación ni el criterio del técnico.</p>
  </div>;
}
