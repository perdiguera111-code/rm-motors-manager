import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  ClipboardList, Plus, Car, CalendarDays, Gauge, ArrowRight, LoaderCircle,
  Clock3, History, Wrench, Save, CalendarClock, Receipt, Printer, Trash2, MessageCircle, ClipboardPaste,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { miTallerQuery } from "@/lib/taller";
import { puedeCambiarEstadoOrden, type EstadoOrden } from "@/lib/ordenes-trabajo";
import { interpretarMensajeWhatsApp } from "@/lib/importar-whatsapp";
import {
  ETIQUETAS_ESTADO_REPARACION,
  puedeCambiarEstadoReparacion,
  type EstadoReparacion,
} from "@/lib/seguimiento";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/panel/ordenes")({
  head: () => ({ meta: [{ title: "Órdenes de Trabajo · R&M Motors" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(miTallerQuery),
  component: OrdenesPage,
});

type Vehiculo = { id: string; patente: string; marca: string | null; modelo: string | null; km: number | null; cliente_id: string | null };
type Orden = {
  id: string; numero: number; estado: string; descripcion: string | null;
  fecha_ingreso: string; fecha_entrega: string | null; fecha_estimada_entrega: string | null;
  estado_actualizado_en: string; km_ingreso: number | null; total: number;
  vehiculo_id: string | null; cliente_id: string | null;
};
type PresupuestoItem = { id: string; orden_id: string; tipo: string; descripcion: string; cantidad: number; precio_unitario: number };
type Reparacion = {
  id: string; orden_id: string; descripcion: string; descripcion_publica: string;
  notas_internas: string | null; estado: EstadoReparacion; posicion: number;
};
type EventoEstado = {
  id: string; orden_id?: string; trabajo_id?: string;
  estado_anterior: string | null; estado_nuevo: string; ocurrido_en: string; actor_id: string | null;
};
const LABEL: Record<string, string> = {
  recibido: "Vehículo recibido", diagnostico: "En diagnóstico",
  esperando_autorizacion: "Esperando autorización", reparacion: "En reparación",
  esperando_repuestos: "Esperando repuestos", pruebas: "En pruebas",
  listo_para_retirar: "Listo para retirar", completado: "Completado",
  entregado: "Entregado", cancelado: "Cancelado", pendiente: "Pendiente",
};
const ESTADOS: EstadoOrden[] = [
  "recibido", "diagnostico", "esperando_autorizacion", "reparacion",
  "esperando_repuestos", "pruebas", "listo_para_retirar", "completado", "entregado", "cancelado",
];
const ESTADOS_REPARACION: EstadoReparacion[] = [
  "recibido", "diagnostico", "esperando_autorizacion", "esperando_repuestos",
  "reparacion", "pruebas", "listo_para_retirar", "entregado", "no_realizado",
];

function aFechaLocalInput(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ""
    : new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}
function fechaHora(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" });
}

function OrdenesPage() {
  const { data: taller } = useSuspenseQuery(miTallerQuery);
  const qc = useQueryClient();
  const [crearAbierto, setCrearAbierto] = useState(false);
  const [vehiculoId, setVehiculoId] = useState("");
  const [km, setKm] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [etaPorOrden, setEtaPorOrden] = useState<Record<string, string>>({});
  const [ordenParaTrabajo, setOrdenParaTrabajo] = useState<Orden | null>(null);
  const [descripcionTrabajo, setDescripcionTrabajo] = useState("");
  const [descripcionPublica, setDescripcionPublica] = useState("");
  const [notasInternas, setNotasInternas] = useState("");
  const [ordenParaPresupuesto, setOrdenParaPresupuesto] = useState<Orden | null>(null);
  const [itemTipo, setItemTipo] = useState("mano_obra");
  const [itemDescripcion, setItemDescripcion] = useState("");
  const [itemCantidad, setItemCantidad] = useState("1");
  const [itemPrecio, setItemPrecio] = useState("");
  const [importarWhatsAppAbierto, setImportarWhatsAppAbierto] = useState(false);
  const [textoWhatsApp, setTextoWhatsApp] = useState("");
  const conceptosWhatsApp = useMemo(() => interpretarMensajeWhatsApp(textoWhatsApp), [textoWhatsApp]);

  const ordenesQuery = useQuery({
    queryKey: ["ordenes-trabajo", taller?.id],
    enabled: Boolean(taller?.id),
    queryFn: async (): Promise<Orden[]> => {
      const { data, error } = await supabase.from("ordenes_trabajo").select("*").eq("taller_id", taller!.id).order("fecha_ingreso", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Orden[];
    },
  });
  const vehiculosQuery = useQuery({
    queryKey: ["vehiculos-ordenes", taller?.id],
    enabled: Boolean(taller?.id),
    queryFn: async (): Promise<Vehiculo[]> => {
      const { data, error } = await supabase.from("vehiculos").select("id,patente,marca,modelo,km,cliente_id").eq("taller_id", taller!.id).order("patente");
      if (error) throw error;
      return (data ?? []) as Vehiculo[];
    },
  });
  const reparacionesQuery = useQuery({
    queryKey: ["trabajos-orden", taller?.id],
    enabled: Boolean(taller?.id),
    queryFn: async (): Promise<Reparacion[]> => {
      const { data, error } = await supabase.from("trabajos_orden").select("*").eq("taller_id", taller!.id).order("posicion");
      if (error) throw error;
      return (data ?? []) as Reparacion[];
    },
  });
  const itemsQuery = useQuery({
    queryKey: ["orden-items", taller?.id],
    enabled: Boolean(taller?.id),
    queryFn: async (): Promise<PresupuestoItem[]> => {
      const { data, error } = await supabase.from("orden_items").select("id,orden_id,tipo,descripcion,cantidad,precio_unitario").eq("taller_id", taller!.id).order("created_at");
      if (error) throw error;
      return (data ?? []) as PresupuestoItem[];
    },
  });
  const historialOrdenesQuery = useQuery({
    queryKey: ["historial-estados-orden", taller?.id],
    enabled: Boolean(taller?.id),
    queryFn: async (): Promise<EventoEstado[]> => {
      const { data, error } = await supabase.from("historial_estados_orden").select("*").eq("taller_id", taller!.id).order("ocurrido_en", { ascending: false });
      if (error) throw error;
      return (data ?? []) as EventoEstado[];
    },
  });
  const perfilesQuery = useQuery({
    queryKey: ["perfiles-taller", taller?.id],
    enabled: Boolean(taller?.id),
    queryFn: async (): Promise<{ user_id: string; nombre: string | null }[]> => {
      const { data, error } = await supabase.from("perfiles_usuarios").select("user_id,nombre").eq("taller_id", taller!.id);
      if (error) throw error;
      return data ?? [];
    },
  });
  const historialReparacionesQuery = useQuery({
    queryKey: ["historial-estados-reparacion", taller?.id],
    enabled: Boolean(taller?.id),
    queryFn: async (): Promise<EventoEstado[]> => {
      const { data, error } = await supabase.from("historial_estados_trabajo").select("*").eq("taller_id", taller!.id).order("ocurrido_en", { ascending: false });
      if (error) throw error;
      return (data ?? []) as EventoEstado[];
    },
  });

  const vehiculos = useMemo(() => new Map((vehiculosQuery.data ?? []).map((v) => [v.id, v])), [vehiculosQuery.data]);
  const nombresUsuarios = useMemo(
    () => new Map((perfilesQuery.data ?? []).map((perfil) => [perfil.user_id, perfil.nombre || "Usuario del taller"])),
    [perfilesQuery.data],
  );
  const itemsPorOrden = useMemo(() => {
    const agrupados = new Map<string, PresupuestoItem[]>();
    for (const item of itemsQuery.data ?? []) {
      const lista = agrupados.get(item.orden_id) ?? [];
      lista.push(item);
      agrupados.set(item.orden_id, lista);
    }
    return agrupados;
  }, [itemsQuery.data]);
  const reparacionesPorOrden = useMemo(() => {
    const agrupadas = new Map<string, Reparacion[]>();
    for (const trabajo of reparacionesQuery.data ?? []) {
      const actuales = agrupadas.get(trabajo.orden_id) ?? [];
      actuales.push(trabajo);
      agrupadas.set(trabajo.orden_id, actuales);
    }
    return agrupadas;
  }, [reparacionesQuery.data]);

  const crear = useMutation({
    mutationFn: async () => {
      const v = vehiculos.get(vehiculoId);
      if (!v) throw new Error("Elegí un vehículo válido");
      const kilometraje = km.trim() ? Number(km) : v.km;
      if (kilometraje !== null && (!Number.isFinite(kilometraje) || kilometraje < 0)) throw new Error("Kilometraje inválido");
      const { error } = await supabase.from("ordenes_trabajo").insert({
        taller_id: taller!.id, cliente_id: v.cliente_id, vehiculo_id: v.id,
        km_ingreso: kilometraje, descripcion: descripcion.trim() || null, estado: "recibido",
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["ordenes-trabajo", taller?.id] });
      await qc.invalidateQueries({ queryKey: ["historial-estados-orden", taller?.id] });
      toast.success("Orden de trabajo creada");
      setCrearAbierto(false); setVehiculoId(""); setKm(""); setDescripcion("");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo crear la orden"),
  });

  const cambiarEstado = useMutation({
    mutationFn: async ({ orden, estado }: { orden: Orden; estado: EstadoOrden }) => {
      const actual = ESTADOS.includes(orden.estado as EstadoOrden) ? orden.estado as EstadoOrden : orden.estado === "pendiente" ? "recibido" : null;
      if (!actual || !puedeCambiarEstadoOrden(actual, estado)) throw new Error("Cambio de estado no permitido");
      const lineas = reparacionesPorOrden.get(orden.id) ?? [];
      if (estado === "listo_para_retirar") {
        const pendientes = lineas.filter((linea) => !["listo_para_retirar", "entregado", "no_realizado"].includes(linea.estado));
        if (pendientes.length > 0) throw new Error("No se puede marcar lista: quedan reparaciones sin probar o finalizar");
      }
      if (estado === "entregado") {
        const pendientes = lineas.filter((linea) => linea.estado !== "entregado" && linea.estado !== "no_realizado");
        if (pendientes.length > 0) throw new Error("No se puede entregar: quedan reparaciones sin finalizar");
      }
      const { error } = await supabase.from("ordenes_trabajo").update({
        estado, ...(estado === "entregado" ? { fecha_entrega: new Date().toISOString() } : {}),
      }).eq("id", orden.id).eq("taller_id", taller!.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["ordenes-trabajo", taller?.id] });
      await qc.invalidateQueries({ queryKey: ["historial-estados-orden", taller?.id] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo cambiar el estado"),
  });

  const guardarEta = useMutation({
    mutationFn: async (orden: Orden) => {
      const value = etaPorOrden[orden.id] ?? (orden.fecha_estimada_entrega ? aFechaLocalInput(orden.fecha_estimada_entrega) : "");
      const fecha = value ? new Date(value).toISOString() : null;
      const { error } = await supabase.from("ordenes_trabajo").update({ fecha_estimada_entrega: fecha })
        .eq("id", orden.id).eq("taller_id", taller!.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["ordenes-trabajo", taller?.id] });
      toast.success("Fecha estimada guardada");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo guardar la fecha"),
  });

  const crearReparacion = useMutation({
    mutationFn: async () => {
      if (!ordenParaTrabajo) throw new Error("No hay una orden seleccionada");
      const publica = descripcionPublica.trim();
      const interna = descripcionTrabajo.trim();
      if (!publica || !interna) throw new Error("Completá la descripción pública y el detalle interno");
      const lineas = reparacionesPorOrden.get(ordenParaTrabajo.id) ?? [];
      const { error } = await supabase.from("trabajos_orden").insert({
        taller_id: taller!.id, orden_id: ordenParaTrabajo.id,
        descripcion: interna, descripcion_publica: publica,
        notas_internas: notasInternas.trim() || null,
        estado: "recibido", posicion: lineas.length,
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["trabajos-orden", taller?.id] });
      await qc.invalidateQueries({ queryKey: ["historial-estados-reparacion", taller?.id] });
      toast.success("Reparación agregada a la orden");
      setOrdenParaTrabajo(null); setDescripcionTrabajo(""); setDescripcionPublica(""); setNotasInternas("");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo agregar la reparación"),
  });

  const guardarItemPresupuesto = useMutation({
    mutationFn: async () => {
      if (!ordenParaPresupuesto) throw new Error("Seleccioná una orden.");
      const descripcion = itemDescripcion.trim();
      const cantidad = Number(itemCantidad);
      const precio = Number(itemPrecio);
      if (!descripcion) throw new Error("Ingresá la descripción del concepto.");
      if (!Number.isFinite(cantidad) || cantidad <= 0 || !Number.isFinite(precio) || precio < 0) throw new Error("Revisá la cantidad y el precio unitario.");
      const { error } = await supabase.from("orden_items").insert({
        taller_id: taller!.id, orden_id: ordenParaPresupuesto.id, tipo: itemTipo,
        descripcion, cantidad, precio_unitario: precio,
      });
      if (error) throw error;
      const { data: items, error: readError } = await supabase.from("orden_items").select("cantidad,precio_unitario").eq("orden_id", ordenParaPresupuesto.id).eq("taller_id", taller!.id);
      if (readError) throw new Error("El concepto se guardó, pero no se pudo recalcular el total. Actualizá la pantalla para revisar el presupuesto.");
      const total = (items ?? []).reduce((sum, item) => sum + Number(item.cantidad) * Number(item.precio_unitario), 0);
      const { error: totalError } = await supabase.from("ordenes_trabajo").update({ total }).eq("id", ordenParaPresupuesto.id).eq("taller_id", taller!.id);
      if (totalError) throw new Error("El concepto se guardó, pero no se pudo actualizar el total de la orden.");
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["orden-items", taller?.id] });
      await qc.invalidateQueries({ queryKey: ["ordenes-trabajo", taller?.id] });
      setOrdenParaPresupuesto(null); setItemDescripcion(""); setItemCantidad("1"); setItemPrecio("");
      toast.success("Concepto agregado al presupuesto.");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo guardar el concepto."),
  });

  const importarConceptosWhatsApp = useMutation({
    mutationFn: async () => {
      if (!ordenParaPresupuesto) throw new Error("Seleccioná una orden.");
      if (conceptosWhatsApp.length === 0) throw new Error("No encontré conceptos con importes. Revisá el texto pegado.");
      const { error } = await supabase.from("orden_items").insert(conceptosWhatsApp.map((item) => ({
        taller_id: taller!.id,
        orden_id: ordenParaPresupuesto.id,
        tipo: item.tipo,
        descripcion: item.descripcion,
        cantidad: item.cantidad,
        precio_unitario: item.precioUnitario,
      })));
      if (error) throw error;
      const { data: items, error: readError } = await supabase.from("orden_items").select("cantidad,precio_unitario").eq("orden_id", ordenParaPresupuesto.id).eq("taller_id", taller!.id);
      if (readError) throw new Error("Los conceptos se guardaron, pero no se pudo recalcular el total. Actualizá la pantalla.");
      const total = (items ?? []).reduce((sum, item) => sum + Number(item.cantidad) * Number(item.precio_unitario), 0);
      const { error: totalError } = await supabase.from("ordenes_trabajo").update({ total }).eq("id", ordenParaPresupuesto.id).eq("taller_id", taller!.id);
      if (totalError) throw new Error("Los conceptos se guardaron, pero no se pudo actualizar el total.");
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["orden-items", taller?.id] });
      await qc.invalidateQueries({ queryKey: ["ordenes-trabajo", taller?.id] });
      setImportarWhatsAppAbierto(false);
      setOrdenParaPresupuesto(null);
      setTextoWhatsApp("");
      toast.success("Conceptos importados al presupuesto.");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo importar el mensaje."),
  });

  const eliminarItemPresupuesto = useMutation({
    mutationFn: async ({ item, orden }: { item: PresupuestoItem; orden: Orden }) => {
      const { error } = await supabase.from("orden_items").delete().eq("id", item.id).eq("taller_id", taller!.id);
      if (error) throw error;
      const remaining = (itemsPorOrden.get(orden.id) ?? []).filter((row) => row.id !== item.id);
      const total = remaining.reduce((sum, row) => sum + Number(row.cantidad) * Number(row.precio_unitario), 0);
      const { error: totalError } = await supabase.from("ordenes_trabajo").update({ total }).eq("id", orden.id).eq("taller_id", taller!.id);
      if (totalError) throw new Error("El concepto se eliminó, pero no se pudo actualizar el total.");
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["orden-items", taller?.id] });
      await qc.invalidateQueries({ queryKey: ["ordenes-trabajo", taller?.id] });
      toast.success("Concepto eliminado del presupuesto.");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo eliminar el concepto."),
  });

  const cambiarEstadoReparacion = useMutation({
    mutationFn: async ({ reparacion, estado }: { reparacion: Reparacion; estado: EstadoReparacion }) => {
      if (!puedeCambiarEstadoReparacion(reparacion.estado, estado)) throw new Error("Cambio de estado no permitido");
      const { error } = await supabase.from("trabajos_orden").update({ estado })
        .eq("id", reparacion.id).eq("taller_id", taller!.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["trabajos-orden", taller?.id] });
      await qc.invalidateQueries({ queryKey: ["historial-estados-reparacion", taller?.id] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo actualizar la reparación"),
  });

  const ordenes = ordenesQuery.data ?? [];
  const cargando = ordenesQuery.isLoading || vehiculosQuery.isLoading || reparacionesQuery.isLoading;
  const error = ordenesQuery.error ?? vehiculosQuery.error ?? reparacionesQuery.error;

  return <div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="font-display text-2xl font-bold">Órdenes de trabajo</h1><p className="text-sm text-muted-foreground">Ingresos, seguimiento individual, fechas estimadas y entrega.</p></div>
      <div className="flex flex-wrap gap-2"><Button size="lg" variant="outline" className="h-11" onClick={() => window.open("https://web.whatsapp.com/", "_blank", "noopener,noreferrer")}><MessageCircle className="size-4" /> WhatsApp Web</Button><Button size="lg" className="h-11" onClick={() => setCrearAbierto(true)}><Plus className="size-4" /> Nueva orden</Button></div>
    </div>
    {cargando ? <div className="flex items-center justify-center gap-2 rounded-xl border p-10 text-muted-foreground"><LoaderCircle className="size-5 animate-spin" /> Cargando órdenes…</div>
    : error ? <p className="rounded-xl border border-destructive/40 p-5 text-sm text-destructive">{error instanceof Error ? error.message : "No se pudieron cargar las órdenes."}</p>
    : ordenes.length === 0 ? <div className="rounded-xl border border-dashed p-10 text-center"><ClipboardList className="mx-auto mb-3 size-9 text-muted-foreground" /><p className="font-semibold">Todavía no hay órdenes de trabajo</p><p className="mt-1 text-sm text-muted-foreground">Creá una orden para registrar el ingreso de un vehículo.</p><Button className="mt-4" onClick={() => setCrearAbierto(true)}><Plus className="size-4" /> Crear primera orden</Button></div>
    : <div className="grid gap-3 lg:grid-cols-2">{ordenes.map((o) => {
      const v = o.vehiculo_id ? vehiculos.get(o.vehiculo_id) : undefined;
      const actual = ESTADOS.includes(o.estado as EstadoOrden) ? o.estado as EstadoOrden : o.estado === "pendiente" ? "recibido" : null;
      const lineas = reparacionesPorOrden.get(o.id) ?? [];
      const puedeEntregar = lineas.every((linea) => linea.estado === "entregado" || linea.estado === "no_realizado");
      const siguientes = actual ? ESTADOS.filter((s) => puedeCambiarEstadoOrden(actual, s) && (s !== "entregado" || puedeEntregar)) : [];
      const etaValue = etaPorOrden[o.id] ?? (o.fecha_estimada_entrega ? aFechaLocalInput(o.fecha_estimada_entrega) : "");
      const historialOrden = (historialOrdenesQuery.data ?? []).filter((evento) => evento.orden_id === o.id);
      return <article key={o.id} className="space-y-3 rounded-xl border bg-card p-4 shadow-xs">
        <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Orden #{o.numero}</p><p className="mt-1 flex items-center gap-2 font-mono text-lg font-bold tracking-wider"><Car className="size-4 text-primary" />{v?.patente ?? "Vehículo sin asignar"}</p><p className="text-sm text-muted-foreground">{[v?.marca,v?.modelo].filter(Boolean).join(" ") || "Sin datos del vehículo"}</p></div><span className="shrink-0 rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-foreground">{LABEL[o.estado] ?? o.estado}</span></div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground"><span className="flex items-center gap-1"><CalendarDays className="size-3.5" />Ingreso: {new Date(o.fecha_ingreso).toLocaleDateString("es-AR")}</span>{o.km_ingreso != null && <span className="flex items-center gap-1"><Gauge className="size-3.5" />{o.km_ingreso.toLocaleString("es-AR")} km</span>}</div>
        {o.descripcion && <p className="whitespace-pre-wrap text-sm">{o.descripcion}</p>}

        <section className="space-y-2 rounded-lg border p-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="flex items-center gap-2 text-sm font-semibold"><Receipt className="size-4" /> Presupuesto</h3><div className="flex gap-2"><Button size="sm" variant="outline" onClick={() => setOrdenParaPresupuesto(o)}><Plus className="size-3.5" /> Concepto</Button><Button size="sm" variant="outline" onClick={() => { setOrdenParaPresupuesto(o); setImportarWhatsAppAbierto(true); }}><ClipboardPaste className="size-3.5" /> Pegar WhatsApp</Button><Button size="sm" variant="ghost" onClick={() => window.print()}><Printer className="size-3.5" /> Imprimir</Button></div></div>
          {(itemsPorOrden.get(o.id) ?? []).length === 0 ? <p className="text-xs text-muted-foreground">Todavía no hay conceptos cargados. Agregá mano de obra, repuestos u otros cargos.</p> : <div className="space-y-2">{(itemsPorOrden.get(o.id) ?? []).map((item) => <div key={item.id} className="flex items-center justify-between gap-2 text-sm"><div className="min-w-0"><p className="truncate">{item.descripcion}</p><p className="text-xs text-muted-foreground">{item.tipo} · {Number(item.cantidad)} × {Number(item.precio_unitario).toLocaleString("es-AR", { style: "currency", currency: "ARS" })}</p></div><div className="flex shrink-0 items-center gap-2"><strong>{(Number(item.cantidad) * Number(item.precio_unitario)).toLocaleString("es-AR", { style: "currency", currency: "ARS" })}</strong><Button size="icon" variant="ghost" className="size-7 text-destructive" aria-label="Eliminar concepto" onClick={() => eliminarItemPresupuesto.mutate({ item, orden: o })} disabled={eliminarItemPresupuesto.isPending}><Trash2 className="size-3.5" /></Button></div></div>)}</div>}
          <div className="flex justify-between border-t pt-2 text-sm font-bold"><span>Total del presupuesto</span><span>{Number(o.total).toLocaleString("es-AR", { style: "currency", currency: "ARS" })}</span></div>
        </section>

        <section className="space-y-2 rounded-lg bg-muted/50 p-3">
          <div className="flex items-center gap-2 text-sm font-semibold"><CalendarClock className="size-4" /> Fecha estimada de entrega</div>
          <div className="flex flex-wrap items-center gap-2">
            <Input aria-label="Fecha estimada de entrega" type="datetime-local" className="min-w-[220px] flex-1" value={etaValue} onChange={(event) => setEtaPorOrden((actual) => ({ ...actual, [o.id]: event.target.value }))} />
            <Button size="sm" variant="outline" disabled={guardarEta.isPending} onClick={() => guardarEta.mutate(o)}><Save className="size-3.5" /> Guardar</Button>
          </div>
          <p className="text-xs text-muted-foreground">Dejá el campo vacío si todavía no querés informar una fecha. El QR no inventa plazos.</p>
        </section>

        <section className="space-y-2">
          <div className="flex items-center justify-between gap-2"><h3 className="flex items-center gap-2 text-sm font-semibold"><Wrench className="size-4" /> Reparaciones ({lineas.length})</h3><Button size="sm" variant="outline" onClick={() => setOrdenParaTrabajo(o)}><Plus className="size-3.5" /> Agregar</Button></div>
          {lineas.length === 0 ? <p className="rounded-lg border border-dashed p-3 text-xs text-muted-foreground">Todavía no hay reparaciones individuales. Agregalas para mostrar el avance por trabajo en el QR.</p>
          : lineas.map((linea) => {
            const siguientesLinea = ESTADOS_REPARACION.filter((estado) => puedeCambiarEstadoReparacion(linea.estado, estado));
            const historialLinea = (historialReparacionesQuery.data ?? []).filter((evento) => evento.trabajo_id === linea.id);
            return <div key={linea.id} className="space-y-2 rounded-lg border p-3">
              <div className="flex flex-wrap items-start justify-between gap-2"><p className="text-sm font-medium">{linea.descripcion_publica}</p><span className="rounded-full bg-accent px-2 py-0.5 text-xs">{ETIQUETAS_ESTADO_REPARACION[linea.estado]}</span></div>
              {linea.notas_internas && <p className="text-xs text-muted-foreground">Nota interna: {linea.notas_internas}</p>}
              {siguientesLinea.length > 0 && <div className="flex flex-wrap gap-1.5">{siguientesLinea.map((estado) => <Button key={estado} size="sm" variant="outline" className="h-8 text-xs" disabled={cambiarEstadoReparacion.isPending} onClick={() => cambiarEstadoReparacion.mutate({ reparacion: linea, estado })}>{ETIQUETAS_ESTADO_REPARACION[estado]}</Button>)}</div>}
              <details className="text-xs">
                <summary className="flex cursor-pointer items-center gap-1 text-muted-foreground"><History className="size-3.5" /> Historial de esta reparación</summary>
                <ol className="mt-2 space-y-1 pl-5">
                  {historialLinea.map((evento) => <li key={evento.id}>{fechaHora(evento.ocurrido_en)} · {evento.actor_id ? nombresUsuarios.get(evento.actor_id) ?? "Usuario del taller" : "Sistema"} · {evento.estado_anterior ? ETIQUETAS_ESTADO_REPARACION[evento.estado_anterior as EstadoReparacion] ?? evento.estado_anterior : "Creada"} → {ETIQUETAS_ESTADO_REPARACION[evento.estado_nuevo as EstadoReparacion] ?? evento.estado_nuevo}</li>)}
                  {historialLinea.length === 0 && <li>Sin movimientos registrados.</li>}
                </ol>
              </details>
            </div>;
          })}
        </section>

        {siguientes.length > 0 && <div className="flex flex-wrap gap-2 border-t pt-3">{siguientes.map((s) => <Button key={s} size="sm" variant={s === "cancelado" ? "destructive" : "outline"} disabled={cambiarEstado.isPending} onClick={() => cambiarEstado.mutate({ orden: o, estado: s })}><ArrowRight className="size-3.5" />{LABEL[s]}</Button>)}</div>}
        {o.estado === "listo_para_retirar" && !puedeEntregar && <p className="text-xs text-amber-700">La entrega se habilita cuando todas las reparaciones estén entregadas o marcadas como no realizadas.</p>}
        <details className="border-t pt-2 text-xs">
          <summary className="flex cursor-pointer items-center gap-1 text-muted-foreground"><History className="size-3.5" /> Historial de estados de la orden</summary>
          <ol className="mt-2 space-y-1 pl-5">
            {historialOrden.map((evento) => <li key={evento.id}>{fechaHora(evento.ocurrido_en)} · {evento.actor_id ? nombresUsuarios.get(evento.actor_id) ?? "Usuario del taller" : "Sistema"} · {evento.estado_anterior ? LABEL[evento.estado_anterior] ?? evento.estado_anterior : "Orden creada"} → {LABEL[evento.estado_nuevo] ?? evento.estado_nuevo}</li>)}
            {historialOrden.length === 0 && <li>Sin movimientos registrados.</li>}
          </ol>
        </details>
      </article>;
    })}</div>}

    <Dialog open={crearAbierto} onOpenChange={setCrearAbierto}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg"><DialogHeader><DialogTitle>Nueva orden de trabajo</DialogTitle></DialogHeader>
        <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); crear.mutate(); }}>
          <div className="space-y-1.5"><Label htmlFor="orden-vehiculo">Vehículo *</Label><select id="orden-vehiculo" required value={vehiculoId} onChange={(event) => { const id=event.target.value; setVehiculoId(id); const v=vehiculos.get(id); setKm(v?.km == null ? "" : String(v.km)); }} className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm"><option value="">Seleccionar vehículo…</option>{(vehiculosQuery.data ?? []).map((v) => <option key={v.id} value={v.id}>{v.patente} · {[v.marca,v.modelo].filter(Boolean).join(" ")}</option>)}</select>{(vehiculosQuery.data ?? []).length === 0 && <p className="text-xs text-muted-foreground">Primero registrá un cliente y su vehículo.</p>}</div>
          <div className="space-y-1.5"><Label htmlFor="orden-km">Kilometraje de ingreso</Label><Input id="orden-km" type="number" min={0} inputMode="numeric" value={km} onChange={(event) => setKm(event.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="orden-descripcion">Motivo de ingreso / trabajo solicitado</Label><Textarea id="orden-descripcion" rows={4} value={descripcion} onChange={(event) => setDescripcion(event.target.value)} placeholder="Describí el problema o los trabajos solicitados…" /></div>
          <Button type="submit" className="h-11 w-full" disabled={crear.isPending || !vehiculoId}>{crear.isPending ? "Guardando…" : "Crear orden de trabajo"}</Button>
        </form>
      </DialogContent>
    </Dialog>

    <Dialog open={importarWhatsAppAbierto} onOpenChange={(open) => { setImportarWhatsAppAbierto(open); if (!open) setTextoWhatsApp(""); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl"><DialogHeader><DialogTitle>Importar mensaje de WhatsApp · Orden #{ordenParaPresupuesto?.numero}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">Pegá el mensaje completo. Reconozco títulos, asteriscos, guiones, viñetas, importes y cantidades. Revisá los resultados antes de agregarlos.</p>
          <Textarea rows={7} value={textoWhatsApp} onChange={(event) => setTextoWhatsApp(event.target.value)} placeholder={"*REPUESTOS*\n- Kit distribución $120.000\n- Bomba de agua $65.000\n\n*MANO DE OBRA*\n- Mano de obra $180.000"} />
          <div className="flex items-center justify-between text-sm"><strong>Conceptos detectados</strong><span className="text-muted-foreground">{conceptosWhatsApp.length}</span></div>
          {conceptosWhatsApp.length === 0 ? <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">Todavía no detecté conceptos. Pegá un mensaje que incluya descripciones e importes.</p> :
            <div className="max-h-64 space-y-2 overflow-y-auto rounded-lg border p-3">{conceptosWhatsApp.map((item, index) => <div key={index} className="flex flex-wrap items-center justify-between gap-2 border-b pb-2 last:border-0 last:pb-0"><div className="min-w-0"><p className="text-sm font-medium">{item.descripcion}</p><p className="text-xs text-muted-foreground">{item.tipo.replace("_", " ")} · Cantidad: {item.cantidad} · Confianza {item.confianza}</p></div><strong className="text-sm">{(item.cantidad * item.precioUnitario).toLocaleString("es-AR", { style: "currency", currency: "ARS" })}</strong></div>)}</div>}
          {conceptosWhatsApp.length > 0 && <p className="flex justify-between rounded-lg bg-muted p-3 text-sm">Total detectado <strong>{conceptosWhatsApp.reduce((sum, item) => sum + item.cantidad * item.precioUnitario, 0).toLocaleString("es-AR", { style: "currency", currency: "ARS" })}</strong></p>}
          <Button className="w-full" disabled={conceptosWhatsApp.length === 0 || importarConceptosWhatsApp.isPending} onClick={() => importarConceptosWhatsApp.mutate()}>{importarConceptosWhatsApp.isPending ? "Importando…" : "Revisé todo · Incorporar a la orden"}</Button>
        </div>
      </DialogContent>
    </Dialog>

    <Dialog open={Boolean(ordenParaPresupuesto)} onOpenChange={(open) => { if (!open) setOrdenParaPresupuesto(null); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg"><DialogHeader><DialogTitle>Agregar concepto al presupuesto · Orden #{ordenParaPresupuesto?.numero}</DialogTitle></DialogHeader>
        <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); guardarItemPresupuesto.mutate(); }}>
          <div className="space-y-1.5"><Label htmlFor="presupuesto-tipo">Tipo</Label><select id="presupuesto-tipo" value={itemTipo} onChange={(event) => setItemTipo(event.target.value)} className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm"><option value="mano_obra">Mano de obra</option><option value="repuesto">Repuesto</option><option value="insumo">Insumo</option><option value="tercerizado">Trabajo tercerizado</option><option value="otro">Otro</option></select></div>
          <div className="space-y-1.5"><Label htmlFor="presupuesto-descripcion">Descripción *</Label><Input id="presupuesto-descripcion" required maxLength={180} value={itemDescripcion} onChange={(event) => setItemDescripcion(event.target.value)} placeholder="Ej. Reemplazo de correa de distribución" /></div>
          <div className="grid grid-cols-2 gap-3"><div className="space-y-1.5"><Label htmlFor="presupuesto-cantidad">Cantidad</Label><Input id="presupuesto-cantidad" required type="number" min="0.01" step="0.01" value={itemCantidad} onChange={(event) => setItemCantidad(event.target.value)} /></div><div className="space-y-1.5"><Label htmlFor="presupuesto-precio">Precio unitario ($)</Label><Input id="presupuesto-precio" required type="number" min="0" step="0.01" value={itemPrecio} onChange={(event) => setItemPrecio(event.target.value)} /></div></div>
          <p className="rounded-lg bg-muted p-3 text-sm">Subtotal: <strong>{(Math.max(0, Number(itemCantidad) || 0) * Math.max(0, Number(itemPrecio) || 0)).toLocaleString("es-AR", { style: "currency", currency: "ARS" })}</strong></p>
          <Button type="submit" className="w-full" disabled={guardarItemPresupuesto.isPending}>{guardarItemPresupuesto.isPending ? "Guardando…" : "Agregar al presupuesto"}</Button>
        </form>
      </DialogContent>
    </Dialog>

    <Dialog open={Boolean(ordenParaTrabajo)} onOpenChange={(open) => { if (!open) setOrdenParaTrabajo(null); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg"><DialogHeader><DialogTitle>Agregar reparación · Orden #{ordenParaTrabajo?.numero}</DialogTitle></DialogHeader>
        <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); crearReparacion.mutate(); }}>
          <div className="space-y-1.5"><Label htmlFor="reparacion-publica">Descripción para el cliente y el QR *</Label><Input id="reparacion-publica" required maxLength={180} value={descripcionPublica} onChange={(event) => setDescripcionPublica(event.target.value)} placeholder="Ej.: Cambio de bomba de agua" /></div>
          <div className="space-y-1.5"><Label htmlFor="reparacion-detalle">Detalle interno del trabajo *</Label><Textarea id="reparacion-detalle" required rows={3} value={descripcionTrabajo} onChange={(event) => setDescripcionTrabajo(event.target.value)} placeholder="Detalle técnico para el equipo del taller…" /></div>
          <div className="space-y-1.5"><Label htmlFor="reparacion-notas">Notas internas (no se muestran en el QR)</Label><Textarea id="reparacion-notas" rows={2} value={notasInternas} onChange={(event) => setNotasInternas(event.target.value)} /></div>
          <Button type="submit" className="h-11 w-full" disabled={crearReparacion.isPending}>{crearReparacion.isPending ? "Guardando…" : "Agregar reparación"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  </div>;
}
