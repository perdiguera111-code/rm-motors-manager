import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { Settings2, Eye, EyeOff, ArrowUp, ArrowDown, RotateCcw, Wallet, TrendingUp, Clock3, ChevronDown, ChevronUp, Plus, CalendarDays, UserRoundPlus, FilePlus2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { miTallerQuery } from "@/lib/taller";
import { SECCIONES, SECCIONES_SOLO_DUENO } from "@/lib/secciones";
import { usePreferencias } from "@/components/PreferenciasProvider";
import { AsistenteResumen } from "@/components/AsistenteResumen";

export const Route = createFileRoute("/_authenticated/panel/")({
  head: () => ({ meta: [{ title: "Inicio · R&M Motors" }] }),
  component: Inicio,
});

const TARJETAS_INICIO = [
  { to: "/panel/ordenes", titulo: "Órdenes de Trabajo", descripcion: "Creá órdenes, registrá reparaciones y seguí su progreso" },
  { to: "/panel/diagnostico", titulo: "Diagnóstico automotor", descripcion: "Registrá DTC, mediciones, pruebas y conclusiones por vehículo" },
  { to: "/panel/herramientas-mecanico", titulo: "Herramientas del mecánico", descripcion: "Checklist de entrega, mediciones, horas y calculadoras técnicas" },

  { to: "/panel/garantias", titulo: "Garantías y Evidencias", descripcion: "Certificados, fotos y evaluación humana" },
  { to: "/panel/ia", titulo: "R&M Asistente", descripcion: "Resumen, alertas y recordatorios automáticos del taller" },
  { to: "/panel/herramientas-externas", titulo: "Herramientas externas", descripcion: "Accesos directos a manuales, Toyota, WhatsApp, DATACAR y ChatGPT" },
  { to: "/panel/clientes", titulo: "Clientes y vehículos", descripcion: "Fichas de clientes y vehículos" },
  { to: "/panel/historial", titulo: "Historial del taller", descripcion: "Órdenes anteriores, vehículos y trabajos realizados" },
  { to: "/panel/turnos", titulo: "Turnos", descripcion: "Organizá las visitas y horarios" },
  { to: "/panel/caja", titulo: "Caja", descripcion: "Ingresos, egresos y movimientos" },
  { to: "/panel/stock", titulo: "Stock", descripcion: "Repuestos y control de existencias" },
  { to: "/panel/configuracion", titulo: "Configuración del Taller", descripcion: "Datos, equipo, seguridad y apariencia" },
  { to: "/panel/empleados", titulo: "Empleados y permisos", descripcion: "Invitá integrantes y administrá sus accesos" },
  { to: "/panel/facturacion", titulo: "Mi plan y pagos", descripcion: "Consultá tu suscripción y pagos" },
  { to: "/panel/presupuestos", titulo: "Presupuestos", descripcion: "Cotizaciones, IVA, descuentos y aprobación" },
  { to: "/panel/codigos-qr", titulo: "Gestión de códigos QR", descripcion: "Generar, importar y asignar códigos QR" },
  { to: "/panel/pegatinas", titulo: "Pegatinas", descripcion: "Diseñá e imprimí recordatorios de mantenimiento y porta QR" },
  { to: "/panel/revisiones", titulo: "Hojas de revisión", descripcion: "Inspecciones de los mecánicos" },
] as const;

function Inicio() {
  const { data: taller } = useSuspenseQuery(miTallerQuery);
  const { traducir } = usePreferencias();
  const [editar, setEditar] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [orden, setOrden] = useState<string[]>(TARJETAS_INICIO.map((x) => x.to));
  const [ocultas, setOcultas] = useState<string[]>([]);
  const [mostrarDeudas, setMostrarDeudas] = useState(false);
  const storageKey = `rm-dashboard-v1-${taller?.id ?? "sin-taller"}-${userId ?? "usuario"}`;
  const resumenCaja = useQuery({
    queryKey: ["dashboard-caja", taller?.id],
    enabled: Boolean(taller?.id) && taller?.rol === "dueno",
    refetchInterval: 15000,
    queryFn: async () => {
      const [movimientosRes, ordenesRes, sesionRes] = await Promise.all([
        supabase.from("movimientos_caja").select("tipo,monto,orden_id,medio_pago,sesion_id,anulado_en").eq("taller_id", taller!.id),
        supabase.from("ordenes_trabajo").select("id,total,estado").eq("taller_id", taller!.id),
        supabase.from("caja_sesiones").select("id,saldo_inicial").eq("taller_id", taller!.id).eq("estado", "abierta").maybeSingle(),
      ]);
      if (movimientosRes.error) throw movimientosRes.error;
      if (ordenesRes.error) throw ordenesRes.error;
      if (sesionRes.error) throw sesionRes.error;
      const movimientos = (movimientosRes.data ?? []).filter((m) => !m.anulado_en);
      const ordenes = ordenesRes.data ?? [];
      const ingresos = movimientos.filter((m) => m.tipo === "ingreso").reduce((s, m) => s + Number(m.monto || 0), 0);
      const pendientes = ordenes.filter((o) => o.estado !== "cancelado").reduce((s, o) => {
        const cobrado = movimientos.filter((m) => m.orden_id === o.id && m.tipo === "ingreso").reduce((v, m) => v + Number(m.monto || 0), 0);
        return s + Math.max(0, Number(o.total || 0) - cobrado);
      }, 0);
      const sesion = sesionRes.data;
      const movimientosSesion = sesion ? movimientos.filter((m) => m.sesion_id === sesion.id && m.medio_pago === "efectivo") : [];
      const disponible = sesion ? Number(sesion.saldo_inicial || 0) + movimientosSesion.reduce((s, m) => s + (m.tipo === "ingreso" ? 1 : -1) * Number(m.monto || 0), 0) : 0;
      return { ingresos, pendientes, disponible, cajaAbierta: Boolean(sesion) };
    },
  });
  const deudasQuery = useQuery({
    queryKey: ["dashboard-deudas", taller?.id],
    enabled: Boolean(taller?.id) && taller?.rol === "dueno",
    refetchInterval: 15000,
    queryFn: async () => {
      const [ordenesRes, movimientosRes, clientesRes, vehiculosRes] = await Promise.all([
        supabase.from("ordenes_trabajo").select("id,numero,total,estado,cliente_id,vehiculo_id").eq("taller_id", taller!.id).neq("estado", "cancelado"),
        supabase.from("movimientos_caja").select("orden_id,tipo,monto,anulado_en").eq("taller_id", taller!.id).eq("tipo", "ingreso").is("anulado_en", null),
        supabase.from("clientes").select("id,nombre").eq("taller_id", taller!.id),
        supabase.from("vehiculos").select("id,patente,marca,modelo").eq("taller_id", taller!.id),
      ]);
      const error = ordenesRes.error ?? movimientosRes.error ?? clientesRes.error ?? vehiculosRes.error;
      if (error) throw error;
      const clientes = new Map((clientesRes.data ?? []).map((c) => [c.id, c.nombre]));
      const vehiculos = new Map((vehiculosRes.data ?? []).map((v) => [v.id, v]));
      const pagos = new Map<string, number>();
      for (const movimiento of movimientosRes.data ?? []) if (movimiento.orden_id) pagos.set(movimiento.orden_id, (pagos.get(movimiento.orden_id) ?? 0) + Number(movimiento.monto || 0));
      return (ordenesRes.data ?? []).map((orden) => {
        const saldo = Math.max(0, Number(orden.total || 0) - (pagos.get(orden.id) ?? 0));
        const vehiculo = orden.vehiculo_id ? vehiculos.get(orden.vehiculo_id) : null;
        return { id: orden.id, numero: orden.numero, saldo, cliente: clientes.get(orden.cliente_id ?? "") ?? "Cliente sin registrar", vehiculo: vehiculo ? [vehiculo.marca,vehiculo.modelo].filter(Boolean).join(" ") : "Vehículo", patente: vehiculo?.patente ?? "Sin patente" };
      }).filter((orden) => orden.saldo > 0).sort((a,b) => b.saldo-a.saldo);
    },
  });
  const money = (value: number) => value.toLocaleString("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 });

  useEffect(() => {
    let activo = true;
    void supabase.auth.getUser().then(({ data }) => { if (activo) setUserId(data.user?.id ?? null); });
    return () => { activo = false; };
  }, []);

  useEffect(() => {
    if (!userId || !taller?.id) return;
    try {
      const saved = localStorage.getItem(storageKey);
      if (!saved) return;
      const parsed = JSON.parse(saved) as { orden?: string[]; ocultas?: string[] };
      if (Array.isArray(parsed.orden)) setOrden([...parsed.orden.filter((x) => TARJETAS_INICIO.some((t) => t.to === x)), ...TARJETAS_INICIO.map((t) => t.to).filter((x) => !parsed.orden!.includes(x))]);
      if (Array.isArray(parsed.ocultas)) setOcultas(parsed.ocultas.filter((x) => TARJETAS_INICIO.some((t) => t.to === x)));
    } catch { localStorage.removeItem(storageKey); }
  }, [storageKey, userId, taller?.id]);

  function guardar(nextOrder: string[], nextHidden: string[]) {
    setOrden(nextOrder);
    setOcultas(nextHidden);
    if (userId && taller?.id) localStorage.setItem(storageKey, JSON.stringify({ orden: nextOrder, ocultas: nextHidden }));
  }

  function mover(path: string, direction: -1 | 1) {
    const next = [...orden];
    const from = next.indexOf(path);
    const to = from + direction;
    if (to < 0 || to >= next.length) return;
    const fromPath = next[from];
    const toPath = next[to];
    if (!fromPath || !toPath) return;
    next[from] = toPath;
    next[to] = fromPath;
    guardar(next, ocultas);
  }

  const visibles = orden.map((path) => TARJETAS_INICIO.find((x) => x.to === path)).filter((x): x is (typeof TARJETAS_INICIO)[number] => Boolean(x && !ocultas.includes(x.to) && (taller?.rol === "dueno" || !SECCIONES_SOLO_DUENO.has(x.to))));
  const editables = orden.map((path) => TARJETAS_INICIO.find((x) => x.to === path)).filter((x): x is (typeof TARJETAS_INICIO)[number] => Boolean(x && (taller?.rol === "dueno" || !SECCIONES_SOLO_DUENO.has(x.to))));
  const iconos = new Map(SECCIONES.map((s) => [s.to, s.icon]));

  return (
    <div className="mx-auto w-full max-w-6xl">
      <p className="text-sm text-muted-foreground">{traducir("¡Hola!")}</p>
      <h1 className="font-display text-2xl font-bold tracking-tight text-foreground sm:text-[28px]">{traducir("Bienvenido a")} {taller?.nombre || "R&M Motors"}</h1>
      {taller && <><div className="mt-6"><AsistenteResumen tallerId={taller.id} nombreTaller={taller.nombre} /></div>
      <section className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Acciones rápidas">
        <Link to="/panel/ordenes" className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-primary px-3 py-3 text-sm font-semibold text-primary-foreground shadow-sm transition hover:opacity-90"><Plus className="size-4"/> Nueva OT</Link>
        <Link to="/panel/presupuestos" className="flex min-h-12 items-center justify-center gap-2 rounded-xl border bg-card px-3 py-3 text-sm font-semibold transition hover:border-primary/50 hover:bg-accent"><FilePlus2 className="size-4 text-primary"/> Presupuesto</Link>
        <Link to="/panel/turnos" className="flex min-h-12 items-center justify-center gap-2 rounded-xl border bg-card px-3 py-3 text-sm font-semibold transition hover:border-primary/50 hover:bg-accent"><CalendarDays className="size-4 text-primary"/> Nuevo turno</Link>
        <Link to="/panel/clientes" className="flex min-h-12 items-center justify-center gap-2 rounded-xl border bg-card px-3 py-3 text-sm font-semibold transition hover:border-primary/50 hover:bg-accent"><UserRoundPlus className="size-4 text-primary"/> Cliente</Link>
      </section></>}
      {taller?.rol === "dueno" && <section className="mt-5 grid gap-3 sm:grid-cols-3" aria-label="Resumen de caja">
        <Link to="/panel/caja" className="rounded-xl border bg-card p-4 transition hover:border-primary/50">
          <p className="flex items-center gap-2 text-sm text-muted-foreground"><TrendingUp className="size-4" /> Ingresos registrados</p>
          <p className="mt-2 text-xl font-bold tabular-nums">{resumenCaja.isPending ? "Cargando…" : resumenCaja.error ? "No disponible" : money(resumenCaja.data.ingresos)}</p>
        </Link>
        <div className="rounded-xl border bg-card">
          <button type="button" aria-expanded={mostrarDeudas} onClick={() => setMostrarDeudas((actual) => !actual)} className="w-full rounded-xl p-4 text-left transition hover:bg-muted/40">
            <p className="flex items-center justify-between gap-2 text-sm text-muted-foreground"><span className="flex items-center gap-2"><Clock3 className="size-4" /> Pendiente de cobro</span>{mostrarDeudas ? <ChevronUp className="size-4"/> : <ChevronDown className="size-4"/>}</p>
            <p className="mt-2 text-xl font-bold tabular-nums">{resumenCaja.isPending ? "Cargando…" : resumenCaja.error ? "No disponible" : money(resumenCaja.data.pendientes)}</p>
          </button>
          {mostrarDeudas && <div className="space-y-2 border-t p-3">
            {deudasQuery.isLoading ? <p className="text-xs text-muted-foreground">Cargando deudas…</p> : deudasQuery.error ? <p className="text-xs text-destructive">No se pudieron cargar las órdenes pendientes.</p> : !deudasQuery.data?.length ? <p className="text-xs text-muted-foreground">No hay saldos pendientes.</p> : deudasQuery.data.map((deuda) => <a key={deuda.id} href={`/panel/ordenes?orden=${encodeURIComponent(deuda.id)}`} className="block rounded-lg border p-2 text-sm hover:bg-muted/50"><div className="flex items-center justify-between gap-2"><b>{deuda.cliente}</b><b className="tabular-nums">{money(deuda.saldo)}</b></div><p className="text-xs text-muted-foreground">{deuda.vehiculo} · {deuda.patente} · OT #{deuda.numero}</p></a>)}
          </div>}
        </div>
        <Link to="/panel/caja" className="rounded-xl border bg-card p-4 transition hover:border-primary/50">
          <p className="flex items-center gap-2 text-sm text-muted-foreground"><Wallet className="size-4" /> Disponible en caja</p>
          <p className="mt-2 text-xl font-bold tabular-nums">{resumenCaja.isPending ? "Cargando…" : resumenCaja.error ? "No disponible" : money(resumenCaja.data.disponible)}</p>
          {!resumenCaja.isPending && !resumenCaja.error && <p className="mt-1 text-xs text-muted-foreground">{resumenCaja.data.cajaAbierta ? "Caja abierta · efectivo disponible" : "Caja cerrada · sin saldo operativo"}</p>}
        </Link>
      </section>}
      {taller?.rol === "dueno" && resumenCaja.error && <p className="text-xs text-destructive">No se pudo actualizar el resumen de caja. Revisá los movimientos desde Caja.</p>}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">Tus accesos directos. Acomodalos como te resulte más cómodo.</p>
        <Button variant="outline" size="sm" onClick={() => setEditar((v) => !v)}><Settings2 className="mr-2 size-4"/>{editar ? "Cerrar personalización" : "Personalizar inicio"}</Button>
      </div>
      {editar && <section className="mt-3 rounded-xl border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="font-semibold">Organizá tu panel</h2><p className="text-xs text-muted-foreground">Podés ocultar accesos, volver a mostrarlos y cambiar su orden. La configuración queda asociada a tu usuario en este dispositivo.</p></div><Button size="sm" variant="ghost" onClick={() => guardar(TARJETAS_INICIO.map((x) => x.to), [])}><RotateCcw className="mr-2 size-4"/>Restaurar diseño</Button></div>
        <div className="mt-3 space-y-2">{editables.map((t, i) => t && <div key={t.to} className="flex items-center gap-2 rounded-lg border p-2"><span className="min-w-0 flex-1 text-sm font-medium">{t.titulo}</span><Button size="icon" variant="ghost" aria-label="Subir tarjeta" disabled={i===0} onClick={() => mover(t.to,-1)}><ArrowUp className="size-4"/></Button><Button size="icon" variant="ghost" aria-label="Bajar tarjeta" disabled={i===editables.length-1} onClick={() => mover(t.to,1)}><ArrowDown className="size-4"/></Button><Button size="sm" variant="outline" onClick={() => guardar(orden, ocultas.includes(t.to) ? ocultas.filter((x) => x!==t.to) : [...ocultas,t.to])}>{ocultas.includes(t.to) ? <><Eye className="mr-1 size-4"/>Mostrar</> : <><EyeOff className="mr-1 size-4"/>Ocultar</>}</Button></div>)}</div>
      </section>}
      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:gap-5">
        {visibles.map((tarjeta) => {
          const Icono = iconos.get(tarjeta.to);
          return <Link key={tarjeta.to} to={tarjeta.to as never} className="group flex min-h-36 flex-col rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-sm transition hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md sm:p-5">
            <div className="grid size-11 place-items-center rounded-xl bg-accent text-primary transition group-hover:bg-primary group-hover:text-primary-foreground">{Icono && <Icono className="size-5"/>}</div>
            <p className="mt-3 font-semibold text-card-foreground">{traducir(tarjeta.titulo)}</p>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">{traducir(tarjeta.descripcion)}</p>
          </Link>;
        })}
      </div>
    </div>
  );
}
