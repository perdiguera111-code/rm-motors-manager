import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import {
  ClipboardList, Plus, Car, CalendarDays, Gauge, ArrowRight, LoaderCircle,
  Clock3, History, Wrench, Save, CalendarClock, Trash2, Calculator, Search, Printer,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { miTallerQuery } from "@/lib/taller";
import { obtenerUrlsFotosVehiculos } from "@/lib/vehicle-photos";
import { puedeCambiarEstadoOrden, type EstadoOrden } from "@/lib/ordenes-trabajo";
import {
  ETIQUETAS_ESTADO_REPARACION,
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
  errorComponent: ({ error, reset }) => (
    <div className="mx-auto max-w-xl space-y-3 rounded-xl border border-destructive/40 bg-card p-6">
      <h1 className="font-display text-xl font-bold">No se pudo cargar esta sección</h1>
      <p className="text-sm text-muted-foreground">{error instanceof Error ? error.message : String(error)}</p>
      <Button type="button" onClick={reset}>Reintentar</Button>
    </div>
  ),
});

type Vehiculo = { id: string; patente: string; marca: string | null; modelo: string | null; km: number | null; cliente_id: string | null; foto_path: string | null };
type Orden = {
  id: string; numero: number; estado: string; descripcion: string | null;
  fecha_ingreso: string; fecha_entrega: string | null; fecha_estimada_entrega: string | null;
  estado_actualizado_en: string; km_ingreso: number | null; total: number;
  vehiculo_id: string | null; cliente_id: string | null; empleado_taller_id: string | null;
};
type EmpleadoInternoOrden = { id: string; nombre: string; apellido: string | null; especialidad: string | null; activo: boolean };
type Reparacion = {
  id: string; orden_id: string; descripcion: string; descripcion_publica: string;
  notas_internas: string | null; estado: EstadoReparacion; posicion: number;
};
type EventoEstado = {
  id: string; orden_id?: string; trabajo_id?: string;
  estado_anterior: string | null; estado_nuevo: string; ocurrido_en: string; actor_id: string | null;
};
type ItemOrden = {
  id: string; orden_id: string; tipo: "reparacion" | "repuesto" | "material";
  descripcion: string; cantidad: number; costo_unitario: number; precio_unitario: number;
  completado: boolean; posicion: number; producto_id: string | null;
};
type BorradorItemOrden = Omit<ItemOrden, "id" | "orden_id"> & { key: string };
const money = (value: number) => value.toLocaleString("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 2 });
const LABEL: Record<string, string> = {
  recibido: "Vehículo recibido", diagnostico: "En diagnóstico",
  esperando_autorizacion: "Esperando autorización", reparacion: "En reparación",
  esperando_repuestos: "Esperando repuestos", pruebas: "En pruebas",
  listo_para_retirar: "Listo para entregar", completado: "Completado",
  entregado: "Entregado", cancelado: "Cancelado", pendiente: "Pendiente",
};
const ESTADOS: EstadoOrden[] = [
  "recibido", "diagnostico", "esperando_autorizacion", "reparacion",
  "esperando_repuestos", "pruebas", "listo_para_retirar", "completado", "entregado", "cancelado",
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
  const [busquedaOrden, setBusquedaOrden] = useState("");
  const [estadoFiltro, setEstadoFiltro] = useState("todas");
  const [vehiculoId, setVehiculoId] = useState("");
  const [empleadoTallerId, setEmpleadoTallerId] = useState("");
  const [km, setKm] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [etaPorOrden, setEtaPorOrden] = useState<Record<string, string>>({});
  const [ordenParaTrabajo, setOrdenParaTrabajo] = useState<Orden | null>(null);
  const [descripcionTrabajo, setDescripcionTrabajo] = useState("");
  const [descripcionPublica, setDescripcionPublica] = useState("");
  const [notasInternas, setNotasInternas] = useState("");
  const [ordenParaCostos, setOrdenParaCostos] = useState<Orden | null>(null);
  const [itemsCostos, setItemsCostos] = useState<BorradorItemOrden[]>([]);
  const [ordenParaImprimir, setOrdenParaImprimir] = useState<string | null>(null);
  const [vistaOrdenes, setVistaOrdenes] = useState<"lista" | "cuadricula">("cuadricula");
  const [openOrderId, setOpenOrderId] = useState<string | null>(null);

  useEffect(() => { const ordenId = new URLSearchParams(window.location.search).get("orden"); if (ordenId) { setBusquedaOrden(ordenId); setOpenOrderId(ordenId); setVistaOrdenes("cuadricula"); } }, []);

  const ordenesQuery = useQuery({
    queryKey: ["ordenes-trabajo", taller?.id],
    enabled: Boolean(taller?.id),
    queryFn: async (): Promise<Orden[]> => {
      const { data, error } = await supabase.from("ordenes_trabajo").select("*").eq("taller_id", taller!.id).order("fecha_ingreso", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Orden[];
    },
  });
  const clientesOrdenQuery = useQuery({
    queryKey: ["clientes-ordenes", taller?.id],
    enabled: Boolean(taller?.id),
    queryFn: async (): Promise<{ id: string; nombre: string; telefono: string | null }[]> => {
      const { data, error } = await supabase.from("clientes").select("id,nombre,telefono").eq("taller_id", taller!.id).order("nombre");
      if (error) throw error;
      return data ?? [];
    },
  });
  const vehiculosQuery = useQuery({
    queryKey: ["vehiculos-ordenes", taller?.id],
    enabled: Boolean(taller?.id),
    queryFn: async (): Promise<Vehiculo[]> => {
      const { data, error } = await supabase.from("vehiculos").select("id,patente,marca,modelo,km,cliente_id,foto_path").eq("taller_id", taller!.id).order("patente");
      if (error) throw error;
      return (data ?? []) as Vehiculo[];
    },
  });
  const empleadosOrdenQuery = useQuery({
    queryKey: ["empleados-internos-ordenes", taller?.id],
    enabled: Boolean(taller?.id),
    queryFn: async (): Promise<EmpleadoInternoOrden[]> => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabase as any).from("empleados_taller")
        .select("id,nombre,apellido,especialidad,activo").eq("taller_id", taller!.id).order("nombre");
      if (error) throw error;
      return (data ?? []) as EmpleadoInternoOrden[];
    },
  });
  const empleadoPorId = useMemo(() => new Map((empleadosOrdenQuery.data ?? []).map((empleado) => [empleado.id, empleado])), [empleadosOrdenQuery.data]);
  const rutasFotosOrdenes = useMemo(
    () => [...new Set((vehiculosQuery.data ?? []).map((v) => v.foto_path).filter((path): path is string => Boolean(path)))].sort(),
    [vehiculosQuery.data],
  );
  const fotosOrdenesQuery = useQuery({
    queryKey: ["vehicle-photo-urls", ...rutasFotosOrdenes],
    enabled: rutasFotosOrdenes.length > 0,
    staleTime: 50 * 60 * 1000,
    queryFn: () => obtenerUrlsFotosVehiculos(rutasFotosOrdenes),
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
  const pagosOrdenQuery = useQuery({
    queryKey: ["pagos-ordenes", taller?.id], enabled: Boolean(taller?.id), refetchInterval: 15000,
    queryFn: async () => { const { data, error } = await supabase.from("movimientos_caja").select("orden_id,tipo,monto,anulado_en").eq("taller_id", taller!.id).eq("tipo", "ingreso").not("orden_id", "is", null).is("anulado_en", null); if (error) throw error; return data ?? []; },
  });
  const itemsOrdenQuery = useQuery({
    queryKey: ["items-economicos-orden", taller?.id],
    enabled: Boolean(taller?.id),
    queryFn: async (): Promise<ItemOrden[]> => {
      const { data, error } = await supabase.from("orden_items").select("*").eq("taller_id", taller!.id).order("posicion");
      if (error) throw error;
      return (data ?? []) as ItemOrden[];
    },
  });
  const papeleraDisponibleQuery = useQuery({
    queryKey: ["papelera-disponible", taller?.id],
    enabled: taller?.rol === "dueno",
    queryFn: async () => {
      const { error } = await supabase.from("papelera_registros").select("id").limit(1);
      return !error;
    },
  });
  const presupuestosVinculadosQuery = useQuery({
    queryKey: ["presupuestos-vinculados-ordenes", taller?.id],
    enabled: Boolean(taller?.id),
    queryFn: async () => {
      const { data, error } = await supabase.from("presupuestos").select("orden_id").eq("taller_id", taller!.id).not("orden_id", "is", null);
      if (error) throw error;
      return data ?? [];
    },
  });

  const vehiculos = useMemo(() => new Map((vehiculosQuery.data ?? []).map((v) => [v.id, v])), [vehiculosQuery.data]);
  const clientesOrden = useMemo(() => new Map((clientesOrdenQuery.data ?? []).map((cliente) => [cliente.id, cliente])), [clientesOrdenQuery.data]);
  const nombresUsuarios = useMemo(
    () => new Map((perfilesQuery.data ?? []).map((perfil) => [perfil.user_id, perfil.nombre || "Usuario del taller"])),
    [perfilesQuery.data],
  );
  const reparacionesPorOrden = useMemo(() => {
    const agrupadas = new Map<string, Reparacion[]>();
    for (const trabajo of reparacionesQuery.data ?? []) {
      const actuales = agrupadas.get(trabajo.orden_id) ?? [];
      actuales.push(trabajo);
      agrupadas.set(trabajo.orden_id, actuales);
    }
    return agrupadas;
  }, [reparacionesQuery.data]);
  const itemsPorOrden = useMemo(() => {
    const agrupados = new Map<string, ItemOrden[]>();
    for (const item of itemsOrdenQuery.data ?? []) {
      const actuales = agrupados.get(item.orden_id) ?? [];
      actuales.push(item);
      agrupados.set(item.orden_id, actuales);
    }
    return agrupados;
  }, [itemsOrdenQuery.data]);
  const ordenesDesdePresupuesto = useMemo(() => new Set((presupuestosVinculadosQuery.data ?? []).map((item) => item.orden_id).filter((id): id is string => id !== null)), [presupuestosVinculadosQuery.data]);
  const pagosPorOrden = useMemo(() => { const mapa = new Map<string, number>(); for (const pago of pagosOrdenQuery.data ?? []) if (pago.orden_id) mapa.set(pago.orden_id, (mapa.get(pago.orden_id) ?? 0) + Number(pago.monto || 0)); return mapa; }, [pagosOrdenQuery.data]);
  const esOrdenDePresupuesto = Boolean(ordenParaCostos && ordenesDesdePresupuesto.has(ordenParaCostos.id));
  const totalCostosBorrador = useMemo(() => itemsCostos.reduce((sum, item) => sum + item.cantidad * item.costo_unitario, 0), [itemsCostos]);
  const totalVentaBorrador = useMemo(() => itemsCostos.reduce((sum, item) => sum + item.cantidad * item.precio_unitario, 0), [itemsCostos]);
  const abrirCostos = (orden: Orden) => {
    setOrdenParaCostos(orden);
    setItemsCostos((itemsPorOrden.get(orden.id) ?? []).map((item) => ({
      key: item.id, tipo: item.tipo, descripcion: item.descripcion, cantidad: item.cantidad,
      costo_unitario: item.costo_unitario, precio_unitario: item.precio_unitario,
      completado: item.completado, posicion: item.posicion, producto_id: item.producto_id,
    })));
  };
  const agregarItemCosto = () => setItemsCostos((actuales) => [...actuales, {
    key: crypto.randomUUID(), tipo: "reparacion", descripcion: "", cantidad: 1,
    costo_unitario: 0, precio_unitario: 0, completado: false, posicion: actuales.length, producto_id: null,
  }]);
  const actualizarItemCosto = (key: string, cambios: Partial<BorradorItemOrden>) =>
    setItemsCostos((actuales) => actuales.map((item) => item.key === key ? { ...item, ...cambios } : item));

  const crear = useMutation({
    mutationFn: async () => {
      const v = vehiculos.get(vehiculoId);
      if (!v) throw new Error("Elegí un vehículo válido");
      const kilometraje = km.trim() ? Number(km) : v.km;
      if (kilometraje !== null && (!Number.isFinite(kilometraje) || kilometraje < 0)) throw new Error("Kilometraje inválido");
      const { error } = await supabase.from("ordenes_trabajo").insert({
        taller_id: taller!.id, cliente_id: v.cliente_id, vehiculo_id: v.id,
        empleado_taller_id: empleadoTallerId || null,
        km_ingreso: kilometraje, descripcion: descripcion.trim() || null, estado: "recibido",
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["ordenes-trabajo", taller?.id] });
      await qc.invalidateQueries({ queryKey: ["historial-estados-orden", taller?.id] });
      toast.success("Orden de trabajo creada");
      setCrearAbierto(false); setVehiculoId(""); setEmpleadoTallerId(""); setKm(""); setDescripcion("");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo crear la orden"),
  });

  const asignarEmpleadoOrden = useMutation({
    mutationFn: async ({ ordenId, empleadoId }: { ordenId: string; empleadoId: string | null }) => {
      const { error } = await supabase.from("ordenes_trabajo").update({ empleado_taller_id: empleadoId })
        .eq("id", ordenId).eq("taller_id", taller!.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["ordenes-trabajo", taller?.id] });
      toast.success("Responsable de la orden actualizado.");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "No se pudo asignar el responsable."),
  });

  const cambiarEstado = useMutation({
    mutationFn: async ({ orden, estado }: { orden: Orden; estado: EstadoOrden }) => {
      const actual = ESTADOS.includes(orden.estado as EstadoOrden) ? orden.estado as EstadoOrden : orden.estado === "pendiente" ? "recibido" : null;
      if (!actual || !puedeCambiarEstadoOrden(actual, estado)) throw new Error("Cambio de estado no permitido");
      const recibido = pagosPorOrden.get(orden.id) ?? 0;
      if (estado === "entregado" && Number(orden.total || 0) > 0 && recibido <= 0) {
        throw new Error("Registrá primero un movimiento de cobro en Caja. Si queda saldo, seguirá figurando como pendiente.");
      }
      if (estado === "entregado") {
        const { data, error } = await supabase.rpc("finalizar_entrega_orden", { _orden_id: orden.id });
        if (error) throw error;
        const { error: trabajosError } = await supabase.from("trabajos_orden").update({ estado: "entregado" })
          .eq("orden_id", orden.id).eq("taller_id", taller!.id).neq("estado", "no_realizado");
        if (trabajosError) throw trabajosError;
        return Number(data ?? 0);
      }
      // Al pasar a "listo para entregar", primero se finalizan los trabajos.
      // El trigger de la orden comprueba esos renglones antes de aceptar el nuevo estado.
      if (estado === "listo_para_retirar") {
        const { error: trabajosError } = await supabase.from("trabajos_orden").update({ estado })
          .eq("orden_id", orden.id).eq("taller_id", taller!.id).neq("estado", "no_realizado");
        if (trabajosError) throw trabajosError;
      }
      const { error } = await supabase.from("ordenes_trabajo").update({ estado })
        .eq("id", orden.id).eq("taller_id", taller!.id);
      if (error) throw error;
      if (estado !== "completado" && estado !== "cancelado" && estado !== "listo_para_retirar") {
        const { error: trabajosError } = await supabase.from("trabajos_orden").update({ estado })
          .eq("orden_id", orden.id).eq("taller_id", taller!.id).neq("estado", "no_realizado");
        if (trabajosError) throw trabajosError;
      }
      return 0;
    },
    onSuccess: async (certificadosEmitidos, variables) => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["ordenes-trabajo", taller?.id] }),
        qc.invalidateQueries({ queryKey: ["historial-estados-orden", taller?.id] }),
        qc.invalidateQueries({ queryKey: ["trabajos-orden", taller?.id] }),
        qc.invalidateQueries({ queryKey: ["historial-estados-reparacion", taller?.id] }),
        qc.invalidateQueries({ queryKey: ["certificados-garantia", taller?.id] }),
        qc.invalidateQueries({ queryKey: ["garantias-reparaciones", taller?.id] }),
      ]);
      if (certificadosEmitidos > 0) toast.success(`Entrega registrada y ${certificadosEmitidos} garantía(s) generada(s).`);
      else toast.success("Estado de la orden actualizado.");
      if (variables.estado === "listo_para_retirar") {
        window.location.assign(`/panel/caja?orden=${encodeURIComponent(variables.orden.id)}`);
      }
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

  const eliminarOrden = useMutation({
    mutationFn: async (orden: Orden) => {
      if (taller?.rol !== "dueno") throw new Error("Sólo el dueño puede enviar órdenes a la papelera.");
      if (!papeleraDisponibleQuery.data) throw new Error("La papelera todavía no está habilitada en esta base de datos.");
      const { error } = await supabase.from("ordenes_trabajo").delete().eq("id", orden.id).eq("taller_id", taller!.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["ordenes-trabajo", taller?.id] }),
        qc.invalidateQueries({ queryKey: ["historial-estados-orden", taller?.id] }),
        qc.invalidateQueries({ queryKey: ["trabajos-orden", taller?.id] }),
        qc.invalidateQueries({ queryKey: ["items-economicos-orden", taller?.id] }),
        qc.invalidateQueries({ queryKey: ["papelera-registros"] }),
      ]);
      toast.success("Orden enviada a la papelera. Podés recuperarla desde esa sección.");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo eliminar la orden."),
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

  const guardarItemsEconomicos = useMutation({
    mutationFn: async () => {
      if (!ordenParaCostos) throw new Error("No hay una orden seleccionada");
      const payload = itemsCostos.map(({ key: _key, ...item }, posicion) => ({ ...item, posicion }));
      const { data, error } = await supabase.rpc("guardar_items_orden", {
        _orden_id: ordenParaCostos.id,
        _items: payload,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["items-economicos-orden", taller?.id] });
      await qc.invalidateQueries({ queryKey: ["ordenes-trabajo", taller?.id] });
      toast.success("Conceptos y total de la orden guardados");
      setOrdenParaCostos(null);
      setItemsCostos([]);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudieron guardar los conceptos"),
  });

  const ordenes = useMemo(() => ordenesQuery.data ?? [], [ordenesQuery.data]);
  const ordenesFiltradas = useMemo(() => {
    const q = busquedaOrden.trim().toLocaleLowerCase("es");
    return ordenes.filter((orden) => {
      if (estadoFiltro !== "todas" && orden.estado !== estadoFiltro) return false;
      if (!q) return true;
      const vehiculo = orden.vehiculo_id ? vehiculos.get(orden.vehiculo_id) : undefined;
      return [
        String(orden.numero), orden.id, orden.descripcion ?? "", orden.estado,
        vehiculo?.patente ?? "", vehiculo?.marca ?? "", vehiculo?.modelo ?? "",
      ].some((valor) => valor.toLocaleLowerCase("es").includes(q));
    });
  }, [ordenes, vehiculos, busquedaOrden, estadoFiltro]);
  const cargando = ordenesQuery.isLoading || vehiculosQuery.isLoading || reparacionesQuery.isLoading || itemsOrdenQuery.isLoading || presupuestosVinculadosQuery.isLoading || pagosOrdenQuery.isLoading;
  const errorPorConsulta = [
    { etiqueta: "órdenes", error: ordenesQuery.error },
    { etiqueta: "vehículos", error: vehiculosQuery.error },
    { etiqueta: "reparaciones", error: reparacionesQuery.error },
    { etiqueta: "renglones de OT", error: itemsOrdenQuery.error },
    { etiqueta: "presupuestos vinculados", error: presupuestosVinculadosQuery.error },
    { etiqueta: "pagos", error: pagosOrdenQuery.error },
  ].find((consulta) => Boolean(consulta.error));
  const error = errorPorConsulta?.error ?? null;
  const mensajeError = error instanceof Error ? error.message : error ? JSON.stringify(error) : "Error desconocido";
  const historialVehiculo = vehiculoId
    ? ordenes.filter((orden) => orden.vehiculo_id === vehiculoId).slice(0, 4)
    : [];
  const palabrasProblema = descripcion.toLocaleLowerCase("es").normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/[^a-z0-9]+/).filter((p) => p.length >= 4 && !["para", "hace", "este", "esta", "tiene", "vehiculo", "auto", "cuando"].includes(p));
  const casosSimilares = palabrasProblema.length > 0
    ? ordenes.filter((orden) => orden.vehiculo_id && orden.vehiculo_id !== vehiculoId && orden.descripcion)
      .map((orden) => {
        const texto = (orden.descripcion ?? "").toLocaleLowerCase("es").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        const coincidencias = palabrasProblema.filter((palabra) => texto.includes(palabra)).length;
        return { orden, coincidencias, porcentaje: coincidencias / palabrasProblema.length };
      })
      .filter((caso) => caso.porcentaje >= 0.5)
      .sort((a, b) => b.porcentaje - a.porcentaje)
      .slice(0, 3)
    : [];

  return <div className="space-y-5">
    <style>{`@page { size: A4; margin: 10mm; } @media print { body * { visibility: hidden !important; } .orden-print[data-printing="true"], .orden-print[data-printing="true"] * { visibility: visible !important; } .orden-print[data-printing="true"] { display: block !important; position: absolute; inset: 0 auto auto 0; width: 100%; padding: 0; color: #111 !important; background: #fff !important; font-family: Arial, sans-serif; font-size: 10px; } .orden-print table { width: 100%; border-collapse: collapse; } .orden-print th, .orden-print td { border: 1px solid #bbb; padding: 6px; text-align: left; vertical-align: top; } .orden-print .num { text-align: right; white-space: nowrap; } .orden-print .red-panel { background: #bd1018 !important; color: #fff !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; } .orden-print .black-panel { background: #111 !important; color: #fff !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; } .orden-print .gray-panel { background: #eee !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; } .orden-no-print { display: none !important; } }`}</style>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="font-display text-2xl font-bold">Órdenes de trabajo</h1><p className="text-sm text-muted-foreground">Ingresos, seguimiento individual, fechas estimadas y entrega.</p></div>
      <Button size="lg" className="h-11" onClick={() => setCrearAbierto(true)}><Plus className="size-4" /> Nueva orden</Button>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2"><div className="inline-flex rounded-lg border border-border bg-card p-1"><button type="button" onClick={() => setVistaOrdenes("lista")} aria-pressed={vistaOrdenes === "lista"} className={`rounded-md px-4 py-2 text-sm font-semibold transition-colors ${vistaOrdenes === "lista" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`}>Lista</button><button type="button" onClick={() => setVistaOrdenes("cuadricula")} aria-pressed={vistaOrdenes === "cuadricula"} className={`rounded-md px-4 py-2 text-sm font-semibold transition-colors ${vistaOrdenes === "cuadricula" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`}>Cuadrícula</button></div></div>
    <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_220px]">
      <div className="relative"><Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input aria-label="Buscar órdenes" placeholder="Buscar por número, patente, marca, modelo o trabajo…" className="h-11 pl-10" value={busquedaOrden} onChange={(event) => setBusquedaOrden(event.target.value)} /></div>
      <select aria-label="Filtrar órdenes por estado" value={estadoFiltro} onChange={(event) => setEstadoFiltro(event.target.value)} className="h-11 rounded-md border border-input bg-background px-3 text-sm">
        <option value="todas">Todos los estados</option>
        {ESTADOS.map((estado) => <option key={estado} value={estado}>{LABEL[estado]}</option>)}
      </select>
    </div>
    {cargando ? <div className="flex items-center justify-center gap-2 rounded-xl border p-10 text-muted-foreground"><LoaderCircle className="size-5 animate-spin" /> Cargando órdenes…</div>
    : error ? <div className="space-y-1 rounded-xl border border-destructive/40 p-5 text-sm text-destructive"><p className="font-semibold">No se pudieron cargar las órdenes ({errorPorConsulta?.etiqueta ?? "consulta"}).</p><p className="break-words">{mensajeError}</p></div>
    : ordenes.length === 0 ? <div className="rounded-xl border border-dashed p-10 text-center"><ClipboardList className="mx-auto mb-3 size-9 text-muted-foreground" /><p className="font-semibold">Todavía no hay órdenes de trabajo</p><p className="mt-1 text-sm text-muted-foreground">Creá una orden para registrar el ingreso de un vehículo.</p><Button className="mt-4" onClick={() => setCrearAbierto(true)}><Plus className="size-4" /> Crear primera orden</Button></div>
    : ordenesFiltradas.length === 0 ? <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">No hay órdenes que coincidan con la búsqueda o el estado seleccionado.</div>
    : vistaOrdenes === "lista" ? <div className="overflow-x-auto rounded-xl border border-slate-700 bg-[#161b26] shadow-lg"><table className="w-full min-w-[1120px] border-collapse text-left text-[12px] text-slate-200"><thead className="bg-[#12151d] text-[11px] uppercase tracking-wide text-slate-400"><tr>{["Orden","Fecha","Cliente","Vehículo","KM ingreso","Problema reportado","Responsable","Estado","Total","Acciones"].map((h)=><th key={h} className="whitespace-nowrap border-b border-slate-700 px-3 py-3 font-semibold">{h}</th>)}</tr></thead><tbody>{ordenesFiltradas.map((o)=>{const v=o.vehiculo_id?vehiculos.get(o.vehiculo_id):undefined;const cliente=o.cliente_id?clientesOrden.get(o.cliente_id):undefined;const estado=LABEL[o.estado]??o.estado;const color=o.estado==="pendiente"?"border-rose-900 bg-rose-950/60 text-rose-200":o.estado==="listo_para_retirar"?"border-emerald-900 bg-emerald-950/50 text-emerald-200":o.estado==="cancelado"?"border-slate-700 bg-slate-800 text-slate-400":o.estado==="recibido"?"border-violet-900 bg-violet-950/50 text-violet-200":"border-orange-900 bg-orange-950/40 text-orange-200";return <tr key={o.id} className="border-b border-[#252c3a] transition-colors hover:bg-[#1d2432]"><td className="whitespace-nowrap px-3 py-4 font-bold text-orange-500">#{String(o.numero).padStart(4,"0")}</td><td className="whitespace-nowrap px-3 py-4 text-slate-300">{new Date(o.fecha_ingreso).toLocaleDateString("es-AR")}</td><td className="max-w-[180px] px-3 py-4 font-semibold text-slate-100">{cliente?.nombre??"—"}</td><td className="max-w-[190px] px-3 py-4 leading-snug text-slate-300"><span className="font-semibold">{v?.patente??"Sin patente"}</span><br/>{[v?.marca,v?.modelo].filter(Boolean).join(" ")||"Vehículo sin datos"}</td><td className="whitespace-nowrap px-3 py-4 font-semibold text-sky-400">{o.km_ingreso!=null?o.km_ingreso.toLocaleString("es-AR")+" km":"—"}</td><td className="max-w-[210px] px-3 py-4 leading-snug text-slate-300"><span className="line-clamp-2">{o.descripcion||"Sin detalle"}</span></td><td className="px-3 py-3"><select aria-label={`Responsable de la orden ${o.numero}`} value={o.empleado_taller_id ?? ""} onChange={(event)=>asignarEmpleadoOrden.mutate({ordenId:o.id,empleadoId:event.target.value||null})} disabled={asignarEmpleadoOrden.isPending} className="h-8 min-w-36 rounded-md border border-slate-600 bg-[#232a3b] px-2 text-[11px] text-slate-100"><option value="">Sin asignar</option>{(empleadosOrdenQuery.data??[]).filter(e=>e.activo||e.id===o.empleado_taller_id).map(e=><option key={e.id} value={e.id}>{[e.nombre,e.apellido].filter(Boolean).join(" ")}{e.activo?"":" (inactivo)"}</option>)}</select></td><td className="whitespace-nowrap px-3 py-4"><select aria-label={`Cambiar estado de la orden ${o.numero}`} value={o.estado === "pendiente" ? "recibido" : o.estado} onChange={(event) => cambiarEstado.mutate({ orden: o, estado: event.target.value as EstadoOrden })} disabled={cambiarEstado.isPending} className={`max-w-44 rounded-md border px-2 py-1 text-[11px] font-semibold ${color}`}><option value={o.estado === "pendiente" ? "recibido" : o.estado}>{estado}</option>{ESTADOS.filter((s) => s !== o.estado && (s !== "entregado" || (Number(o.total || 0) <= 0 || (pagosPorOrden.get(o.id) ?? 0) > 0))).map((s) => <option key={s} value={s}>{LABEL[s]}</option>)}</select></td><td className="whitespace-nowrap px-3 py-4 text-right font-bold text-white">{money(Number(o.total||0))}</td><td className="px-3 py-4"><div className="flex min-w-[180px] flex-wrap gap-1.5"><Button size="sm" variant="outline" className="h-7 border-slate-600 bg-[#232a3b] px-2 text-[11px] text-slate-200" onClick={()=>{setOrdenParaImprimir(o.id);window.setTimeout(()=>window.print(),180);}}><Printer className="mr-1 size-3"/>Imprimir</Button>{o.estado==="listo_para_retirar"&&<a href={`/panel/caja?orden=${encodeURIComponent(o.id)}`} className="inline-flex h-7 items-center rounded-md border border-amber-800 bg-[#423321] px-2 text-[11px] font-semibold text-amber-300">Cobros</a>}<button type="button" onClick={() => { setVistaOrdenes("cuadricula"); setOpenOrderId(o.id); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="inline-flex h-7 items-center rounded-md border border-slate-600 bg-[#232a3b] px-2 text-[11px] text-slate-200">Ver OT</button>{taller?.rol==="dueno"&&papeleraDisponibleQuery.data&&<Button size="sm" variant="destructive" className="h-7 px-2 text-[11px]" disabled={eliminarOrden.isPending} onClick={()=>{if(window.confirm("¿Enviar la orden #"+o.numero+" a la papelera? Podrás recuperarla después."))eliminarOrden.mutate(o);}}><Trash2 className="size-3"/></Button>}</div></td></tr>;})}</tbody></table></div>
    : <div className="grid gap-3 lg:grid-cols-2">{ordenesFiltradas.map((o) => {
      const v = o.vehiculo_id ? vehiculos.get(o.vehiculo_id) : undefined;
      const empleadoResponsable = o.empleado_taller_id ? empleadoPorId.get(o.empleado_taller_id) : undefined;
      const actual = ESTADOS.includes(o.estado as EstadoOrden) ? o.estado as EstadoOrden : o.estado === "pendiente" ? "recibido" : null;
      const lineas = reparacionesPorOrden.get(o.id) ?? [];
      const recibido = pagosPorOrden.get(o.id) ?? 0;
      const puedeEntregar = Number(o.total || 0) <= 0 || recibido > 0;
      const siguientes = actual ? ESTADOS.filter((s) => puedeCambiarEstadoOrden(actual, s) && (s !== "entregado" || puedeEntregar)) : [];
      const etaValue = etaPorOrden[o.id] ?? (o.fecha_estimada_entrega ? aFechaLocalInput(o.fecha_estimada_entrega) : "");
      const historialOrden = (historialOrdenesQuery.data ?? []).filter((evento) => evento.orden_id === o.id);
      return <article id={`orden-${o.id}`} key={o.id} className="scroll-mt-24 rounded-xl border bg-card shadow-xs">
        <details className="group" open={openOrderId === o.id}>
          <summary onClick={(event) => { event.preventDefault(); setOpenOrderId((current) => current === o.id ? null : o.id); }} className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 p-4 [&::-webkit-details-marker]:hidden">
            <div className="basis-full">
              <div className="h-40 w-full overflow-hidden rounded-lg bg-muted">
                {v?.foto_path && fotosOrdenesQuery.data?.[v.foto_path]
                  ? <img src={fotosOrdenesQuery.data[v.foto_path]} alt={`Foto de ${v.marca ?? "vehículo"} ${v.modelo ?? ""} · ${v.patente}`} className="h-full w-full object-cover" loading="lazy" />
                  : <div className="grid h-full w-full place-items-center"><Car className="size-14 text-muted-foreground/40" /></div>}
              </div>
              <div className="mt-3 min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Orden #{o.numero}</p>
                <p className="mt-1 flex items-center gap-2 font-mono text-base font-bold tracking-wider">{v?.patente ?? "Vehículo sin asignar"}</p>
                <p className="text-sm text-muted-foreground">{[v?.marca,v?.modelo].filter(Boolean).join(" ") || "Sin datos del vehículo"}</p>{empleadoResponsable && <p className="text-xs text-muted-foreground">Responsable: {[empleadoResponsable.nombre, empleadoResponsable.apellido].filter(Boolean).join(" ")}</p>}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-foreground">{LABEL[o.estado] ?? o.estado}</span>
              <span className="text-right text-xs text-muted-foreground">Saldo: <b className="text-foreground">{money(Math.max(0, Number(o.total || 0) - recibido))}</b></span>
              <span className="text-xs text-muted-foreground transition-transform group-open:rotate-180">⌄</span>
            </div>
          </summary>
          <div className="space-y-3 border-t p-4">
            <div className="flex flex-wrap items-center gap-2"><Label htmlFor={`orden-responsable-${o.id}`}>Mecánico responsable</Label><select id={`orden-responsable-${o.id}`} value={o.empleado_taller_id ?? ""} onChange={(event) => asignarEmpleadoOrden.mutate({ ordenId: o.id, empleadoId: event.target.value || null })} disabled={asignarEmpleadoOrden.isPending} className="h-9 min-w-52 rounded-md border border-input bg-background px-3 text-sm"><option value="">Sin asignar</option>{(empleadosOrdenQuery.data ?? []).map((empleado) => <option key={empleado.id} value={empleado.id}>{[empleado.nombre, empleado.apellido].filter(Boolean).join(" ")}{empleado.activo ? "" : " (inactivo)"}</option>)}</select></div>
        <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Orden #{o.numero}</p><p className="mt-1 flex items-center gap-2 font-mono text-lg font-bold tracking-wider"><Car className="size-4 text-primary" />{v?.patente ?? "Vehículo sin asignar"}</p><p className="text-sm text-muted-foreground">{[v?.marca,v?.modelo].filter(Boolean).join(" ") || "Sin datos del vehículo"}</p></div><div className="flex shrink-0 flex-col items-end gap-2"><span className="rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-foreground">{LABEL[o.estado] ?? o.estado}</span>{o.estado === "listo_para_retirar" && <a href={`/panel/caja?orden=${encodeURIComponent(o.id)}`} className="orden-no-print inline-flex h-9 items-center justify-center rounded-md bg-primary px-3 text-sm font-semibold text-primary-foreground hover:opacity-90">Cobrar</a>}<Button className="orden-no-print" size="sm" variant="outline" onClick={() => { setOrdenParaImprimir(o.id); window.setTimeout(() => window.print(), 180); }}><Printer className="size-3.5" /> Imprimir OT</Button>{taller?.rol === "dueno" && papeleraDisponibleQuery.data && <Button className="orden-no-print" size="sm" variant="destructive" disabled={eliminarOrden.isPending} onClick={() => { if (window.confirm("¿Enviar la orden #" + o.numero + " a la papelera? Podrás recuperarla después.")) eliminarOrden.mutate(o); }}><Trash2 className="size-3.5" /> Eliminar OT</Button>}</div></div>
        <p className="text-xs text-muted-foreground">Recibido: {money(recibido)} · Saldo pendiente: {money(Math.max(0, Number(o.total || 0) - recibido))}</p>
        <section className="orden-print hidden text-black" data-printing={ordenParaImprimir === o.id ? "true" : "false"}>
          <div className="grid grid-cols-[1.35fr_1fr] gap-4 border-b-2 border-neutral-300 pb-3">
            <div className="flex items-start gap-3">{taller?.logoUrl && <img src={taller.logoUrl} alt="Logo del taller" className="h-16 w-16 object-contain" />}<div><h1 className="text-2xl font-black">{taller?.nombre ?? "R&M MOTORS"} <span className="text-red-700">TUCUMÁN</span></h1><p className="text-xs font-bold uppercase text-red-700">Donde la pasión y la confianza se encuentran</p><p className="mt-2 text-sm font-semibold">{taller?.telefono ?? ""}</p><p className="text-sm">{taller?.direccion ?? ""}</p></div></div>
            <div className="red-panel p-3"><h2 className="text-lg font-black">ORDEN DE TRABAJO</h2><p className="mt-2 text-sm font-semibold">Orden N.º: {o.numero}</p><p className="text-sm">Fecha de ingreso: {new Date(o.fecha_ingreso).toLocaleDateString("es-AR")}</p><p className="text-sm">Estado: {LABEL[o.estado] ?? o.estado}</p><p className="text-sm">Entrega estimada: {o.fecha_estimada_entrega ? new Date(o.fecha_estimada_entrega).toLocaleString("es-AR") : "A confirmar"}</p></div>
          </div>
          <table className="mt-3 text-sm"><tbody>
            <tr><td><b>Cliente:</b> {o.cliente_id ? clientesOrden.get(o.cliente_id)?.nombre ?? "Cliente registrado" : "—"}</td><td><b>Vehículo:</b> {[v?.marca,v?.modelo].filter(Boolean).join(" ") || "—"}</td></tr>
            <tr><td><b>Patente:</b> {v?.patente ?? "—"}<br/><b>Teléfono:</b> {o.cliente_id ? clientesOrden.get(o.cliente_id)?.telefono ?? "—" : "—"}</td><td><b>Kilometraje de ingreso:</b> {o.km_ingreso != null ? o.km_ingreso.toLocaleString("es-AR") + " km" : "—"}</td></tr>
          </tbody></table>
          <div className="black-panel mt-3 px-3 py-2 text-base font-black">MOTIVO DE INGRESO / TRABAJO SOLICITADO</div>
          <div className="min-h-12 border border-neutral-300 p-3 text-sm whitespace-pre-wrap">{o.descripcion || "Sin detalle informado."}</div>
          <div className="red-panel mt-3 px-3 py-2 text-base font-black">TRABAJO / REPUESTO</div>
          <table className="text-sm"><thead><tr className="gray-panel"><th>Descripción</th><th className="num">Cant.</th><th>Tipo</th></tr></thead><tbody>
            {(() => { const trabajos=lineas.map((linea)=>({id:linea.id,descripcion:linea.descripcion_publica,cantidad:1,tipo:"Mano de obra"})); const items=(itemsPorOrden.get(o.id)??[]).filter((item)=>item.tipo!=="reparacion").map((item)=>({id:item.id,descripcion:item.descripcion,cantidad:item.cantidad,tipo:item.tipo==="repuesto"?"Repuesto":"Material"})); const filas=[...trabajos,...items]; return filas.length?filas.map((item,index)=><tr key={item.id}><td>{index+1}. {item.descripcion}</td><td className="num">{item.cantidad}</td><td>{item.tipo}</td></tr>):<tr><td colSpan={3}>Sin trabajos ni repuestos cargados.</td></tr>; })()}
          </tbody></table>
          <div className="mt-3"><div className="black-panel px-3 py-2 text-base font-black">OBSERVACIONES / PENDIENTES</div><div className="min-h-16 border border-neutral-300 p-3 text-sm">________________________________________________________________________________<br/>________________________________________________________________________________<br/>________________________________________________________________________________</div></div>
          <div className="mt-12 grid grid-cols-2 gap-16 text-center text-sm"><div className="border-t border-black pt-2">Firma del cliente / conformidad</div><div className="border-t border-black pt-2">Firma del responsable técnico</div></div>
          <div className="mt-8 border-y-2 border-red-700 py-2 text-center text-sm font-bold text-red-700">R&M MOTORS &nbsp; | &nbsp; Documento interno de trabajo</div>
        </section>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground"><span className="flex items-center gap-1"><CalendarDays className="size-3.5" />Ingreso: {new Date(o.fecha_ingreso).toLocaleDateString("es-AR")}</span>{o.km_ingreso != null && <span className="flex items-center gap-1"><Gauge className="size-3.5" />{o.km_ingreso.toLocaleString("es-AR")} km</span>}</div>
        {o.descripcion && <p className="whitespace-pre-wrap text-sm">{o.descripcion}</p>}

        <section className="space-y-2 rounded-lg border p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div><p className="flex items-center gap-2 text-sm font-semibold"><Calculator className="size-4" /> Resumen económico</p><p className="mt-1 text-lg font-bold">{money(o.total)}</p></div>
            <Button size="sm" variant="outline" disabled={itemsOrdenQuery.isLoading || presupuestosVinculadosQuery.isLoading} onClick={() => abrirCostos(o)}><Save className="size-3.5" /> Editar conceptos</Button>
          </div>
          {(itemsPorOrden.get(o.id) ?? []).length > 0 && <div className="space-y-1 border-t pt-2 text-xs text-muted-foreground">
            {(itemsPorOrden.get(o.id) ?? []).map((item) => <div key={item.id} className="flex justify-between gap-2"><span>{item.cantidad} × {item.descripcion}</span><span className="shrink-0">{money(item.cantidad * item.precio_unitario)}</span></div>)}
          </div>}
          <p className="text-xs text-muted-foreground">Separá reparaciones, repuestos y materiales; el total se actualiza al guardar.</p>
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
            const historialLinea = (historialReparacionesQuery.data ?? []).filter((evento) => evento.trabajo_id === linea.id);
            return <div key={linea.id} className="space-y-2 rounded-lg border p-3">
              <div className="flex flex-wrap items-start justify-between gap-2"><p className="text-sm font-medium">{linea.descripcion_publica}</p><span className="rounded-full bg-accent px-2 py-0.5 text-xs">{ETIQUETAS_ESTADO_REPARACION[linea.estado]}</span></div>
              {linea.notas_internas && <p className="text-xs text-muted-foreground">Nota interna: {linea.notas_internas}</p>}
              <p className="text-xs text-muted-foreground">El estado se actualiza desde la orden completa.</p>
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
        {o.estado === "listo_para_retirar" && Number(o.total || 0) > recibido && <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><span>La orden puede quedar lista aunque tenga saldo pendiente. El cobro se administra por separado.</span><a className="font-semibold underline" href={`/panel/caja?orden=${o.id}`}>Ir a Caja</a></div>}
        <details className="border-t pt-2 text-xs">
          <summary className="flex cursor-pointer items-center gap-1 text-muted-foreground"><History className="size-3.5" /> Historial de estados de la orden</summary>
          <ol className="mt-2 space-y-1 pl-5">
            {historialOrden.map((evento) => <li key={evento.id}>{fechaHora(evento.ocurrido_en)} · {evento.actor_id ? nombresUsuarios.get(evento.actor_id) ?? "Usuario del taller" : "Sistema"} · {evento.estado_anterior ? LABEL[evento.estado_anterior] ?? evento.estado_anterior : "Orden creada"} → {LABEL[evento.estado_nuevo] ?? evento.estado_nuevo}</li>)}
            {historialOrden.length === 0 && <li>Sin movimientos registrados.</li>}
          </ol>
        </details>
          </div>
        </details>
      </article>;
    })}</div>}

    <Dialog open={Boolean(ordenParaCostos)} onOpenChange={(open) => { if (!open) { setOrdenParaCostos(null); setItemsCostos([]); } }}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader><DialogTitle>Conceptos y costos · Orden #{ordenParaCostos?.numero}</DialogTitle></DialogHeader>
        <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); guardarItemsEconomicos.mutate(); }}>
          <p className="text-sm text-muted-foreground">{esOrdenDePresupuesto ? "Esta orden nació de un presupuesto aprobado. Podés ajustar sus renglones y costos en la OT; el presupuesto original se conserva como referencia." : "Cada renglón representa una reparación, repuesto o material. El costo interno se conserva para calcular el margen."}</p>
          {itemsCostos.length === 0 ? <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">Esta orden todavía no tiene conceptos económicos.</div> : <div className="space-y-2">
            {itemsCostos.map((item, index) => <div key={item.key} className="space-y-2 border-b py-2 last:border-b-0">
              <div className="grid grid-cols-[minmax(0,1.3fr)_84px_minmax(0,1fr)_auto] items-center gap-2 sm:gap-3">
                <Input aria-label={"Descripción del renglón " + (index + 1)} className="min-w-0" required value={item.descripcion} onChange={(event) => actualizarItemCosto(item.key, { descripcion: event.target.value })} placeholder="Mano de obra o repuesto" />
                <Input aria-label={"Cantidad del renglón " + (index + 1)} className="min-w-0 text-center tabular-nums" type="number" inputMode="decimal" min="0.01" step="0.01" value={item.cantidad} onChange={(event) => actualizarItemCosto(item.key, { cantidad: Math.max(0.01, Number(event.target.value) || 0) })} placeholder="Cant." />
                <Input aria-label={"Importe total del renglón " + (index + 1)} className="min-w-0 text-right tabular-nums" type="number" inputMode="decimal" min="0" step="0.01" value={item.cantidad * item.precio_unitario} onChange={(event) => actualizarItemCosto(item.key, { precio_unitario: Math.max(0, Number(event.target.value) || 0) / Math.max(item.cantidad, 0.01) })} placeholder="Importe total" />
                <Button type="button" size="icon" variant="ghost" aria-label={"Eliminar renglón " + (index + 1)} onClick={() => { if (window.confirm("¿Seguro que deseas eliminar este renglón?")) setItemsCostos((actuales) => actuales.filter((x) => x.key !== item.key)); }}><Trash2 className="size-4 text-destructive" /></Button>
              </div>
              <div className="flex flex-wrap items-center gap-2 pl-1">
                <select aria-label="Tipo de concepto" value={item.tipo} onChange={(event) => actualizarItemCosto(item.key, { tipo: event.target.value as ItemOrden["tipo"] })} className="h-8 rounded-md border border-input bg-background px-2 text-xs"><option value="reparacion">Mano de obra</option><option value="repuesto">Repuesto</option><option value="material">Material</option></select>
                <label className="flex items-center gap-1.5 text-xs text-muted-foreground">Cantidad <Input aria-label="Cantidad" className="h-8 w-20" type="number" min="0.01" step="0.01" value={item.cantidad} onChange={(event) => actualizarItemCosto(item.key, { cantidad: Math.max(0.01, Number(event.target.value) || 0.01) })} /></label><label className="flex items-center gap-1.5 text-xs text-muted-foreground">Costo interno <Input aria-label="Costo interno" className="h-8 w-28" type="number" min="0" step="0.01" value={item.costo_unitario} onChange={(event) => actualizarItemCosto(item.key, { costo_unitario: Math.max(0, Number(event.target.value) || 0) })} /></label>
                <label className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={item.completado} onChange={(event) => actualizarItemCosto(item.key, { completado: event.target.checked })} /> Realizado</label>
              </div>
            </div>)}
          </div>}
          <div className="flex justify-start pt-2"><Button type="button" variant="outline" onClick={agregarItemCosto}><Plus className="size-4" /> Agregar renglón</Button></div>
          <div className="grid gap-2 rounded-lg bg-muted/60 p-3 sm:grid-cols-2 lg:grid-cols-4"><div><p className="text-xs text-muted-foreground">Costo estimado</p><p className="font-semibold">{money(totalCostosBorrador)}</p></div><div><p className="text-xs text-muted-foreground">{esOrdenDePresupuesto ? "Subtotal de conceptos" : "Precio de venta"}</p><p className="font-semibold">{money(totalVentaBorrador)}</p></div>{esOrdenDePresupuesto&&<div><p className="text-xs text-muted-foreground">Total aprobado</p><p className="font-semibold">{money(ordenParaCostos?.total ?? 0)}</p></div>}<div><p className="text-xs text-muted-foreground">Margen bruto estimado</p><p className="font-semibold">{money(totalVentaBorrador - totalCostosBorrador)}</p></div></div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><Button type="button" variant="outline" onClick={() => setOrdenParaCostos(null)}>Cancelar</Button><Button type="submit" disabled={guardarItemsEconomicos.isPending}>{guardarItemsEconomicos.isPending ? "Guardando…" : "Guardar conceptos y total"}</Button></div>
        </form>
      </DialogContent>
    </Dialog>

    <Dialog open={crearAbierto} onOpenChange={setCrearAbierto}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg"><DialogHeader><DialogTitle>Nueva orden de trabajo</DialogTitle></DialogHeader>
        <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); crear.mutate(); }}>
          <div className="space-y-1.5"><Label htmlFor="orden-vehiculo">Vehículo *</Label><select id="orden-vehiculo" required value={vehiculoId} onChange={(event) => { const id=event.target.value; setVehiculoId(id); const v=vehiculos.get(id); setKm(v?.km == null ? "" : String(v.km)); }} className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm"><option value="">Seleccionar vehículo…</option>{(vehiculosQuery.data ?? []).map((v) => <option key={v.id} value={v.id}>{v.patente} · {[v.marca,v.modelo].filter(Boolean).join(" ")}</option>)}</select>{(vehiculosQuery.data ?? []).length === 0 && <p className="text-xs text-muted-foreground">Primero registrá un cliente y su vehículo.</p>}</div>
          <div className="space-y-1.5"><Label htmlFor="orden-responsable">Mecánico responsable (opcional)</Label><select id="orden-responsable" value={empleadoTallerId} onChange={(event) => setEmpleadoTallerId(event.target.value)} className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm"><option value="">Sin asignar</option>{(empleadosOrdenQuery.data ?? []).filter((empleado) => empleado.activo).map((empleado) => <option key={empleado.id} value={empleado.id}>{[empleado.nombre, empleado.apellido].filter(Boolean).join(" ")}{empleado.especialidad ? " · " + empleado.especialidad : ""}</option>)}</select><p className="text-xs text-muted-foreground">Personal interno registrado por el taller; no necesita correo ni cuenta.</p></div>
          <div className="space-y-1.5"><Label htmlFor="orden-km">Kilometraje de ingreso</Label><Input id="orden-km" type="number" min={0} inputMode="numeric" value={km} onChange={(event) => setKm(event.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="orden-descripcion">Motivo de ingreso / trabajo solicitado</Label><Textarea id="orden-descripcion" rows={4} value={descripcion} onChange={(event) => setDescripcion(event.target.value)} placeholder="Describí el problema o los trabajos solicitados…" /></div>
          {casosSimilares.length > 0 && <section className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3"><div className="mb-2 flex items-center gap-2 text-sm font-semibold"><Wrench className="size-4 text-amber-600" /> Antecedentes parecidos en otros vehículos</div><p className="mb-2 text-xs text-muted-foreground">Coincidencias de texto con órdenes anteriores del taller. Son referencias documentadas, no diagnósticos ni causas confirmadas.</p><div className="space-y-2">{casosSimilares.map(({ orden: anterior, coincidencias }) => <div key={anterior.id} className="rounded-lg border bg-background p-2"><p className="text-xs font-semibold">Orden #{anterior.numero} · {vehiculos.get(anterior.vehiculo_id ?? "")?.patente ?? "Otro vehículo"} · {coincidencias} coincidencias</p><p className="mt-1 text-sm">{anterior.descripcion}</p><div className="mt-2 flex flex-wrap gap-1">{(reparacionesPorOrden.get(anterior.id) ?? []).slice(0, 3).map((trabajo) => <span key={trabajo.id} className="rounded-md bg-muted px-2 py-1 text-[11px]">{trabajo.descripcion}</span>)}</div><Button type="button" variant="ghost" size="sm" className="mt-1 h-8 px-2 text-xs" onClick={() => setDescripcion((actual) => actual + "\nReferencia de otra orden: " + (anterior.descripcion ?? ""))}>Agregar referencia a la descripción</Button></div>)}</div></section>}
          {historialVehiculo.length > 0 && <section className="rounded-xl border border-primary/25 bg-primary/5 p-3"><div className="mb-2 flex items-center gap-2 text-sm font-semibold"><History className="size-4 text-primary" /> Antecedentes de este vehículo</div><p className="mb-2 text-xs text-muted-foreground">Datos de órdenes anteriores registradas en tu taller. Usalos como referencia, no como diagnóstico.</p><div className="space-y-2">{historialVehiculo.map((anterior) => <div key={anterior.id} className="rounded-lg border bg-background p-2"><p className="text-xs font-semibold">Orden #{anterior.numero} · {fechaHora(anterior.fecha_ingreso)}</p><p className="mt-1 text-sm">{anterior.descripcion || "Sin motivo detallado"}</p><div className="mt-2 flex flex-wrap gap-1">{(reparacionesPorOrden.get(anterior.id) ?? []).slice(0, 3).map((trabajo) => <span key={trabajo.id} className="rounded-md bg-muted px-2 py-1 text-[11px]">{trabajo.descripcion}</span>)}</div><Button type="button" variant="ghost" size="sm" className="mt-1 h-8 px-2 text-xs" onClick={() => setDescripcion((actual) => actual ? actual + "\nAntecedente: " + (anterior.descripcion ?? "") : (anterior.descripcion ?? ""))}>Usar como referencia</Button></div>)}</div></section>}
          <Button type="submit" className="h-11 w-full" disabled={crear.isPending || !vehiculoId}>{crear.isPending ? "Guardando…" : "Crear orden de trabajo"}</Button>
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
