import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { History, Search, LoaderCircle, CarFront } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { miTallerQuery } from "@/lib/taller";

export const Route = createFileRoute("/_authenticated/panel/historial")({
  head: () => ({ meta: [{ title: "Historial del taller · R&M Motors" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(miTallerQuery),
  component: HistorialPage,
});

type OrdenHistorial = {
  id: string;
  numero: number;
  estado: string;
  fecha_ingreso: string | null;
  fecha_entrega: string | null;
  cliente_id: string | null;
  vehiculo_id: string | null;
  descripcion: string | null;
  total: number | null;
};
type Vehiculo = { id: string; patente: string; marca: string | null; modelo: string | null };
type Cliente = { id: string; nombre: string };

const estados: Record<string, string> = {
  recibido: "Recibido",
  diagnostico: "En diagnóstico",
  reparacion: "En reparación",
  esperando_repuestos: "Esperando repuestos",
  esperando_autorizacion: "Esperando autorización",
  pruebas: "En pruebas",
  listo_para_retirar: "Listo para retirar",
  entregado: "Entregado",
  cancelado: "Cancelado",
};

function fecha(value: string | null) {
  return value ? new Date(value).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" }) : "—";
}

function HistorialPage() {
  const { data: taller } = useSuspenseQuery(miTallerQuery);
  const [busqueda, setBusqueda] = useState("");

  const ordenes = useQuery({
    queryKey: ["historial-taller", taller?.id],
    enabled: Boolean(taller?.id),
    queryFn: async (): Promise<OrdenHistorial[]> => {
      const { data, error } = await supabase
        .from("ordenes_trabajo")
        .select("id,numero,estado,fecha_ingreso,fecha_entrega,cliente_id,vehiculo_id,descripcion,total")
        .eq("taller_id", taller!.id)
        .order("fecha_ingreso", { ascending: false })
        .limit(300);
      if (error) throw error;
      return (data ?? []) as OrdenHistorial[];
    },
  });

  const vehiculos = useQuery({
    queryKey: ["historial-vehiculos", taller?.id],
    enabled: Boolean(taller?.id),
    queryFn: async (): Promise<Vehiculo[]> => {
      const { data, error } = await supabase
        .from("vehiculos")
        .select("id,patente,marca,modelo")
        .eq("taller_id", taller!.id);
      if (error) throw error;
      return (data ?? []) as Vehiculo[];
    },
  });

  const clientes = useQuery({
    queryKey: ["historial-clientes", taller?.id],
    enabled: Boolean(taller?.id),
    queryFn: async (): Promise<Cliente[]> => {
      const { data, error } = await supabase
        .from("clientes")
        .select("id,nombre")
        .eq("taller_id", taller!.id);
      if (error) throw error;
      return (data ?? []) as Cliente[];
    },
  });

  const filas = useMemo(() => {
    const vehiculoMap = new Map((vehiculos.data ?? []).map((item) => [item.id, item]));
    const clienteMap = new Map((clientes.data ?? []).map((item) => [item.id, item]));
    const q = busqueda.trim().toLowerCase();
    return (ordenes.data ?? [])
      .map((orden) => ({
        ...orden,
        vehiculo: orden.vehiculo_id ? vehiculoMap.get(orden.vehiculo_id) : undefined,
        cliente: orden.cliente_id ? clienteMap.get(orden.cliente_id) : undefined,
      }))
      .filter((orden) => {
        if (!q) return true;
        return [
          String(orden.numero),
          orden.cliente?.nombre ?? "",
          orden.vehiculo?.patente ?? "",
          orden.vehiculo?.marca ?? "",
          orden.vehiculo?.modelo ?? "",
          orden.descripcion ?? "",
          estados[orden.estado] ?? orden.estado,
        ].some((value) => value.toLowerCase().includes(q));
      });
  }, [ordenes.data, vehiculos.data, clientes.data, busqueda]);

  const cargando = ordenes.isLoading || vehiculos.isLoading || clientes.isLoading;
  const error = ordenes.error ?? vehiculos.error ?? clientes.error;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-sm text-muted-foreground"><History className="size-4" /> Registro de trabajos</p>
          <h1 className="font-display text-2xl font-bold">Historial del taller</h1>
          <p className="text-sm text-muted-foreground">Consultá órdenes anteriores, vehículos atendidos y el estado de cada trabajo.</p>
        </div>
        <Button variant="outline" onClick={() => void Promise.all([ordenes.refetch(), vehiculos.refetch(), clientes.refetch()])}>
          Actualizar
        </Button>
      </header>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input className="pl-9" value={busqueda} onChange={(event) => setBusqueda(event.target.value)} placeholder="Buscar por orden, cliente, patente o trabajo…" />
      </div>

      {cargando ? (
        <div className="flex justify-center rounded-xl border bg-card p-10"><LoaderCircle className="size-6 animate-spin text-muted-foreground" /></div>
      ) : error ? (
        <div className="rounded-xl border border-destructive/40 bg-card p-5 text-sm text-destructive">
          No se pudo cargar el historial: {error instanceof Error ? error.message : "Error inesperado"}
        </div>
      ) : filas.length === 0 ? (
        <div className="rounded-xl border border-dashed bg-card p-10 text-center">
          <CarFront className="mx-auto mb-3 size-9 text-muted-foreground" />
          <p className="font-semibold">{busqueda ? "No hay resultados para esa búsqueda" : "Todavía no hay órdenes en el historial"}</p>
          <p className="mt-1 text-sm text-muted-foreground">Las órdenes del taller aparecerán aquí automáticamente.</p>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-xs text-muted-foreground">{filas.length} {filas.length === 1 ? "orden encontrada" : "órdenes encontradas"} · se muestran hasta 300 registros recientes</p>
          {filas.map((orden) => (
            <article key={orden.id} className="space-y-3 rounded-xl border bg-card p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-muted-foreground">Orden de trabajo #{orden.numero}</p>
                  <h2 className="font-semibold">{orden.cliente?.nombre ?? "Cliente sin identificar"}</h2>
                  <p className="text-sm text-muted-foreground">
                    {[orden.vehiculo?.patente, orden.vehiculo?.marca, orden.vehiculo?.modelo].filter(Boolean).join(" · ") || "Vehículo sin identificar"}
                  </p>
                </div>
                <span className="rounded-full bg-muted px-3 py-1 text-xs font-semibold">{estados[orden.estado] ?? orden.estado}</span>
              </div>
              {orden.descripcion && <p className="text-sm">{orden.descripcion}</p>}
              <div className="flex flex-wrap gap-x-5 gap-y-1 border-t pt-3 text-xs text-muted-foreground">
                <span>Ingreso: {fecha(orden.fecha_ingreso)}</span>
                <span>Entrega: {fecha(orden.fecha_entrega)}</span>
                {orden.total !== null && <span>Total: {Number(orden.total).toLocaleString("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 })}</span>}
              </div>
              {orden.vehiculo_id && <a className="inline-flex text-sm font-medium text-primary underline-offset-4 hover:underline" href={"/panel/vehiculos/" + orden.vehiculo_id}>Ver ficha del vehículo</a>}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}