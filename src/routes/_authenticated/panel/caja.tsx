import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { ArrowDownCircle, ArrowUpCircle, Wallet, Plus, Search, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { miTallerQuery } from "@/lib/taller";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/panel/caja")({
  head: () => ({ meta: [{ title: "Caja · R&M Motors" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(miTallerQuery),
  component: CajaPage,
});

type Movimiento = { id: string; tipo: "ingreso" | "egreso"; concepto: string; monto: number; medio_pago: string | null; orden_id: string | null; empleado_id: string | null; categoria_egreso: "sueldo" | "aguinaldo" | "otro" | null; fecha: string; sesion_id: string | null; anulado_en: string | null; anulado_por: string | null; anulado_motivo: string | null };
type EmpleadoNomina = { id: string; nombre: string; apellido: string | null; sueldo_mensual: number | null; frecuencia_pago: "mensual" | "quincenal" | "semanal" | "diario"; fecha_ingreso: string | null };
type HistorialSueldo = { empleado_id: string; sueldo_mensual: number; vigente_desde: string };
type CajaSesion = { id: string; estado: "abierta" | "cerrada"; saldo_inicial: number; abierta_en: string };
type Orden = { id: string; numero: number; total: number };
const money = (n: number) => n.toLocaleString("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 2 });
const fechaHoy = () => new Date().toLocaleDateString("en-CA");
const divisorPago = (frecuencia: EmpleadoNomina["frecuencia_pago"]) => frecuencia === "quincenal" ? 2 : frecuencia === "semanal" ? 4 : frecuencia === "diario" ? 21 : 1;
const fechaISO = (d: Date) => d.toLocaleDateString("en-CA");
function calcularMedioAguinaldo(empleado: EmpleadoNomina, historial: HistorialSueldo[], fechaReferencia: string) {
  const fecha = new Date(`${fechaReferencia}T12:00:00`);
  const anio = fecha.getFullYear();
  const segundoSemestre = fecha.getMonth() >= 6;
  const inicio = new Date(anio, segundoSemestre ? 6 : 0, 1, 12);
  const fin = new Date(anio, segundoSemestre ? 11 : 5, segundoSemestre ? 31 : 30, 12);
  const inicioISO = fechaISO(inicio), finISO = fechaISO(fin);
  const historialEmpleado = historial.filter(h => h.empleado_id === empleado.id);
  const delEmpleado = historialEmpleado.filter(h => h.vigente_desde <= finISO);
  const anteriores = delEmpleado.filter(h => h.vigente_desde < inicioISO).sort((a,b) => b.vigente_desde.localeCompare(a.vigente_desde));
  const delSemestre = delEmpleado.filter(h => h.vigente_desde >= inicioISO);
  const remuneracionMayor = Math.max(
    ...(historialEmpleado.length ? [] : [Number(empleado.sueldo_mensual ?? 0)]),
    ...delSemestre.map(h => Number(h.sueldo_mensual)),
    ...(anteriores.length ? [Number(anteriores[0]?.sueldo_mensual ?? 0)] : [])
  );
  if (!remuneracionMayor) return 0;
  const ingreso = empleado.fecha_ingreso ? new Date(`${empleado.fecha_ingreso}T12:00:00`) : inicio;
  const desde = ingreso > inicio ? ingreso : inicio;
  if (desde > fin) return 0;
  const diasSemestre = Math.round((fin.getTime() - inicio.getTime()) / 86400000) + 1;
  const diasTrabajados = Math.round((fin.getTime() - desde.getTime()) / 86400000) + 1;
  const proporcional = remuneracionMayor * 0.5 * Math.min(1, diasTrabajados / diasSemestre);
  return Math.round(proporcional * 100) / 100;
}
function calcularAguinaldoCompleto(empleado: EmpleadoNomina, historial: HistorialSueldo[], fechaReferencia: string) {
  const anio = new Date(`${fechaReferencia}T12:00:00`).getFullYear();
  return calcularMedioAguinaldo(empleado, historial, `${anio}-06-30`)
    + calcularMedioAguinaldo(empleado, historial, `${anio}-12-31`);
}

function CajaPage() {
  const { data: taller } = useSuspenseQuery(miTallerQuery);
  const qc = useQueryClient();
  const [tipo, setTipo] = useState<"ingreso" | "egreso">("ingreso");
  const [concepto, setConcepto] = useState("");
  const [monto, setMonto] = useState("");
  const [medio, setMedio] = useState("efectivo");
  const [fecha, setFecha] = useState(fechaHoy());
  const [ordenId, setOrdenId] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [filtro, setFiltro] = useState("todos");
  const [saldoInicial, setSaldoInicial] = useState("0");
  const [notaApertura, setNotaApertura] = useState("");
  const [efectivoContado, setEfectivoContado] = useState("");
  const [notaCierre, setNotaCierre] = useState("");
  const [movimientoEditando, setMovimientoEditando] = useState<string | null>(null);
  const [montoEdicion, setMontoEdicion] = useState("");
  const [categoriaEgresoManual, setCategoriaEgresoManual] = useState<"sueldo" | "aguinaldo" | "otro" | null>(null);
  const [empleadoId, setEmpleadoId] = useState("");
  const [tipoAguinaldo, setTipoAguinaldo] = useState<"medio" | "completo">("medio");

  const sesion = useQuery({
    queryKey: ["caja-sesion-abierta", taller?.id], enabled: !!taller?.id,
    queryFn: async (): Promise<CajaSesion | null> => {
      const { data, error } = await supabase.from("caja_sesiones")
        .select("id,estado,saldo_inicial,abierta_en")
        .eq("taller_id", taller!.id).eq("estado", "abierta").maybeSingle();
      if (error) throw error;
      return data as CajaSesion | null;
    },
  });
  const movimientos = useQuery({
    queryKey: ["movimientos-caja", taller?.id],
    enabled: !!taller?.id,
    queryFn: async (): Promise<Movimiento[]> => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabase as any).from("movimientos_caja").select("id,tipo,concepto,monto,medio_pago,orden_id,empleado_id,categoria_egreso,fecha,sesion_id,anulado_en,anulado_por,anulado_motivo").eq("taller_id", taller!.id).order("fecha", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Movimiento[];
    },
  });
  const ordenes = useQuery({
    queryKey: ["ordenes-caja", taller?.id],
    enabled: !!taller?.id,
    queryFn: async (): Promise<Orden[]> => {
      const { data, error } = await supabase.from("ordenes_trabajo").select("id,numero,total").eq("taller_id", taller!.id).order("fecha_ingreso", { ascending: false }).limit(200);
      if (error) throw error;
      return (data ?? []) as Orden[];
    },
  });
  const personal = useQuery({
    queryKey: ["nomina-empleados", taller?.id],
    enabled: !!taller?.id,
    queryFn: async (): Promise<EmpleadoNomina[]> => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabase as any).from("empleados_taller")
        .select("id,nombre,apellido,sueldo_mensual,frecuencia_pago,fecha_ingreso")
        .eq("taller_id", taller!.id).eq("activo", true).order("nombre");
      if (error) throw error;
      return (data ?? []) as EmpleadoNomina[];
    },
  });
  const historialSueldos = useQuery({
    queryKey: ["nomina-historial-sueldos", taller?.id],
    enabled: !!taller?.id,
    queryFn: async (): Promise<HistorialSueldo[]> => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabase as any).from("empleados_sueldos_historial")
        .select("empleado_id,sueldo_mensual,vigente_desde")
        .eq("taller_id", taller!.id).order("vigente_desde");
      if (error) throw error;
      return (data ?? []) as HistorialSueldo[];
    },
  });
  const categoriaDetectada = tipo === "egreso"
    ? (/aguinaldo|sac|s\.a\.c\./i.test(concepto) ? "aguinaldo" : /sueldo|salario|haberes|pago\s+emplead/i.test(concepto) ? "sueldo" : null)
    : null;
  const categoriaEgreso = tipo === "egreso" ? (categoriaEgresoManual ?? categoriaDetectada ?? "otro") : null;
  const candidatosNomina = useMemo(() => {
    if (tipo !== "egreso" || !categoriaEgreso || categoriaEgreso === "otro") return [];
    const lista = (personal.data ?? []).filter(e => e.sueldo_mensual != null && Number(e.sueldo_mensual) > 0).map(e => {
      const esperado = categoriaEgreso === "sueldo"
        ? Number(e.sueldo_mensual) / divisorPago(e.frecuencia_pago)
        : (tipoAguinaldo === "completo" ? calcularAguinaldoCompleto(e, historialSueldos.data ?? [], fecha) : calcularMedioAguinaldo(e, historialSueldos.data ?? [], fecha));
      return { empleado: e, esperado: Math.round(esperado * 100) / 100 };
    });
    const valor = Number(monto.replace(",", "."));
    return Number.isFinite(valor) && valor > 0
      ? lista.filter(x => Math.abs(x.esperado - valor) <= 1)
      : lista;
  }, [tipo, categoriaEgreso, personal.data, historialSueldos.data, fecha, tipoAguinaldo, monto]);
  useEffect(() => {
    if (tipo !== "egreso" || (categoriaEgreso !== "sueldo" && categoriaEgreso !== "aguinaldo")) {
      setEmpleadoId("");
      return;
    }
    const valor = Number(monto.replace(",", "."));
    if (!Number.isFinite(valor) || valor <= 0) { setEmpleadoId(""); return; }
    setEmpleadoId(candidatosNomina.length === 1 ? candidatosNomina[0]?.empleado.id ?? "" : "");
  }, [tipo, categoriaEgreso, monto, candidatosNomina]);
  const ordenSeleccionada = (ordenes.data ?? []).find((item) => item.id === ordenId) ?? null;
  const pagadoSeleccionado = ordenId ? (movimientos.data ?? []).filter((item) => item.orden_id === ordenId && item.tipo === "ingreso" && !item.anulado_en).reduce((sum, item) => sum + Number(item.monto || 0), 0) : 0;
  const saldoSeleccionado = ordenSeleccionada ? Math.max(0, Number(ordenSeleccionada.total || 0) - pagadoSeleccionado) : 0;

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("orden");
    const orden = (ordenes.data ?? []).find((item) => item.id === id);
    if (!orden) return;
    const pagado = (movimientos.data ?? []).filter((item) => item.orden_id === orden.id && item.tipo === "ingreso" && !item.anulado_en).reduce((sum, item) => sum + Number(item.monto || 0), 0);
    setOrdenId(orden.id); setConcepto(`Cobro de orden #${orden.numero}`); setTipo("ingreso");
    setMonto(String(Math.max(0, Number(orden.total || 0) - pagado)));
  }, [ordenes.data, movimientos.data]);

  const abrirSesion = useMutation({
    mutationFn: async () => {
      const saldo = Number(saldoInicial.replace(",", "."));
      if (!Number.isFinite(saldo) || saldo < 0) throw new Error("El saldo inicial debe ser igual o mayor a cero.");
      const { error } = await supabase.from("caja_sesiones").insert({
        taller_id: taller!.id, saldo_inicial: saldo,
        observaciones_apertura: notaApertura.trim() || null, estado: "abierta",
      });
      if (error?.code === "23505") throw new Error("Ya existe una caja abierta para este taller.");
      if (error) throw error;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["caja-sesion-abierta", taller?.id] });
      toast.success("Caja abierta correctamente");
      setSaldoInicial("0"); setNotaApertura("");
    },
    onError: error => toast.error(error instanceof Error ? error.message : "No se pudo abrir la caja"),
  });
  const cerrarSesion = useMutation({
    mutationFn: async () => {
      const contado = Number(efectivoContado.replace(",", "."));
      if (!sesion.data) throw new Error("No hay una caja abierta.");
      if (!Number.isFinite(contado) || contado < 0) throw new Error("Ingresá el efectivo contado.");
      const { error } = await supabase.rpc("cerrar_sesion_caja", {
        _sesion_id: sesion.data.id, _efectivo_contado: contado,
        _observaciones: notaCierre.trim() || null,
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["caja-sesion-abierta", taller?.id] }),
        qc.invalidateQueries({ queryKey: ["movimientos-caja", taller?.id] }),
      ]);
      toast.success("Caja cerrada. El cierre quedó registrado.");
      setEfectivoContado(""); setNotaCierre("");
    },
    onError: error => toast.error(error instanceof Error ? error.message : "No se pudo cerrar la caja"),
  });
  const guardar = useMutation({
    mutationFn: async () => {
      const valor = Number(monto.replace(",", "."));
      if (!concepto.trim()) throw new Error("Ingresá el concepto del movimiento.");
      if (!Number.isFinite(valor) || valor <= 0) throw new Error("El monto debe ser mayor a cero.");
      if (!fecha) throw new Error("Elegí la fecha del movimiento.");
      if (tipo === "egreso" && (categoriaEgreso === "sueldo" || categoriaEgreso === "aguinaldo") && !empleadoId) throw new Error("Elegí el empleado al que corresponde este pago. Si hay importes repetidos, seleccioná el correcto.");
      if (!sesion.data) throw new Error("Primero tenés que abrir la caja para registrar movimientos.");
      if (ordenId && tipo === "ingreso") {
        const orden = (ordenes.data ?? []).find((item) => item.id === ordenId);
        if (!orden) throw new Error("La orden seleccionada ya no está disponible.");
        const recibido = (movimientos.data ?? []).filter((item) => item.orden_id === ordenId && item.tipo === "ingreso" && !item.anulado_en).reduce((sum, item) => sum + Number(item.monto || 0), 0);
        const saldo = Math.max(0, Number(orden.total || 0) - recibido);
        if (valor > saldo + 0.009) throw new Error(`El pago supera el saldo pendiente de ${money(saldo)}.`);
      }
      const empleadoSeleccionado = (personal.data ?? []).find(e => e.id === empleadoId);
      const detalleNomina = tipo === "egreso" && empleadoSeleccionado && (categoriaEgreso === "sueldo" || categoriaEgreso === "aguinaldo")
        ? ` · ${[empleadoSeleccionado.nombre, empleadoSeleccionado.apellido].filter(Boolean).join(" ")} · ${categoriaEgreso === "sueldo" ? (empleadoSeleccionado.frecuencia_pago === "quincenal" ? "Quincena" : empleadoSeleccionado.frecuencia_pago === "semanal" ? "Semana" : empleadoSeleccionado.frecuencia_pago === "diario" ? "Jornada" : "Mensual") : (tipoAguinaldo === "completo" ? "Aguinaldo completo" : "Medio aguinaldo")}`
        : "";
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error } = await (supabase as any).from("movimientos_caja").insert({
        taller_id: taller!.id, tipo, concepto: concepto.trim() + detalleNomina, monto: valor,
        medio_pago: medio || null, orden_id: tipo === "ingreso" ? ordenId || null : null, sesion_id: sesion.data.id,
        empleado_id: tipo === "egreso" && (categoriaEgreso === "sueldo" || categoriaEgreso === "aguinaldo") ? empleadoId : null,
        categoria_egreso: tipo === "egreso" ? categoriaEgreso : null,
        fecha: new Date(fecha + "T12:00:00").toISOString(),
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["movimientos-caja", taller?.id] }),
        qc.invalidateQueries({ queryKey: ["pagos-ordenes", taller?.id] }),
        qc.invalidateQueries({ queryKey: ["ordenes-trabajo", taller?.id] }),
        qc.invalidateQueries({ queryKey: ["dashboard-deudas", taller?.id] }),
        qc.invalidateQueries({ queryKey: ["dashboard-caja", taller?.id] }),
        qc.invalidateQueries({ queryKey: ["asistente-resumen", taller?.id] }),
      ]);
      toast.success("Movimiento registrado");
      setConcepto(""); setMonto(""); setOrdenId(""); setTipo("ingreso"); setCategoriaEgresoManual(null); setEmpleadoId(""); setTipoAguinaldo("medio");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "No se pudo registrar el movimiento"),
  });
  const editarMovimiento = useMutation({
    mutationFn: async ({ item, valor }: { item: Movimiento; valor: number }) => {
      if (!Number.isFinite(valor) || valor <= 0) throw new Error("El monto debe ser mayor a cero.");
      if (item.tipo === "ingreso" && item.orden_id) {
        const orden = (ordenes.data ?? []).find((x) => x.id === item.orden_id);
        if (!orden) throw new Error("No se encontró la orden vinculada.");
        const otrosPagos = (movimientos.data ?? []).filter((x) => x.id !== item.id && x.orden_id === item.orden_id && x.tipo === "ingreso" && !x.anulado_en).reduce((sum, x) => sum + Number(x.monto || 0), 0);
        const saldo = Math.max(0, Number(orden.total || 0) - otrosPagos);
        if (valor > saldo + 0.009) throw new Error(`El importe supera el saldo disponible de ${money(saldo)}.`);
      }
      const { error } = await supabase.from("movimientos_caja").update({ monto: valor }).eq("id", item.id).eq("taller_id", taller!.id).is("anulado_en", null);
      if (error) throw error;
    },
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["movimientos-caja", taller?.id] }),
        qc.invalidateQueries({ queryKey: ["pagos-ordenes", taller?.id] }),
        qc.invalidateQueries({ queryKey: ["ordenes-trabajo", taller?.id] }),
        qc.invalidateQueries({ queryKey: ["dashboard-deudas", taller?.id] }),
        qc.invalidateQueries({ queryKey: ["dashboard-caja", taller?.id] }),
        qc.invalidateQueries({ queryKey: ["asistente-resumen", taller?.id] }),
      ]);
      setMovimientoEditando(null); setMontoEdicion("");
      toast.success("Importe corregido. El cambio quedó registrado en auditoría.");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "No se pudo corregir el importe."),
  });
  const borrar = useMutation({
    mutationFn: async (id: string) => {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData.user) throw new Error("La sesión expiró. Volvé a ingresar.");
      const { error } = await supabase.from("movimientos_caja").update({
        anulado_en: new Date().toISOString(),
        anulado_por: authData.user.id,
        anulado_motivo: "Deshecho manualmente desde Caja",
      }).eq("id", id).eq("taller_id", taller!.id).is("anulado_en", null);
      if (error) throw error;
    },
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["movimientos-caja", taller?.id] }),
        qc.invalidateQueries({ queryKey: ["pagos-ordenes", taller?.id] }),
        qc.invalidateQueries({ queryKey: ["ordenes-trabajo", taller?.id] }),
        qc.invalidateQueries({ queryKey: ["dashboard-deudas", taller?.id] }),
        qc.invalidateQueries({ queryKey: ["dashboard-caja", taller?.id] }),
        qc.invalidateQueries({ queryKey: ["asistente-resumen", taller?.id] }),
      ]);
      toast.success("Movimiento deshecho. Se conservó el registro de auditoría.");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "No se pudo deshacer el movimiento."),
  });

  const lista = useMemo(() => movimientos.data ?? [], [movimientos.data]);
  const listaActiva = lista.filter((item) => !item.anulado_en);
  const resumen = useMemo(() => listaActiva.reduce((acc, item) => {
    if (item.tipo === "ingreso") acc.ingresos += Number(item.monto);
    else acc.egresos += Number(item.monto);
    return acc;
  }, { ingresos: 0, egresos: 0 }), [listaActiva]);
  const efectivoSesion = listaActiva
    .filter(item => item.sesion_id === sesion.data?.id && item.medio_pago === "efectivo")
    .reduce((total, item) => total + (item.tipo === "ingreso" ? 1 : -1) * Number(item.monto), 0);
  const saldoTeoricoEfectivo = Number(sesion.data?.saldo_inicial ?? 0) + efectivoSesion;
  const filtrados = lista.filter((item) => {
    const coincideTipo = filtro === "todos" || item.tipo === filtro;
    const q = busqueda.trim().toLocaleLowerCase("es");
    return coincideTipo && (!q || item.concepto.toLocaleLowerCase("es").includes(q) || String(item.medio_pago ?? "").includes(q));
  });

  return <div className="space-y-5">
    <header><h1 className="font-display text-2xl font-bold">Caja</h1><p className="text-sm text-muted-foreground">Registrá ingresos y egresos, vinculalos a órdenes y controlá el saldo acumulado.</p></header>
    <section className="space-y-3 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Apertura y cierre diario</h2>
        <span className={sesion.data ? "rounded-full bg-emerald-500/10 px-2 py-1 text-xs font-semibold text-emerald-700" : "rounded-full bg-muted px-2 py-1 text-xs font-semibold text-muted-foreground"}>{sesion.isLoading ? "Consultando…" : sesion.data ? "Caja abierta" : "Caja cerrada"}</span>
      </div>
      {sesion.error ? <p role="alert" className="text-sm text-destructive">No se pudo consultar la caja: {String(sesion.error)}</p> : sesion.data ? <>
        <div className="grid gap-3 sm:grid-cols-3">
          <div><p className="text-xs text-muted-foreground">Saldo inicial</p><p className="text-lg font-semibold">{money(Number(sesion.data.saldo_inicial))}</p></div>
          <div><p className="text-xs text-muted-foreground">Efectivo teórico actual</p><p className="text-lg font-semibold">{money(saldoTeoricoEfectivo)}</p></div>
          <div><p className="text-xs text-muted-foreground">Abierta desde</p><p className="text-sm font-medium">{new Date(sesion.data.abierta_en).toLocaleString("es-AR")}</p></div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-sm">Efectivo contado al cierre<Input type="number" min="0" step="0.01" value={efectivoContado} onChange={e => setEfectivoContado(e.target.value)} placeholder="0,00"/></label>
          <label className="space-y-1 text-sm">Observaciones de cierre<Input value={notaCierre} onChange={e => setNotaCierre(e.target.value)} placeholder="Diferencias, novedades…"/></label>
        </div>
        <Button variant="destructive" disabled={cerrarSesion.isPending || sesion.isLoading} onClick={() => cerrarSesion.mutate()}>{cerrarSesion.isPending ? "Cerrando…" : "Cerrar caja y registrar arqueo"}</Button>
      </> : <>
        <p className="text-sm text-muted-foreground">Abrí la caja al comenzar la jornada. Los movimientos nuevos quedarán asociados a esta sesión.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-sm">Efectivo inicial (ARS)<Input type="number" min="0" step="0.01" value={saldoInicial} onChange={e => setSaldoInicial(e.target.value)}/></label>
          <label className="space-y-1 text-sm">Observaciones de apertura<Input value={notaApertura} onChange={e => setNotaApertura(e.target.value)} placeholder="Fondo inicial, responsable…"/></label>
        </div>
        <Button disabled={abrirSesion.isPending || sesion.isLoading} onClick={() => abrirSesion.mutate()}>{abrirSesion.isPending ? "Abriendo…" : "Abrir caja"}</Button>
      </>}
    </section>
    <div className="grid gap-3 sm:grid-cols-3">
      <div className="rounded-xl border bg-card p-4"><p className="text-sm text-muted-foreground">Ingresos registrados</p><p className="mt-1 text-xl font-bold text-emerald-600">{money(resumen.ingresos)}</p></div>
      <div className="rounded-xl border bg-card p-4"><p className="text-sm text-muted-foreground">Egresos registrados</p><p className="mt-1 text-xl font-bold text-rose-600">{money(resumen.egresos)}</p></div>
      <div className="rounded-xl border bg-card p-4"><p className="text-sm text-muted-foreground">Saldo acumulado</p><p className="mt-1 text-xl font-bold">{money(resumen.ingresos - resumen.egresos)}</p></div>
    </div>
    <section className="space-y-3 rounded-xl border bg-card p-4">
      <h2 className="flex items-center gap-2 font-semibold"><Plus className="size-4"/> Registrar movimiento</h2>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant={tipo === "ingreso" ? "default" : "outline"} onClick={() => { setTipo("ingreso"); setCategoriaEgresoManual(null); setEmpleadoId(""); }}><ArrowDownCircle className="size-4"/> Ingreso</Button>
        <Button type="button" variant={tipo === "egreso" ? "default" : "outline"} onClick={() => { setTipo("egreso"); setOrdenId(""); }}><ArrowUpCircle className="size-4"/> Egreso</Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="space-y-1 text-sm sm:col-span-2 lg:col-span-1">Concepto<Input value={concepto} onChange={e => { setConcepto(e.target.value); setCategoriaEgresoManual(null); }} placeholder="Ej. Seña, repuesto, alquiler o sueldo"/></label>
        <label className="space-y-1 text-sm">Monto (ARS)<Input inputMode="decimal" type="number" min="0.01" step="0.01" value={monto} onChange={e => setMonto(e.target.value)} placeholder="0,00"/></label>
        <label className="space-y-1 text-sm">Fecha<Input type="date" value={fecha} onChange={e => setFecha(e.target.value)}/></label>
        <label className="space-y-1 text-sm">Medio de pago<select className="h-10 w-full rounded-md border bg-background px-3" value={medio} onChange={e => setMedio(e.target.value)}><option value="efectivo">Efectivo</option><option value="transferencia">Transferencia</option><option value="debito">Débito</option><option value="credito">Crédito</option><option value="mercado_pago">Mercado Pago</option><option value="otro">Otro</option></select></label>
        {tipo === "egreso" && <label className="space-y-1 text-sm">Tipo de egreso<select className="h-10 w-full rounded-md border bg-background px-3" value={categoriaEgreso ?? "otro"} onChange={e => { setCategoriaEgresoManual(e.target.value as "sueldo" | "aguinaldo" | "otro"); setEmpleadoId(""); setOrdenId(""); }}><option value="otro">Otro egreso</option><option value="sueldo">Sueldo de empleado</option><option value="aguinaldo">Aguinaldo / SAC</option></select></label>}
        {tipo === "egreso" && (categoriaEgreso === "sueldo" || categoriaEgreso === "aguinaldo") && <>
          {categoriaEgreso === "aguinaldo" && <label className="space-y-1 text-sm">Liquidación<select className="h-10 w-full rounded-md border bg-background px-3" value={tipoAguinaldo} onChange={e => { setTipoAguinaldo(e.target.value as "medio" | "completo"); setEmpleadoId(""); }}><option value="medio">Medio aguinaldo · 50 %</option><option value="completo">Aguinaldo completo · 100 %</option></select></label>}
          <label className="space-y-1 text-sm sm:col-span-2">Empleado que cobra<select className="h-10 w-full rounded-md border bg-background px-3" value={empleadoId} onChange={e => setEmpleadoId(e.target.value)}><option value="">Seleccionar empleado…</option>{(personal.data ?? []).filter(e => e.sueldo_mensual != null).map(e => { const item=candidatosNomina.find(x=>x.empleado.id===e.id); const esperado=categoriaEgreso === "sueldo" ? Number(e.sueldo_mensual)/divisorPago(e.frecuencia_pago) : (tipoAguinaldo === "completo" ? calcularAguinaldoCompleto(e,historialSueldos.data ?? [],fecha) : calcularMedioAguinaldo(e,historialSueldos.data ?? [],fecha)); return <option key={e.id} value={e.id}>{[e.nombre,e.apellido].filter(Boolean).join(" ")} · {money(esperado)}{item && candidatosNomina.length === 1 ? " · Coincidencia exacta" : ""}</option>; })}</select>{empleadoId && <span className="block text-xs text-muted-foreground">Empleado seleccionado: {(personal.data ?? []).find(e=>e.id===empleadoId)?.nombre}. El importe se guarda como egreso asociado a su ficha.</span>}{Number(monto) > 0 && candidatosNomina.length > 1 && <span className="block text-xs text-amber-700">Hay varios empleados con este importe. Elegí manualmente quién cobra.</span>}{Number(monto) > 0 && candidatosNomina.length === 1 && <span className="block text-xs text-emerald-700">Coincidencia automática: {candidatosNomina[0]?.empleado.nombre ?? "Empleado seleccionado"}.</span>}{Number(monto) > 0 && candidatosNomina.length === 0 && <span className="block text-xs text-muted-foreground">El importe no coincide exactamente con el pago calculado de ningún empleado. Podés seleccionar a quién corresponde.</span>}</label>
        </>}
        {tipo === "ingreso" && <label className="space-y-1 text-sm sm:col-span-2">Orden vinculada (opcional)<select className="h-10 w-full rounded-md border bg-background px-3" value={ordenId} onChange={e => { const id=e.target.value; setOrdenId(id); const selected=(ordenes.data ?? []).find(o=>o.id===id); if(selected){ const paid=(movimientos.data ?? []).filter(m=>m.orden_id===id&&m.tipo==="ingreso"&&!m.anulado_en).reduce((sum,m)=>sum+Number(m.monto||0),0); setMonto(String(Math.max(0,Number(selected.total||0)-paid))); setConcepto(`Cobro de orden #${selected.numero}`); setTipo("ingreso"); } }}><option value="">Sin vincular</option>{(ordenes.data ?? []).map(o => <option key={o.id} value={o.id}>Orden #{o.numero}</option>)}</select></label>}
      </div>
      {categoriaEgreso === "aguinaldo" && tipo === "egreso" && empleadoId && <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm"><p className="font-medium">Cálculo estimado del aguinaldo</p><p className="mt-1">{money(candidatosNomina.find(x => x.empleado.id === empleadoId)?.esperado ?? (tipoAguinaldo === "completo" ? calcularAguinaldoCompleto((personal.data ?? []).find(e => e.id === empleadoId)!, historialSueldos.data ?? [], fecha) : calcularMedioAguinaldo((personal.data ?? []).find(e => e.id === empleadoId)!, historialSueldos.data ?? [], fecha)))}</p><p className="text-xs text-muted-foreground">Se calcula sobre el 50 % de la mayor remuneración mensual registrada en el semestre y se prorratea según la fecha de ingreso. Para el aguinaldo completo se suman las dos cuotas semestrales.</p></div>}
      {ordenSeleccionada && tipo === "ingreso" && <div className="grid gap-2 rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm sm:grid-cols-3"><div><p className="text-muted-foreground">Total de la orden</p><p className="font-semibold tabular-nums">{money(Number(ordenSeleccionada.total || 0))}</p></div><div><p className="text-muted-foreground">Ya abonado</p><p className="font-semibold tabular-nums">{money(pagadoSeleccionado)}</p></div><div><p className="text-muted-foreground">Saldo pendiente</p><p className="font-bold tabular-nums">{money(saldoSeleccionado)}</p></div><div className="flex flex-wrap gap-2 sm:col-span-3"><Button type="button" size="sm" variant="outline" disabled={saldoSeleccionado <= 0} onClick={() => { setMonto(String(saldoSeleccionado)); setConcepto(`Cobro de orden #${ordenSeleccionada.numero}`); }}>Cobrar saldo completo</Button><span className="self-center text-xs text-muted-foreground">Para un pago parcial, ingresá un importe menor al saldo pendiente.</span></div></div>}
      <Button disabled={guardar.isPending || !sesion.data || sesion.isLoading} onClick={() => guardar.mutate()}><Plus className="size-4"/>{guardar.isPending ? "Guardando…" : "Guardar movimiento"}</Button>
    </section>
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Movimientos</h2><span className="text-xs text-muted-foreground">{filtrados.length} registros</span></div>
      <div className="grid gap-2 sm:grid-cols-[1fr_190px]">
        <div className="relative"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"/><Input className="pl-9" placeholder="Buscar concepto o medio de pago…" value={busqueda} onChange={e => setBusqueda(e.target.value)}/></div>
        <select className="h-10 rounded-md border bg-background px-3 text-sm" value={filtro} onChange={e => setFiltro(e.target.value)}><option value="todos">Todos los movimientos</option><option value="ingreso">Sólo ingresos</option><option value="egreso">Sólo egresos</option></select>
      </div>
      {movimientos.isLoading ? <div className="flex justify-center p-8"><LoaderCircle className="size-5 animate-spin"/></div> : movimientos.error ? <p role="alert" className="rounded-lg border border-destructive/40 p-4 text-sm text-destructive">{String(movimientos.error)}</p> : filtrados.length === 0 ? <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">No hay movimientos para mostrar.</div> : <div className="space-y-2">{filtrados.map(item => <article key={item.id} className={item.anulado_en ? "flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed bg-muted/30 p-3 opacity-75" : "flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-3"}>
        <div className="flex min-w-0 items-center gap-3"><div className="rounded-lg bg-muted p-2">{item.tipo === "ingreso" ? <ArrowDownCircle className="size-5 text-emerald-600"/> : <ArrowUpCircle className="size-5 text-rose-600"/>}</div><div className="min-w-0"><p className="truncate font-medium">{item.concepto}{item.anulado_en ? " · ANULADO" : ""}</p><p className="text-xs text-muted-foreground">{new Date(item.fecha).toLocaleDateString("es-AR")} · {item.medio_pago ?? "Sin medio"}{item.orden_id ? " · Orden vinculada" : ""}</p>{item.anulado_en && <p className="text-xs text-muted-foreground">Deshecho el {new Date(item.anulado_en).toLocaleString("es-AR")} · {item.anulado_motivo ?? "Sin motivo"}</p>}</div></div>
        {movimientoEditando === item.id && !item.anulado_en ? <div className="flex flex-wrap items-center gap-2"><Input className="h-9 w-36" aria-label="Nuevo importe del movimiento" type="number" min="0.01" step="0.01" value={montoEdicion} onChange={(event) => setMontoEdicion(event.target.value)} /><Button size="sm" disabled={editarMovimiento.isPending} onClick={() => editarMovimiento.mutate({ item, valor: Number(montoEdicion.replace(",", ".")) })}>{editarMovimiento.isPending ? "Guardando…" : "Guardar importe"}</Button><Button size="sm" variant="outline" onClick={() => { setMovimientoEditando(null); setMontoEdicion(""); }}>Cancelar</Button></div> : <div className="flex flex-wrap items-center gap-2"><strong className={item.anulado_en ? "text-muted-foreground line-through" : item.tipo === "ingreso" ? "text-emerald-600" : "text-rose-600"}>{item.tipo === "egreso" ? "−" : "+"}{money(Number(item.monto))}</strong>{!item.anulado_en && <><Button size="sm" variant="outline" onClick={() => { setMovimientoEditando(item.id); setMontoEdicion(String(item.monto)); }}>Editar importe</Button><Button size="sm" variant="ghost" disabled={borrar.isPending} onClick={() => { if (window.confirm("¿Deshacer este movimiento? Se conservará el registro en auditoría y se recalculará el saldo de la orden.")) borrar.mutate(item.id); }}>Deshacer</Button></>}</div>}
      </article>)}</div>}
    </section>
    <p className="text-xs text-muted-foreground"><Wallet className="mr-1 inline size-3"/> Los totales reflejan todos los movimientos registrados en este taller, no sólo los resultados del filtro.</p>
  </div>;
}
