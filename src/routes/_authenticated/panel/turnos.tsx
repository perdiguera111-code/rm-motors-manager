import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { CalendarClock, Check, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type Turno = { id: string; fecha_hora: string; motivo: string | null; estado: string; cliente_id: string | null; vehiculo_id: string | null };
type Cliente = { id: string; nombre: string };
type Vehiculo = { id: string; patente: string; marca: string | null; modelo: string | null; cliente_id: string | null };

export const Route = createFileRoute("/_authenticated/panel/turnos")({
  head: () => ({ meta: [{ title: "Turnos · R&M Motors" }] }),
  component: TurnosPage,
});

function TurnosPage() {
  const qc = useQueryClient();
  const [fecha, setFecha] = useState(() => {
    const d = new Date(Date.now() - new Date().getTimezoneOffset() * 60000);
    d.setMinutes(d.getMinutes() + 60);
    return d.toISOString().slice(0, 16);
  });
  const [clienteId, setClienteId] = useState("");
  const [vehiculoId, setVehiculoId] = useState("");
  const [motivo, setMotivo] = useState("");

  const turnos = useQuery({
    queryKey: ["turnos"],
    queryFn: async () => {
      const { data, error } = await supabase.from("turnos").select("id,fecha_hora,motivo,estado,cliente_id,vehiculo_id").order("fecha_hora", { ascending: true }).limit(200);
      if (error) throw error;
      return (data ?? []) as Turno[];
    },
  });
  const clientes = useQuery({
    queryKey: ["turnos-clientes"],
    queryFn: async () => {
      const { data, error } = await supabase.from("clientes").select("id,nombre").order("nombre");
      if (error) throw error;
      return (data ?? []) as Cliente[];
    },
  });
  const vehiculos = useQuery({
    queryKey: ["turnos-vehiculos"],
    queryFn: async () => {
      const { data, error } = await supabase.from("vehiculos").select("id,patente,marca,modelo,cliente_id").order("patente");
      if (error) throw error;
      return (data ?? []) as Vehiculo[];
    },
  });

  const crear = useMutation({
    mutationFn: async () => {
      if (!fecha) throw new Error("Elegí fecha y hora.");
      const { error } = await supabase.from("turnos").insert({
        fecha_hora: new Date(fecha).toISOString(),
        cliente_id: clienteId || null,
        vehiculo_id: vehiculoId || null,
        motivo: motivo.trim() || null,
        estado: "pendiente",
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      setMotivo(""); setVehiculoId("");
      await qc.invalidateQueries({ queryKey: ["turnos"] });
      toast.success("Turno agendado.");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "No se pudo agendar el turno."),
  });

  const cambiarEstado = useMutation({
    mutationFn: async ({ id, estado }: { id: string; estado: string }) => {
      const { error } = await supabase.from("turnos").update({ estado }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["turnos"] }),
    onError: (error) => toast.error(error instanceof Error ? error.message : "No se pudo actualizar el turno."),
  });

  const clienteNombre = (id: string | null) => clientes.data?.find((c) => c.id === id)?.nombre ?? "Sin cliente asociado";
  const vehiculoTexto = (id: string | null) => {
    const v = vehiculos.data?.find((item) => item.id === id);
    return v ? [v.patente, v.marca, v.modelo].filter(Boolean).join(" · ") : "Sin vehículo";
  };
  const pendientes = (turnos.data ?? []).filter((t) => t.estado === "pendiente").length;
  const proximos = (turnos.data ?? []).filter((t) => t.estado === "pendiente" && new Date(t.fecha_hora).getTime() >= Date.now());

  return (
    <div className="space-y-6">
      <div><h1 className="font-display text-2xl font-bold">Turnos del taller</h1><p className="text-sm text-muted-foreground">Agendá visitas y organizá el ingreso de vehículos.</p></div>
      <div className="grid gap-3 sm:grid-cols-2"><div className="rounded-xl border bg-card p-4"><p className="text-sm text-muted-foreground">Pendientes</p><p className="mt-1 text-2xl font-bold">{pendientes}</p></div><div className="rounded-xl border bg-card p-4"><p className="text-sm text-muted-foreground">Próximos</p><p className="mt-1 text-2xl font-bold">{proximos.length}</p></div></div>
      <section className="rounded-xl border bg-card p-4 sm:p-5">
        <h2 className="mb-4 font-semibold">Agendar nuevo turno</h2>
        <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); crear.mutate(); }}>
          <div className="space-y-1.5"><Label htmlFor="turno-fecha">Fecha y hora *</Label><Input id="turno-fecha" type="datetime-local" required value={fecha} onChange={(e) => setFecha(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="turno-cliente">Cliente</Label><select id="turno-cliente" value={clienteId} onChange={(e) => { setClienteId(e.target.value); setVehiculoId(""); }} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"><option value="">Sin cliente asociado</option>{(clientes.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select></div>
          <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="turno-auto">Vehículo</Label><select id="turno-auto" value={vehiculoId} onChange={(e) => setVehiculoId(e.target.value)} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"><option value="">Sin vehículo asociado</option>{(vehiculos.data ?? []).filter((v) => !clienteId || v.cliente_id === clienteId).map((v) => <option key={v.id} value={v.id}>{[v.patente, v.marca, v.modelo].filter(Boolean).join(" · ")}</option>)}</select></div>
          <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="turno-motivo">Motivo / trabajo solicitado</Label><Textarea id="turno-motivo" rows={2} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej. Diagnóstico de ruido en tren delantero" /></div>
          <Button type="submit" className="sm:col-span-2" disabled={crear.isPending}>{crear.isPending ? "Agendando…" : "Agendar turno"}</Button>
        </form>
      </section>
      <section className="space-y-3">
        <h2 className="font-semibold">Agenda</h2>
        {turnos.isLoading ? <p className="text-sm text-muted-foreground">Cargando agenda…</p> : turnos.isError ? <p className="text-sm text-destructive">No se pudieron cargar los turnos.</p> : (turnos.data ?? []).length === 0 ? <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">No hay turnos agendados.</div> : (
          <div className="space-y-2">{(turnos.data ?? []).map((t) => {
            const pendiente = t.estado === "pendiente";
            return <article key={t.id} className="flex flex-col gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><CalendarClock className="size-4 text-primary" /><p className="font-semibold">{new Date(t.fecha_hora).toLocaleString("es-AR", { dateStyle: "medium", timeStyle: "short" })}</p><span className={`rounded-full px-2 py-0.5 text-xs font-medium ${pendiente ? "bg-amber-500/10 text-amber-700" : t.estado === "realizado" ? "bg-emerald-500/10 text-emerald-700" : "bg-muted text-muted-foreground"}`}>{t.estado}</span></div><p className="mt-1 truncate text-sm">{clienteNombre(t.cliente_id)} · {vehiculoTexto(t.vehiculo_id)}</p>{t.motivo && <p className="mt-1 text-sm text-muted-foreground">{t.motivo}</p>}</div>
              {pendiente && <div className="flex shrink-0 gap-2"><Button size="sm" variant="outline" onClick={() => cambiarEstado.mutate({ id: t.id, estado: "realizado" })} disabled={cambiarEstado.isPending}><Check className="size-4" /> Realizado</Button><Button size="sm" variant="ghost" className="text-destructive" onClick={() => cambiarEstado.mutate({ id: t.id, estado: "cancelado" })} disabled={cambiarEstado.isPending}><X className="size-4" /> Cancelar</Button></div>}
            </article>;
          })}</div>
        )}
      </section>
    </div>
  );
}
