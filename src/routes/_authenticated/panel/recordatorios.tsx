import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { BellRing, CalendarClock, CheckCircle2, LoaderCircle, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { miTallerQuery } from "@/lib/taller";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/panel/recordatorios")({
  head: () => ({ meta: [{ title: "Recordatorios · R&M Motors" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(miTallerQuery),
  component: RecordatoriosPanel,
});

type Recordatorio = {
  id: string; tipo: "mantenimiento" | "turno" | "seguimiento" | "otro"; titulo: string;
  descripcion: string | null; programado_para: string; estado: "pendiente" | "completado" | "cancelado";
  cliente_id: string | null; vehiculo_id: string | null; orden_id: string | null; created_at: string;
};
type Cliente = { id: string; nombre: string };
type Vehiculo = { id: string; patente: string; marca: string | null; modelo: string | null; cliente_id: string | null };
type Orden = { id: string; numero: number; vehiculo_id: string | null };
const localInput = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

export function RecordatoriosPanel() {
  const { data: taller } = useSuspenseQuery(miTallerQuery);
  const qc = useQueryClient();
  const [tipo, setTipo] = useState<Recordatorio["tipo"]>("mantenimiento");
  const [titulo, setTitulo] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [fecha, setFecha] = useState(() => localInput(new Date(Date.now() + 24 * 60 * 60 * 1000)));
  const [clienteId, setClienteId] = useState("");
  const [vehiculoId, setVehiculoId] = useState("");
  const [ordenId, setOrdenId] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [filtro, setFiltro] = useState("pendiente");

  const clientes = useQuery({
    queryKey: ["recordatorios-clientes", taller?.id], enabled: !!taller?.id,
    queryFn: async (): Promise<Cliente[]> => {
      const { data, error } = await supabase.from("clientes").select("id,nombre").eq("taller_id", taller!.id).order("nombre");
      if (error) throw error;
      return (data ?? []) as Cliente[];
    },
  });
  const vehiculos = useQuery({
    queryKey: ["recordatorios-vehiculos", taller?.id], enabled: !!taller?.id,
    queryFn: async (): Promise<Vehiculo[]> => {
      const { data, error } = await supabase.from("vehiculos").select("id,patente,marca,modelo,cliente_id").eq("taller_id", taller!.id).order("patente");
      if (error) throw error;
      return (data ?? []) as Vehiculo[];
    },
  });
  const ordenes = useQuery({
    queryKey: ["recordatorios-ordenes", taller?.id], enabled: !!taller?.id,
    queryFn: async (): Promise<Orden[]> => {
      const { data, error } = await supabase.from("ordenes_trabajo").select("id,numero,vehiculo_id").eq("taller_id", taller!.id).order("fecha_ingreso", { ascending: false }).limit(200);
      if (error) throw error;
      return (data ?? []) as Orden[];
    },
  });
  const recordatorios = useQuery({
    queryKey: ["recordatorios", taller?.id], enabled: !!taller?.id,
    queryFn: async (): Promise<Recordatorio[]> => {
      const { data, error } = await supabase.from("recordatorios")
        .select("id,tipo,titulo,descripcion,programado_para,estado,cliente_id,vehiculo_id,orden_id,created_at")
        .eq("taller_id", taller!.id).order("programado_para", { ascending: true }).limit(300);
      if (error) throw error;
      return (data ?? []) as Recordatorio[];
    },
  });

  const guardar = useMutation({
    mutationFn: async () => {
      if (titulo.trim().length < 3) throw new Error("El título debe tener al menos 3 caracteres.");
      if (!fecha || !Number.isFinite(new Date(fecha).getTime())) throw new Error("Elegí una fecha y hora válidas.");
      const vehiculo = (vehiculos.data ?? []).find(v => v.id === vehiculoId);
      const { error } = await supabase.from("recordatorios").insert({
        taller_id: taller!.id, tipo, titulo: titulo.trim(), descripcion: descripcion.trim() || null,
        programado_para: new Date(fecha).toISOString(), cliente_id: clienteId || vehiculo?.cliente_id || null,
        vehiculo_id: vehiculoId || null, orden_id: ordenId || null, estado: "pendiente",
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["recordatorios", taller?.id] });
      toast.success("Recordatorio creado");
      setTitulo(""); setDescripcion(""); setClienteId(""); setVehiculoId(""); setOrdenId("");
    },
    onError: error => toast.error(error instanceof Error ? error.message : "No se pudo crear el recordatorio"),
  });
  const cambiarEstado = useMutation({
    mutationFn: async ({ id, estado }: { id: string; estado: Recordatorio["estado"] }) => {
      const { error } = await supabase.from("recordatorios").update({ estado }).eq("id", id).eq("taller_id", taller!.id);
      if (error) throw error;
    },
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: ["recordatorios", taller?.id] }); toast.success("Recordatorio actualizado"); },
    onError: error => toast.error(error instanceof Error ? error.message : "No se pudo actualizar"),
  });
  const eliminar = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("recordatorios").delete().eq("id", id).eq("taller_id", taller!.id);
      if (error) throw error;
    },
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: ["recordatorios", taller?.id] }); toast.success("Recordatorio eliminado"); },
    onError: error => toast.error(error instanceof Error ? error.message : "No se pudo eliminar"),
  });

  const lista = useMemo(() => recordatorios.data ?? [], [recordatorios.data]);
  const clientesMap = useMemo(() => new Map((clientes.data ?? []).map(c => [c.id, c.nombre])), [clientes.data]);
  const vehiculosMap = useMemo(() => new Map((vehiculos.data ?? []).map(v => [v.id, [v.patente,v.marca,v.modelo].filter(Boolean).join(" · ")])), [vehiculos.data]);
  const ordenesDisponibles = (ordenes.data ?? []).filter(o => !vehiculoId || o.vehiculo_id === vehiculoId);
  const pendientes = lista.filter(r => r.estado === "pendiente");
  const vencidos = pendientes.filter(r => new Date(r.programado_para).getTime() < Date.now()).length;
  const filtrados = lista.filter(r =>
    (filtro === "todos" || r.estado === filtro) &&
    (!busqueda.trim() || [r.titulo,r.descripcion ?? "",clientesMap.get(r.cliente_id ?? "") ?? "",vehiculosMap.get(r.vehiculo_id ?? "") ?? ""].join(" ").toLocaleLowerCase("es").includes(busqueda.trim().toLocaleLowerCase("es")))
  );

  return <div className="space-y-5">
    <header><h1 className="font-display text-2xl font-bold">Recordatorios</h1><p className="text-sm text-muted-foreground">Programá mantenimientos, seguimientos y avisos asociados a clientes, vehículos u órdenes.</p></header>
    <div className="grid gap-3 sm:grid-cols-3">
      <div className="rounded-xl border bg-card p-4"><p className="text-sm text-muted-foreground">Pendientes</p><p className="text-2xl font-bold">{pendientes.length}</p></div>
      <div className="rounded-xl border bg-card p-4"><p className="text-sm text-muted-foreground">Vencidos</p><p className="text-2xl font-bold text-amber-600">{vencidos}</p></div>
      <div className="rounded-xl border bg-card p-4"><p className="text-sm text-muted-foreground">Completados</p><p className="text-2xl font-bold text-emerald-600">{lista.filter(r => r.estado === "completado").length}</p></div>
    </div>
    <section className="space-y-3 rounded-xl border bg-card p-4">
      <h2 className="flex items-center gap-2 font-semibold"><Plus className="size-4"/> Nuevo recordatorio</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="space-y-1 text-sm">Tipo<select className="h-10 w-full rounded-md border bg-background px-3" value={tipo} onChange={e => setTipo(e.target.value as Recordatorio["tipo"])}><option value="mantenimiento">Mantenimiento</option><option value="turno">Turno</option><option value="seguimiento">Seguimiento</option><option value="otro">Otro</option></select></label>
        <label className="space-y-1 text-sm">Título<Input value={titulo} onChange={e => setTitulo(e.target.value)} placeholder="Ej. Revisar distribución a los 100.000 km"/></label>
        <label className="space-y-1 text-sm">Fecha y hora<Input type="datetime-local" value={fecha} onChange={e => setFecha(e.target.value)}/></label>
        <label className="space-y-1 text-sm">Cliente (opcional)<select className="h-10 w-full rounded-md border bg-background px-3" value={clienteId} onChange={e => setClienteId(e.target.value)}><option value="">Sin cliente</option>{(clientes.data ?? []).map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select></label>
        <label className="space-y-1 text-sm">Vehículo (opcional)<select className="h-10 w-full rounded-md border bg-background px-3" value={vehiculoId} onChange={e => { setVehiculoId(e.target.value); setOrdenId(""); }}><option value="">Sin vehículo</option>{(vehiculos.data ?? []).map(v => <option key={v.id} value={v.id}>{[v.patente,v.marca,v.modelo].filter(Boolean).join(" · ")}</option>)}</select></label>
        <label className="space-y-1 text-sm">Orden relacionada<select className="h-10 w-full rounded-md border bg-background px-3" value={ordenId} onChange={e => setOrdenId(e.target.value)}><option value="">Sin orden</option>{ordenesDisponibles.map(o => <option key={o.id} value={o.id}>Orden #{o.numero}</option>)}</select></label>
        <label className="space-y-1 text-sm sm:col-span-2 lg:col-span-3">Detalle (opcional)<textarea className="min-h-20 w-full rounded-md border bg-background px-3 py-2" value={descripcion} onChange={e => setDescripcion(e.target.value)} placeholder="Qué hay que revisar, repuestos, instrucciones…"/></label>
      </div>
      <Button disabled={guardar.isPending} onClick={() => guardar.mutate()}>{guardar.isPending ? "Guardando…" : "Crear recordatorio"}</Button>
    </section>
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Agenda de recordatorios</h2><span className="text-xs text-muted-foreground">{filtrados.length} registros</span></div>
      <div className="grid gap-2 sm:grid-cols-[1fr_190px]">
        <div className="relative"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"/><Input className="pl-9" placeholder="Buscar por título, cliente o patente…" value={busqueda} onChange={e => setBusqueda(e.target.value)}/></div>
        <select className="h-10 rounded-md border bg-background px-3 text-sm" value={filtro} onChange={e => setFiltro(e.target.value)}><option value="pendiente">Pendientes</option><option value="completado">Completados</option><option value="cancelado">Cancelados</option><option value="todos">Todos</option></select>
      </div>
      {recordatorios.isLoading ? <div className="flex justify-center p-8"><LoaderCircle className="size-5 animate-spin"/></div> : recordatorios.error ? <p role="alert" className="rounded-lg border border-destructive/40 p-4 text-sm text-destructive">{String(recordatorios.error)}</p> : !filtrados.length ? <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">No hay recordatorios para mostrar.</div> : <div className="space-y-2">{filtrados.map(r => {
        const vencido = r.estado === "pendiente" && new Date(r.programado_para).getTime() < Date.now();
        return <article key={r.id} className="flex flex-wrap items-start justify-between gap-3 rounded-xl border bg-card p-4">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{r.titulo}</h3><span className="rounded-full bg-muted px-2 py-0.5 text-xs">{r.tipo}</span>{vencido && <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-700">Vencido</span>}</div>
            <p className="text-xs text-muted-foreground"><CalendarClock className="mr-1 inline size-3"/>{new Date(r.programado_para).toLocaleString("es-AR")}{r.cliente_id ? " · " + (clientesMap.get(r.cliente_id) ?? "Cliente") : ""}{r.vehiculo_id ? " · " + (vehiculosMap.get(r.vehiculo_id) ?? "Vehículo") : ""}{r.orden_id ? " · Orden vinculada" : ""}</p>
            {r.descripcion && <p className="whitespace-pre-wrap text-sm text-muted-foreground">{r.descripcion}</p>}
          </div>
          <div className="flex items-center gap-2">
            {r.estado === "pendiente" ? <Button size="sm" variant="outline" disabled={cambiarEstado.isPending} onClick={() => cambiarEstado.mutate({ id: r.id, estado: "completado" })}><CheckCircle2 className="size-3.5"/> Completar</Button> : <span className="text-xs text-muted-foreground">{r.estado === "completado" ? "Completado" : "Cancelado"}</span>}
            <Button size="icon" variant="ghost" aria-label="Eliminar recordatorio" disabled={eliminar.isPending} onClick={() => { if (window.confirm("¿Eliminar este recordatorio?")) eliminar.mutate(r.id); }}><Trash2 className="size-4 text-destructive"/></Button>
          </div>
        </article>;
      })}</div>}
    </section>
    <p className="text-xs text-muted-foreground"><BellRing className="mr-1 inline size-3"/> Los recordatorios aparecen al abrir el panel. Los avisos push, SMS o correo automáticos requieren configurar un servicio de notificaciones.</p>
  </div>;
}
