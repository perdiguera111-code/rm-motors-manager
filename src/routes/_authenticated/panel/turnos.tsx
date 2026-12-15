import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { CalendarClock, Plus, Search, CheckCircle2, XCircle, Clock, LoaderCircle, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { miTallerQuery } from "@/lib/taller";
import { detectarConflictosTurno, type EstadoTurno } from "@/lib/turnos";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/panel/turnos")({
  head: () => ({ meta: [{ title: "Turnos · R&M Motors" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(miTallerQuery),
  component: TurnosPage,
});

type Cliente = { id: string; nombre: string; telefono: string | null };
type Vehiculo = { id: string; patente: string; marca: string | null; modelo: string | null; cliente_id: string | null };
type Turno = { id: string; cliente_id: string | null; cliente_nuevo_nombre?: string | null; cliente_nuevo_telefono?: string | null; vehiculo_id: string | null; fecha_hora: string; motivo: string | null; estado: string };
const estados: Record<string, string> = { reservado: "Reservado", pendiente: "Reservado", confirmado: "Confirmado", en_curso: "En curso", finalizado: "Finalizado", atendido: "Finalizado", cancelado: "Cancelado" };
const normalizarEstado = (estado: string): EstadoTurno => estado === "pendiente" ? "reservado" : estado === "atendido" ? "finalizado" : (["reservado", "confirmado", "en_curso", "finalizado", "cancelado"].includes(estado) ? estado as EstadoTurno : "reservado");
const localInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

function TurnosPage() {
  const { data: taller } = useSuspenseQuery(miTallerQuery);
  const qc = useQueryClient();
  const [fecha, setFecha] = useState(() => localInput(new Date(Date.now() + 60 * 60 * 1000)));
  const [clienteId, setClienteId] = useState("");
  const [clienteNuevoNombre, setClienteNuevoNombre] = useState("");
  const [clienteNuevoTelefono, setClienteNuevoTelefono] = useState("");
  const [vehiculoId, setVehiculoId] = useState("");
  const [motivo, setMotivo] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [filtro, setFiltro] = useState("todos");
  const clientes = useQuery({
    queryKey: ["clientes-turnos", taller?.id], enabled: !!taller?.id,
    queryFn: async (): Promise<Cliente[]> => { const { data, error } = await supabase.from("clientes").select("id,nombre,telefono").eq("taller_id", taller!.id).order("nombre"); if (error) throw error; return (data ?? []) as Cliente[]; },
  });
  const vehiculos = useQuery({
    queryKey: ["vehiculos-turnos", taller?.id], enabled: !!taller?.id,
    queryFn: async (): Promise<Vehiculo[]> => { const { data, error } = await supabase.from("vehiculos").select("id,patente,marca,modelo,cliente_id").eq("taller_id", taller!.id).order("patente"); if (error) throw error; return (data ?? []) as Vehiculo[]; },
  });
  const turnos = useQuery({
    queryKey: ["turnos", taller?.id], enabled: !!taller?.id,
    queryFn: async (): Promise<Turno[]> => { const { data, error } = await supabase.from("turnos").select("*").eq("taller_id", taller!.id).order("fecha_hora", { ascending: true }); if (error) throw error; return (data ?? []) as Turno[]; },
  });
  const guardar = useMutation({
    mutationFn: async () => {
      if (!fecha || new Date(fecha).getTime() <= Date.now()) throw new Error("Elegí una fecha y hora futura.");
      if (clienteId === "__nuevo__" && !clienteNuevoNombre.trim()) throw new Error("Ingresá el nombre para reservar el turno.");
      if (!clienteId && !motivo.trim()) throw new Error("Elegí un cliente o indicá el motivo del turno.");
      const vehiculo = vehiculoId ? (vehiculos.data ?? []).find(v => v.id === vehiculoId) : null;
      if (vehiculo && clienteId && vehiculo.cliente_id && vehiculo.cliente_id !== clienteId) throw new Error("El vehículo seleccionado no pertenece al cliente elegido.");
      if (turnos.isLoading) throw new Error("Esperá a que cargue la agenda antes de guardar.");
      const nuevoTurno = {
        id: crypto.randomUUID(), tallerId: taller!.id, fechaInicio: new Date(fecha).toISOString(),
        duracionMinutos: 60, estado: "reservado" as const, ...(vehiculoId ? { vehiculoId } : {}),
        motivo: motivo.trim() || "Turno de revisión",
      };
      const existentes = (turnos.data ?? []).map(t => ({
        id: t.id, tallerId: taller!.id, fechaInicio: t.fecha_hora, duracionMinutos: 60,
        estado: normalizarEstado(t.estado), ...(t.vehiculo_id ? { vehiculoId: t.vehiculo_id } : {}),
        motivo: t.motivo || "Turno agendado",
      }));
      const conflictos = detectarConflictosTurno(nuevoTurno, existentes);
      const primerConflicto = conflictos[0];
      if (primerConflicto) {
        const cuando = new Date(primerConflicto.fechaInicio).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" });
        throw new Error("Ese vehículo ya tiene un turno que se superpone (" + cuando + "). Elegí otro horario.");
      }
      const esClienteNuevo = clienteId === "__nuevo__";
      const { error } = await supabase.from("turnos").insert({ taller_id: taller!.id, cliente_id: esClienteNuevo ? null : (clienteId || vehiculo?.cliente_id || null), cliente_nuevo_nombre: esClienteNuevo ? clienteNuevoNombre.trim() : null, cliente_nuevo_telefono: esClienteNuevo ? clienteNuevoTelefono.trim() || null : null, vehiculo_id: esClienteNuevo ? null : (vehiculoId || null), fecha_hora: new Date(fecha).toISOString(), motivo: motivo.trim() || null, estado: "reservado" });
      if (error?.code === "23P01") throw new Error("Ese vehículo ya tiene un turno que se superpone. Elegí otro horario.");
      if (error?.code === "23503") throw new Error("El vehículo seleccionado no pertenece a este taller.");
      if (error) throw error;
    },
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: ["turnos", taller?.id] }); toast.success("Turno agendado"); setMotivo(""); setVehiculoId(""); setClienteId(""); setClienteNuevoNombre(""); setClienteNuevoTelefono(""); setFecha(localInput(new Date(Date.now() + 60 * 60 * 1000))); },
    onError: error => toast.error(error instanceof Error ? error.message : "No se pudo agendar el turno"),
  });
  const cambiarEstado = useMutation({
    mutationFn: async ({ id, estado }: { id: string; estado: string }) => { const { error } = await supabase.from("turnos").update({ estado }).eq("id", id).eq("taller_id", taller!.id); if (error) throw error; },
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: ["turnos", taller?.id] }); toast.success("Estado del turno actualizado"); },
    onError: error => toast.error(error instanceof Error ? error.message : "No se pudo actualizar"),
  });
  const borrar = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from("turnos").delete().eq("id", id).eq("taller_id", taller!.id); if (error) throw error; },
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: ["turnos", taller?.id] }); toast.success("Turno eliminado"); },
    onError: error => toast.error(error instanceof Error ? error.message : "No se pudo eliminar"),
  });
  const lista = turnos.data ?? [];
  const nombres = useMemo(() => new Map((clientes.data ?? []).map(c => [c.id, c.nombre])), [clientes.data]);
  const autos = useMemo(() => new Map((vehiculos.data ?? []).map(v => [v.id, [v.patente, v.marca, v.modelo].filter(Boolean).join(" · ")])), [vehiculos.data]);
  const filtrados = lista.filter(t => (filtro === "todos" || normalizarEstado(t.estado) === filtro) && (!busqueda.trim() || [nombres.get(t.cliente_id ?? "") ?? "", t.cliente_nuevo_nombre ?? "", t.cliente_nuevo_telefono ?? "", autos.get(t.vehiculo_id ?? "") ?? "", t.motivo ?? ""].some(x => x.toLocaleLowerCase("es").includes(busqueda.trim().toLocaleLowerCase("es")))));
  const proximos = lista.filter(t => !["cancelado", "finalizado", "atendido"].includes(t.estado) && new Date(t.fecha_hora).getTime() >= Date.now()).length;

  return <div className="space-y-5">
    <header><h1 className="font-display text-2xl font-bold">Turnos</h1><p className="text-sm text-muted-foreground">Agendá visitas, asociá clientes y vehículos y mantené el calendario del taller ordenado.</p></header>
    <div className="grid gap-3 sm:grid-cols-3"><div className="rounded-xl border bg-card p-4"><p className="text-sm text-muted-foreground">Próximos turnos</p><p className="text-2xl font-bold">{proximos}</p></div><div className="rounded-xl border bg-card p-4"><p className="text-sm text-muted-foreground">Pendientes</p><p className="text-2xl font-bold">{lista.filter(t => normalizarEstado(t.estado) === "reservado").length}</p></div><div className="rounded-xl border bg-card p-4"><p className="text-sm text-muted-foreground">Confirmados</p><p className="text-2xl font-bold">{lista.filter(t => normalizarEstado(t.estado) === "confirmado").length}</p></div></div>
    <section className="space-y-3 rounded-xl border bg-card p-4"><h2 className="flex items-center gap-2 font-semibold"><Plus className="size-4"/> Agendar turno</h2>
      <div className="grid gap-3 sm:grid-cols-2"><label className="space-y-1 text-sm">Fecha y hora<Input type="datetime-local" value={fecha} onChange={e => setFecha(e.target.value)}/></label><label className="space-y-1 text-sm">Cliente<select className="h-10 w-full rounded-md border bg-background px-3" value={clienteId} onChange={e => { setClienteId(e.target.value); setVehiculoId(""); }}><option value="">Sin cliente / a confirmar</option><option value="__nuevo__">Turno cliente nuevo</option>{(clientes.data ?? []).map(c => <option key={c.id} value={c.id}>{c.nombre}{c.telefono ? " · " + c.telefono : ""}</option>)}</select></label>
      {clienteId === "__nuevo__" && <><label className="space-y-1 text-sm">Nombre del cliente<Input value={clienteNuevoNombre} onChange={e => setClienteNuevoNombre(e.target.value)} placeholder="Nombre"/></label><label className="space-y-1 text-sm">Teléfono / contacto (opcional)<Input type="tel" value={clienteNuevoTelefono} onChange={e => setClienteNuevoTelefono(e.target.value)} placeholder="Teléfono o WhatsApp"/></label></>}
      {clienteId !== "__nuevo__" && <label className="space-y-1 text-sm sm:col-span-2">Vehículo (opcional)<select className="h-10 w-full rounded-md border bg-background px-3" value={vehiculoId} onChange={e => { const id = e.target.value; setVehiculoId(id); const v = (vehiculos.data ?? []).find(x => x.id === id); if (v?.cliente_id) setClienteId(v.cliente_id); }}><option value="">Sin vehículo asociado</option>{(vehiculos.data ?? []).filter(v => !clienteId || !v.cliente_id || v.cliente_id === clienteId).map(v => <option key={v.id} value={v.id}>{v.patente} · {v.marca ?? ""} {v.modelo ?? ""}</option>)}</select></label>}
      <label className="space-y-1 text-sm sm:col-span-2">Motivo / trabajo a realizar<Input value={motivo} onChange={e => setMotivo(e.target.value)} placeholder="Ej. Diagnóstico, service, tren delantero…"/></label></div>
      <Button disabled={guardar.isPending} onClick={() => guardar.mutate()}><CalendarClock className="size-4"/>{guardar.isPending ? "Agendando…" : "Agendar turno"}</Button>
    </section>
    <section className="space-y-3"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Agenda</h2><span className="text-xs text-muted-foreground">{filtrados.length} turnos</span></div>
      <div className="grid gap-2 sm:grid-cols-[1fr_200px]"><div className="relative"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"/><Input className="pl-9" placeholder="Buscar cliente, patente o motivo…" value={busqueda} onChange={e => setBusqueda(e.target.value)}/></div><select className="h-10 rounded-md border bg-background px-3 text-sm" value={filtro} onChange={e => setFiltro(e.target.value)}><option value="todos">Todos los estados</option>{Object.entries(estados).filter(([v]) => v !== "pendiente" && v !== "atendido").map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select></div>
      {turnos.isLoading ? <div className="flex justify-center p-8"><LoaderCircle className="size-5 animate-spin"/></div> : turnos.error ? <p role="alert" className="rounded-lg border border-destructive/40 p-4 text-sm text-destructive">{String(turnos.error)}</p> : filtrados.length === 0 ? <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">No hay turnos que coincidan.</div> : <div className="space-y-2">{filtrados.map(t => <article key={t.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-3"><div className="flex min-w-0 items-start gap-3"><div className="rounded-lg bg-muted p-2"><CalendarClock className="size-5"/></div><div className="min-w-0"><p className="font-medium">{new Date(t.fecha_hora).toLocaleString("es-AR", { dateStyle: "medium", timeStyle: "short" })}</p><p className="text-sm">{nombres.get(t.cliente_id ?? "") ?? t.cliente_nuevo_nombre ?? "Cliente a confirmar"}{t.cliente_nuevo_telefono ? " · " + t.cliente_nuevo_telefono : ""}{t.vehiculo_id ? " · " + (autos.get(t.vehiculo_id) ?? "Vehículo") : ""}</p>{t.motivo && <p className="text-xs text-muted-foreground">{t.motivo}</p>}</div></div>
        <div className="flex flex-wrap items-center gap-2"><span className="rounded-full bg-muted px-2.5 py-1 text-xs">{estados[t.estado] ?? t.estado}</span><select aria-label="Estado del turno" className="h-9 rounded-md border bg-background px-2 text-xs" value={t.estado} onChange={e => cambiarEstado.mutate({ id: t.id, estado: e.target.value })}><option value="reservado">Reservado</option><option value="confirmado">Confirmado</option><option value="en_curso">En curso</option><option value="finalizado">Finalizado</option><option value="cancelado">Cancelado</option></select><Button size="icon" variant="ghost" aria-label="Eliminar turno" disabled={borrar.isPending} onClick={() => { if (window.confirm("¿Eliminar este turno?")) borrar.mutate(t.id); }}><Trash2 className="size-4 text-muted-foreground"/></Button></div></article>)}</div>}
    </section>
    <p className="text-xs text-muted-foreground"><Clock className="mr-1 inline size-3"/> Los turnos se muestran por fecha y hora; los cambios de estado quedan guardados en el taller.</p>
  </div>;
}
