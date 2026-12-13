import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Activity, BookOpen, Calculator, CheckCircle2, ClipboardCheck, Clock3, Gauge, History, Package, Save, Wrench } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { miTallerQuery } from "@/lib/taller";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/_authenticated/panel/herramientas-mecanico")({
  head: () => ({ meta: [{ title: "Herramientas del mecánico · R&M Motors" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(miTallerQuery),
  component: HerramientasMecanicoPage,
  errorComponent: ({ error, reset }) => (
    <div className="mx-auto max-w-xl space-y-3 rounded-xl border border-destructive/40 bg-card p-6">
      <h1 className="font-display text-xl font-bold">No se pudieron cargar las herramientas del mecánico</h1>
      <p className="text-sm text-muted-foreground">El error concreto es: {error instanceof Error ? error.message : String(error)}</p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={reset}>Reintentar</Button>
        <Link to="/panel" className="inline-flex items-center rounded-md border px-4 py-2 text-sm">Volver al panel</Link>
      </div>
    </div>
  ),
});

type Vehiculo = { id: string; patente: string; marca: string | null; modelo: string | null };
type Orden = { id: string; numero: number; vehiculo_id: string | null; estado: string; fecha_ingreso: string; descripcion: string | null };
type Medicion = { id: string; vehiculo_id: string; orden_id: string | null; registrado_por: string; sistema: string; magnitud: string; valor: number; unidad: string; condicion: string; observaciones: string | null; created_at: string };
type Tiempo = { id: string; orden_id: string; vehiculo_id: string; mecanico_id: string; tarea: string; inicio: string; fin: string; duracion_minutos: number; observaciones: string | null; created_at: string };
type Checklist = { id: string; orden_id: string; vehiculo_id: string; verificado_por: string; items: { texto: string; ok: boolean }[]; observaciones: string | null; completado: boolean; created_at: string };
type Diagnostico = { id: string; vehiculo_id: string; created_at: string; sistema: string; sintomas: string; codigos_dtc: string[]; estado: string; creado_por: string | null };
type Revision = { id: string; vehiculo_id: string; creada_en: string; enviada_en: string | null; estado: string; mecanico_nombre: string | null; observaciones: { sector: string; descripcion: string }[]; comentario_general: string | null };
type EventoTecnico = { id: string; fecha: string; titulo: string; detalle: string; tipo: string };
type Tab = "checklist" | "mediciones" | "tiempos" | "calculadoras";

const CHECKLIST_BASE = [
  "Nivel y estado del aceite de motor", "Nivel y estado del refrigerante", "Ausencia de fugas visibles",
  "Mangueras, correas y conexiones", "Sistema de frenos y nivel de líquido", "Neumáticos y presión",
  "Luces, bocina y limpiaparabrisas", "Batería y sistema de carga", "Dirección y tren delantero",
  "Prueba de funcionamiento realizada", "Herramientas y elementos retirados del vehículo",
  "Interior limpio y sin elementos ajenos", "Kilometraje registrado y documentación revisada",
];

const localDateTime = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const moneyMinutes = (n: number) => `${Math.floor(n / 60)} h ${n % 60} min`;
const dateLabel = (v: string) => new Date(v).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" });

function HerramientasMecanicoPage() {
  const { data: taller } = useSuspenseQuery(miTallerQuery);
  const qc = useQueryClient();
  // Las tablas nuevas se incorporan con la migración de esta funcionalidad.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = supabase as any;
  const [tab, setTab] = useState<Tab>("checklist");
  const [vehiculoId, setVehiculoId] = useState("");
  const [ordenId, setOrdenId] = useState("");
  const [sistema, setSistema] = useState("Sistema eléctrico");
  const [magnitud, setMagnitud] = useState("Tensión");
  const [valor, setValor] = useState("");
  const [unidad, setUnidad] = useState("V");
  const [condicion, setCondicion] = useState("Motor apagado");
  const [medicionNota, setMedicionNota] = useState("");
  const [tarea, setTarea] = useState("");
  const [inicio, setInicio] = useState(localDateTime(new Date(Date.now() - 60 * 60 * 1000)));
  const [fin, setFin] = useState(localDateTime(new Date()));
  const [tiempoNota, setTiempoNota] = useState("");
  const [items, setItems] = useState(CHECKLIST_BASE.map((texto) => ({ texto, ok: false })));
  const [checkNota, setCheckNota] = useState("");
  const [voltaje, setVoltaje] = useState("12.6");
  const [corriente, setCorriente] = useState("2");
  const [resistencia, setResistencia] = useState("0.2");
  const [nombreMecanico, setNombreMecanico] = useState("");
  const [especialidadMecanico, setEspecialidadMecanico] = useState("");

  const usuario = useQuery({
    queryKey: ["herramientas-usuario"],
    queryFn: async () => { const { data, error } = await supabase.auth.getUser(); if (error) throw error; return data.user; },
  });
  const perfiles = useQuery({
    queryKey: ["herramientas-perfiles", taller?.id], enabled: !!taller?.id,
    queryFn: async () => { const { data, error } = await db.from("mecanicos_perfiles").select("user_id,nombre_visible,especialidad").eq("taller_id", taller!.id).order("nombre_visible"); if (error) throw error; return data as { user_id: string; nombre_visible: string; especialidad: string | null }[]; },
  });
  useEffect(() => {
    const perfil = perfiles.data?.find((x) => x.user_id === usuario.data?.id);
    if (perfil) { setNombreMecanico(perfil.nombre_visible); setEspecialidadMecanico(perfil.especialidad ?? ""); }
  }, [perfiles.data, usuario.data?.id]);

  const vehiculos = useQuery({
    queryKey: ["herramientas-vehiculos", taller?.id], enabled: !!taller?.id,
    queryFn: async (): Promise<Vehiculo[]> => {
      const { data, error } = await supabase.from("vehiculos").select("id,patente,marca,modelo").eq("taller_id", taller!.id).order("patente");
      if (error) throw error;
      return data ?? [];
    },
  });
  const ordenes = useQuery({
    queryKey: ["herramientas-ordenes", taller?.id], enabled: !!taller?.id,
    queryFn: async (): Promise<Orden[]> => {
      const { data, error } = await supabase.from("ordenes_trabajo").select("id,numero,vehiculo_id,estado,fecha_ingreso,descripcion").eq("taller_id", taller!.id).order("fecha_ingreso", { ascending: false }).limit(200);
      if (error) throw error;
      return data ?? [];
    },
  });
  const mediciones = useQuery({
    queryKey: ["herramientas-mediciones", taller?.id], enabled: !!taller?.id,
    queryFn: async (): Promise<Medicion[]> => {
      const { data, error } = await db.from("mediciones_tecnicas").select("*").eq("taller_id", taller!.id).order("created_at", { ascending: false }).limit(100);
      if (error) throw error;
      return data ?? [];
    },
  });
  const tiempos = useQuery({
    queryKey: ["herramientas-tiempos", taller?.id], enabled: !!taller?.id,
    queryFn: async (): Promise<Tiempo[]> => {
      const { data, error } = await db.from("tiempos_orden").select("*").eq("taller_id", taller!.id).order("inicio", { ascending: false }).limit(100);
      if (error) throw error;
      return data ?? [];
    },
  });
  const checklists = useQuery({
    queryKey: ["herramientas-checklists", taller?.id], enabled: !!taller?.id,
    queryFn: async (): Promise<Checklist[]> => {
      const { data, error } = await db.from("checklists_entrega").select("*").eq("taller_id", taller!.id).order("created_at", { ascending: false }).limit(100);
      if (error) throw error;
      return (data ?? []) as unknown as Checklist[];
    },
  });
  const diagnosticos = useQuery({
    queryKey: ["herramientas-diagnosticos", taller?.id], enabled: !!taller?.id,
    queryFn: async (): Promise<Diagnostico[]> => {
      const { data, error } = await db.from("diagnosticos").select("id,vehiculo_id,created_at,sistema,sintomas,codigos_dtc,estado,creado_por").eq("taller_id", taller!.id).order("created_at", { ascending: false }).limit(100);
      if (error) throw error;
      return (data ?? []) as Diagnostico[];
    },
  });
  const revisiones = useQuery({
    queryKey: ["herramientas-revisiones", taller?.id], enabled: !!taller?.id,
    queryFn: async (): Promise<Revision[]> => {
      const { data, error } = await db.from("revisiones_mecanico").select("id,vehiculo_id,creada_en,enviada_en,estado,mecanico_nombre,observaciones,comentario_general").eq("taller_id", taller!.id).order("creada_en", { ascending: false }).limit(100);
      if (error) throw error;
      return (data ?? []) as Revision[];
    },
  });

  const perfilMap = useMemo(() => new Map((perfiles.data ?? []).map((p) => [p.user_id, p])), [perfiles.data]);
  const ordenesFiltradas = useMemo(() => ordenes.data?.filter((o) => !vehiculoId || o.vehiculo_id === vehiculoId) ?? [], [ordenes.data, vehiculoId]);
  const vehiculoMap = useMemo(() => new Map((vehiculos.data ?? []).map((v) => [v.id, v])), [vehiculos.data]);
  const ordenMap = useMemo(() => new Map((ordenes.data ?? []).map((o) => [o.id, o.numero])), [ordenes.data]);
  const invalidar = async () => Promise.all([
    qc.invalidateQueries({ queryKey: ["herramientas-mediciones", taller?.id] }),
    qc.invalidateQueries({ queryKey: ["herramientas-tiempos", taller?.id] }),
    qc.invalidateQueries({ queryKey: ["herramientas-checklists", taller?.id] }),
    qc.invalidateQueries({ queryKey: ["herramientas-diagnosticos", taller?.id] }),
    qc.invalidateQueries({ queryKey: ["herramientas-revisiones", taller?.id] }),
  ]);

  const guardarPerfil = useMutation({
    mutationFn: async () => {
      if (!usuario.data?.id) throw new Error("La sesión expiró.");
      if (nombreMecanico.trim().length < 2) throw new Error("Ingresá tu nombre o apodo de trabajo.");
      const { error } = await db.from("mecanicos_perfiles").upsert({ user_id: usuario.data.id, taller_id: taller!.id, nombre_visible: nombreMecanico.trim(), especialidad: especialidadMecanico.trim() || null }, { onConflict: "taller_id,user_id" });
      if (error) throw error;
    },
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: ["herramientas-perfiles", taller?.id] }); toast.success("Perfil del mecánico guardado."); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo guardar el perfil."),
  });

  const guardarMedicion = useMutation({
    mutationFn: async () => {
      const n = Number(valor.replace(",", "."));
      if (!vehiculoId) throw new Error("Seleccioná un vehículo.");
      if (!Number.isFinite(n)) throw new Error("Ingresá un valor numérico válido.");
      if (magnitud.trim().length < 2 || sistema.trim().length < 2) throw new Error("Completá el sistema y la magnitud.");
      const { error } = await db.from("mediciones_tecnicas").insert({
        taller_id: taller!.id, vehiculo_id: vehiculoId, orden_id: ordenId || null,
        sistema: sistema.trim(), magnitud: magnitud.trim(), valor: n, unidad: unidad.trim(),
        condicion: condicion.trim(), observaciones: medicionNota.trim() || null,
      });
      if (error) throw error;
    },
    onSuccess: async () => { await invalidar(); toast.success("Medición guardada en el historial técnico."); setValor(""); setMedicionNota(""); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo guardar la medición."),
  });

  const guardarTiempo = useMutation({
    mutationFn: async () => {
      if (!ordenId) throw new Error("Seleccioná la orden de trabajo.");
      if (!tarea.trim() || tarea.trim().length < 3) throw new Error("Describí la tarea realizada.");
      const desde = new Date(inicio), hasta = new Date(fin);
      if (!Number.isFinite(desde.getTime()) || !Number.isFinite(hasta.getTime()) || hasta <= desde || hasta.getTime() - desde.getTime() > 24 * 60 * 60 * 1000) throw new Error("Revisá el horario: el bloque debe ser positivo y no superar 24 horas.");
      const orden = ordenes.data?.find((o) => o.id === ordenId);
      if (!orden?.vehiculo_id) throw new Error("La orden no tiene un vehículo asociado.");
      const { error } = await db.from("tiempos_orden").insert({
        taller_id: taller!.id, orden_id: ordenId, vehiculo_id: orden.vehiculo_id,
        tarea: tarea.trim(), inicio: desde.toISOString(), fin: hasta.toISOString(), observaciones: tiempoNota.trim() || null,
      });
      if (error) throw error;
    },
    onSuccess: async () => { await invalidar(); toast.success("Tiempo de trabajo registrado."); setTarea(""); setTiempoNota(""); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo registrar el tiempo."),
  });

  const guardarChecklist = useMutation({
    mutationFn: async () => {
      if (!ordenId) throw new Error("Seleccioná la orden de trabajo.");
      const orden = ordenes.data?.find((o) => o.id === ordenId);
      if (!orden?.vehiculo_id) throw new Error("La orden no tiene un vehículo asociado.");
      if (!items.some((i) => i.ok)) throw new Error("Marcá al menos un punto revisado.");
      const { error } = await db.from("checklists_entrega").insert({
        taller_id: taller!.id, orden_id: ordenId, vehiculo_id: orden.vehiculo_id,
        items, observaciones: checkNota.trim() || null, completado: items.every((i) => i.ok),
      });
      if (error) throw error;
    },
    onSuccess: async () => { await invalidar(); toast.success("Checklist guardado."); setItems(CHECKLIST_BASE.map((texto) => ({ texto, ok: false }))); setCheckNota(""); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo guardar el checklist."),
  });

  const v = Number(voltaje), a = Number(corriente), r = Number(resistencia);
  const potencia = Number.isFinite(v * a) ? v * a : 0;
  const caida = Number.isFinite(a * r) ? a * r : 0;
  const resistenciaCalculada = a !== 0 && Number.isFinite(v / a) ? v / a : null;
  const totalMinutos = (tiempos.data ?? []).reduce((sum, x) => sum + Number(x.duracion_minutos || 0), 0);
  const historialTecnico = useMemo(() => {
    if (!vehiculoId) return [];
    const eventos: EventoTecnico[] = [
      ...(ordenes.data ?? []).filter((x) => x.vehiculo_id === vehiculoId).map((x) => ({ id: `ot-${x.id}`, fecha: x.fecha_ingreso, titulo: `Orden de trabajo #${x.numero} · ${x.estado}`, detalle: x.descripcion ?? "Orden de trabajo", tipo: "Orden" })),
      ...(tiempos.data ?? []).filter((x) => x.vehiculo_id === vehiculoId).map((x) => ({ id: `time-${x.id}`, fecha: x.inicio, titulo: `Trabajo: ${x.tarea}`, detalle: `${moneyMinutes(x.duracion_minutos)} · ${perfilMap.get(x.mecanico_id)?.nombre_visible ?? "Mecánico"}`, tipo: "Horas" })),
      ...(mediciones.data ?? []).filter((x) => x.vehiculo_id === vehiculoId).map((x) => ({ id: `med-${x.id}`, fecha: x.created_at, titulo: `Medición: ${x.magnitud} = ${x.valor} ${x.unidad}`, detalle: [x.sistema, x.condicion, x.observaciones].filter(Boolean).join(" · "), tipo: "Medición" })),
      ...(checklists.data ?? []).filter((x) => x.vehiculo_id === vehiculoId).map((x) => ({ id: `chk-${x.id}`, fecha: x.created_at, titulo: `Checklist de entrega · OT #${ordenMap.get(x.orden_id) ?? "—"}`, detalle: `${x.items.filter((i) => i.ok).length}/${x.items.length} puntos verificados · ${x.observaciones ?? "Sin observaciones"}`, tipo: "Checklist" })),
      ...(diagnosticos.data ?? []).filter((x) => x.vehiculo_id === vehiculoId).map((x) => ({ id: `diag-${x.id}`, fecha: x.created_at, titulo: `Diagnóstico: ${x.sistema}`, detalle: [x.sintomas, ((x.codigos_dtc ?? []) as string[]).join(", "), x.estado, x.creado_por ? `Por: ${perfilMap.get(x.creado_por)?.nombre_visible ?? "Mecánico del taller"}` : null].filter(Boolean).join(" · "), tipo: "Diagnóstico" })),
      ...(revisiones.data ?? []).filter((x) => x.vehiculo_id === vehiculoId).map((x) => ({ id: `rev-${x.id}`, fecha: x.enviada_en ?? x.creada_en, titulo: `Hoja de revisión · ${x.estado}`, detalle: [x.mecanico_nombre ? `Mecánico: ${x.mecanico_nombre}` : null, ...(x.observaciones ?? []).map((o) => o.descripcion), x.comentario_general].filter(Boolean).join(" · "), tipo: "Revisión" })),
    ];
    return eventos.sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime());
  }, [vehiculoId, ordenes.data, tiempos.data, mediciones.data, checklists.data, diagnosticos.data, revisiones.data, ordenMap, perfilMap]);

  const tabs: { id: Tab; label: string; icon: typeof ClipboardCheck }[] = [
    { id: "checklist", label: "Checklist", icon: ClipboardCheck },
    { id: "mediciones", label: "Mediciones", icon: Gauge },
    { id: "tiempos", label: "Horas de trabajo", icon: Clock3 },
    { id: "calculadoras", label: "Calculadoras", icon: Calculator },
  ];

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <header className="flex items-start gap-3">
        <div className="grid size-12 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Wrench className="size-6" /></div>
        <div><h1 className="font-display text-2xl font-bold">Herramientas del mecánico</h1><p className="mt-1 text-sm text-muted-foreground">Controlá revisiones, mediciones y tiempos sin depender de hojas sueltas.</p></div>
      </header>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Link to="/panel/diagnostico" className="rounded-xl border bg-card p-4 transition hover:border-primary/50"><Activity className="mb-2 size-5 text-primary" /><p className="font-semibold">Diagnóstico técnico</p><p className="mt-1 text-xs text-muted-foreground">DTC, síntomas, pruebas y conclusiones.</p></Link>
        <Link to="/panel/herramientas-externas" className="rounded-xl border bg-card p-4 transition hover:border-primary/50"><BookOpen className="mb-2 size-5 text-primary" /><p className="font-semibold">Procedimientos</p><p className="mt-1 text-xs text-muted-foreground">Biblioteca técnica y recursos de consulta.</p></Link>
        <Link to="/panel/ordenes" className="rounded-xl border bg-card p-4 transition hover:border-primary/50"><Package className="mb-2 size-5 text-primary" /><p className="font-semibold">Repuestos por orden</p><p className="mt-1 text-xs text-muted-foreground">Prepará la lista de piezas y materiales de cada trabajo.</p></Link>
        <Link to="/panel/ia" className="rounded-xl border bg-card p-4 transition hover:border-primary/50"><Wrench className="mb-2 size-5 text-primary" /><p className="font-semibold">Asistente R&M AI</p><p className="mt-1 text-xs text-muted-foreground">Ayuda para orientar diagnósticos.</p></Link>
      </div>

      <section className="rounded-xl border bg-card p-4 sm:p-5"><div className="mb-3"><h2 className="font-semibold">Perfil del mecánico</h2><p className="text-sm text-muted-foreground">Configurá cómo aparece tu nombre en los registros del taller. Cada usuario administra su propio perfil.</p></div><div className="grid gap-3 sm:grid-cols-2"><div className="space-y-2"><Label>Nombre o apodo de trabajo</Label><Input value={nombreMecanico} onChange={(e) => setNombreMecanico(e.target.value)} placeholder="Ej.: Cristian" /></div><div className="space-y-2"><Label>Especialidad (opcional)</Label><Input value={especialidadMecanico} onChange={(e) => setEspecialidadMecanico(e.target.value)} placeholder="Ej.: electricidad y diagnóstico" /></div></div><div className="mt-3 flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-muted-foreground">Equipo registrado: {(perfiles.data ?? []).length} perfil(es)</p><Button onClick={() => guardarPerfil.mutate()} disabled={guardarPerfil.isPending || !nombreMecanico.trim()}><Save className="mr-2 size-4" />Guardar perfil</Button></div>{(perfiles.data ?? []).length > 0 && <div className="mt-3 flex flex-wrap gap-2">{(perfiles.data ?? []).map((p) => <span key={p.user_id} className="rounded-full border px-3 py-1 text-xs">{p.nombre_visible}{p.especialidad ? ` · ${p.especialidad}` : ""}</span>)}</div>}</section>

      <nav className="flex flex-wrap gap-2" aria-label="Herramientas">
        {tabs.map(({ id, label, icon: Icon }) => <Button key={id} variant={tab === id ? "default" : "outline"} onClick={() => setTab(id)}><Icon className="mr-2 size-4" />{label}</Button>)}
      </nav>

      <section className="rounded-xl border bg-card p-4 sm:p-5">
        <div className="mb-4 grid gap-3 sm:grid-cols-2">
          <div className="space-y-2"><Label>Vehículo</Label><select value={vehiculoId} onChange={(e) => { setVehiculoId(e.target.value); setOrdenId(""); }} className="h-10 w-full rounded-md border bg-background px-3 text-sm"><option value="">Seleccionar vehículo…</option>{(vehiculos.data ?? []).map((x) => <option key={x.id} value={x.id}>{x.patente} · {[x.marca,x.modelo].filter(Boolean).join(" ")}</option>)}</select></div>
          <div className="space-y-2"><Label>Orden de trabajo</Label><select value={ordenId} onChange={(e) => setOrdenId(e.target.value)} className="h-10 w-full rounded-md border bg-background px-3 text-sm"><option value="">Seleccionar orden…</option>{ordenesFiltradas.map((x) => <option key={x.id} value={x.id}>OT #{x.numero}</option>)}</select></div>
        </div>

        {tab === "checklist" && <div className="space-y-4">
          <div><h2 className="text-lg font-semibold">Control de calidad antes de entregar</h2><p className="text-sm text-muted-foreground">Marcá cada punto verificado. El checklist queda guardado en el historial de la orden.</p></div>
          <div className="grid gap-2 sm:grid-cols-2">{items.map((item, i) => <label key={item.texto} className="flex items-center gap-3 rounded-lg border p-3 text-sm"><input type="checkbox" checked={item.ok} onChange={(e) => setItems((prev) => prev.map((x, j) => j === i ? { ...x, ok: e.target.checked } : x))} className="size-4 accent-primary" /><span className={item.ok ? "text-foreground" : "text-muted-foreground"}>{item.texto}</span>{item.ok && <CheckCircle2 className="ml-auto size-4 text-emerald-600" />}</label>)}</div>
          <div className="space-y-2"><Label>Observaciones de entrega</Label><Textarea value={checkNota} onChange={(e) => setCheckNota(e.target.value)} placeholder="Ej.: se informó al cliente sobre el desgaste de los neumáticos…" /></div>
          <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-muted-foreground">{items.filter((x) => x.ok).length} de {items.length} puntos verificados</p><Button onClick={() => guardarChecklist.mutate()} disabled={guardarChecklist.isPending || !ordenId}><Save className="mr-2 size-4" />Guardar checklist</Button></div>
          <div className="border-t pt-4"><h3 className="mb-2 font-semibold">Checklists anteriores</h3>{(checklists.data ?? []).slice(0,5).map((c) => <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 border-b py-2 text-sm"><span>OT #{ordenMap.get(c.orden_id) ?? "—"} · {dateLabel(c.created_at)} · {perfilMap.get(c.verificado_por)?.nombre_visible ?? "Mecánico"}</span><span className={c.completado ? "text-emerald-600" : "text-amber-600"}>{c.completado ? "Completo" : `${c.items.filter((x) => x.ok).length}/${c.items.length} verificados`}</span></div>)}</div>
        </div>}

        {tab === "mediciones" && <div className="space-y-4">
          <div><h2 className="text-lg font-semibold">Ficha de mediciones técnicas</h2><p className="text-sm text-muted-foreground">Registrá valores reales y condiciones de prueba para compararlos con futuras visitas.</p></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2"><Label>Sistema</Label><Input value={sistema} onChange={(e) => setSistema(e.target.value)} placeholder="Ej.: carga / arranque / sensores" /></div>
            <div className="space-y-2"><Label>Magnitud medida</Label><Input value={magnitud} onChange={(e) => setMagnitud(e.target.value)} placeholder="Ej.: tensión, resistencia, presión" /></div>
            <div className="space-y-2"><Label>Valor</Label><Input inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} placeholder="Ej.: 14,2" /></div>
            <div className="space-y-2"><Label>Unidad</Label><Input value={unidad} onChange={(e) => setUnidad(e.target.value)} placeholder="V, A, Ω, bar, kPa…" /></div>
            <div className="space-y-2 sm:col-span-2"><Label>Condición de la prueba</Label><Input value={condicion} onChange={(e) => setCondicion(e.target.value)} placeholder="Motor frío/caliente, contacto, rpm, carga…" /></div>
            <div className="space-y-2 sm:col-span-2"><Label>Observaciones</Label><Textarea value={medicionNota} onChange={(e) => setMedicionNota(e.target.value)} placeholder="Punto de medición, instrumento, valor de referencia…" /></div>
          </div>
          <Button onClick={() => guardarMedicion.mutate()} disabled={guardarMedicion.isPending || !vehiculoId || !valor.trim()}><Save className="mr-2 size-4" />Guardar medición</Button>
          <div className="border-t pt-4"><h3 className="mb-2 font-semibold">Últimas mediciones</h3>{(mediciones.data ?? []).slice(0,12).map((m) => <div key={m.id} className="border-b py-3 text-sm"><div className="flex flex-wrap justify-between gap-2"><strong>{m.magnitud}: {m.valor} {m.unidad}</strong><span className="text-muted-foreground">{dateLabel(m.created_at)}</span></div><p className="text-muted-foreground">{vehiculoMap.get(m.vehiculo_id)?.patente ?? "Vehículo"} · {m.sistema} · {m.condicion} · {perfilMap.get(m.registrado_por)?.nombre_visible ?? "Mecánico"}{m.orden_id ? ` · OT #${ordenMap.get(m.orden_id) ?? "—"}` : ""}</p>{m.observaciones && <p className="mt-1">{m.observaciones}</p>}</div>)}</div>
        </div>}

        {tab === "tiempos" && <div className="space-y-4">
          <div><h2 className="text-lg font-semibold">Horas de trabajo por orden</h2><p className="text-sm text-muted-foreground">Cargá el tiempo dedicado a cada tarea. El registro identifica automáticamente al usuario autenticado.</p></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2"><Label>Tarea realizada</Label><Input value={tarea} onChange={(e) => setTarea(e.target.value)} placeholder="Ej.: desmontaje y reemplazo de bomba de agua" /></div>
            <div className="space-y-2"><Label>Inicio</Label><Input type="datetime-local" value={inicio} onChange={(e) => setInicio(e.target.value)} /></div>
            <div className="space-y-2"><Label>Fin</Label><Input type="datetime-local" value={fin} onChange={(e) => setFin(e.target.value)} /></div>
            <div className="space-y-2 sm:col-span-2"><Label>Notas</Label><Textarea value={tiempoNota} onChange={(e) => setTiempoNota(e.target.value)} placeholder="Pausas, dificultad, espera de repuestos…" /></div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-muted-foreground">Total registrado en los últimos 100 bloques: <strong>{moneyMinutes(totalMinutos)}</strong></p><Button onClick={() => guardarTiempo.mutate()} disabled={guardarTiempo.isPending || !ordenId || !tarea.trim()}><Clock3 className="mr-2 size-4" />Registrar tiempo</Button></div>
          <div className="border-t pt-4"><h3 className="mb-2 font-semibold">Últimos registros</h3>{(tiempos.data ?? []).slice(0,15).map((t) => <div key={t.id} className="flex flex-wrap justify-between gap-2 border-b py-3 text-sm"><div><strong>OT #{ordenMap.get(t.orden_id) ?? "—"} · {t.tarea}</strong><p className="text-xs text-muted-foreground">Mecánico: {perfilMap.get(t.mecanico_id)?.nombre_visible ?? "Perfil sin configurar"}</p><p className="text-muted-foreground">{dateLabel(t.inicio)} – {dateLabel(t.fin)}</p>{t.observaciones && <p className="text-muted-foreground">{t.observaciones}</p>}</div><span className="font-semibold tabular-nums">{moneyMinutes(t.duracion_minutos)}</span></div>)}</div>
        </div>}

        {tab === "calculadoras" && <div className="space-y-4">
          <div><h2 className="text-lg font-semibold">Calculadoras eléctricas rápidas</h2><p className="text-sm text-muted-foreground">Cálculos orientativos para apoyar las pruebas. No sustituyen los datos del manual ni las mediciones reales.</p></div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2 rounded-lg border p-3"><Label htmlFor="calc-v">Tensión (V)</Label><Input id="calc-v" inputMode="decimal" value={voltaje} onChange={(e) => setVoltaje(e.target.value)} /><Label htmlFor="calc-a">Corriente (A)</Label><Input id="calc-a" inputMode="decimal" value={corriente} onChange={(e) => setCorriente(e.target.value)} /><p className="pt-2 text-sm text-muted-foreground">Potencia calculada</p><p className="text-xl font-bold">{potencia.toFixed(2)} W</p><p className="text-xs text-muted-foreground">P = V × I</p></div>
            <div className="space-y-2 rounded-lg border p-3"><Label htmlFor="calc-i">Corriente (A)</Label><Input id="calc-i" inputMode="decimal" value={corriente} onChange={(e) => setCorriente(e.target.value)} /><Label htmlFor="calc-r">Resistencia (Ω)</Label><Input id="calc-r" inputMode="decimal" value={resistencia} onChange={(e) => setResistencia(e.target.value)} /><p className="pt-2 text-sm text-muted-foreground">Caída de tensión</p><p className="text-xl font-bold">{caida.toFixed(3)} V</p><p className="text-xs text-muted-foreground">ΔV = I × R</p></div>
            <div className="space-y-2 rounded-lg border p-3"><Label htmlFor="calc-ohm-v">Tensión (V)</Label><Input id="calc-ohm-v" inputMode="decimal" value={voltaje} onChange={(e) => setVoltaje(e.target.value)} /><Label htmlFor="calc-ohm-a">Corriente (A)</Label><Input id="calc-ohm-a" inputMode="decimal" value={corriente} onChange={(e) => setCorriente(e.target.value)} /><p className="pt-2 text-sm text-muted-foreground">Resistencia equivalente</p><p className="text-xl font-bold">{resistenciaCalculada === null ? "—" : `${resistenciaCalculada.toFixed(3)} Ω`}</p><p className="text-xs text-muted-foreground">R = V ÷ I</p></div>
          </div>
          <p className="text-xs text-muted-foreground">Usá coma o punto decimal. En circuitos reales considerá tolerancias, temperatura, carga, estado de conexiones y especificaciones del fabricante.</p>
        </div>}
      </section>

      <section className="rounded-xl border bg-muted/30 p-4">
        <div className="flex items-center gap-2 font-semibold"><History className="size-5 text-primary" /> Historial técnico del vehículo</div>
        <p className="mt-1 text-sm text-muted-foreground">Las mediciones, checklist, diagnósticos, órdenes y revisiones quedan asociadas al vehículo u orden para consultar el trabajo anterior.</p>
        <div className="mt-3 flex flex-wrap gap-2"><Link to="/panel/ordenes" className="text-sm font-medium text-primary underline underline-offset-4">Órdenes de trabajo</Link><Link to="/panel/revisiones" className="text-sm font-medium text-primary underline underline-offset-4">Hojas de revisión</Link><Link to="/panel/diagnostico" className="text-sm font-medium text-primary underline underline-offset-4">Diagnósticos</Link><Link to="/panel/stock" className="text-sm font-medium text-primary underline underline-offset-4">Repuestos y stock</Link><Link to="/panel/herramientas-externas" className="text-sm font-medium text-primary underline underline-offset-4">Procedimientos y recursos</Link></div>
        {vehiculoId && <div className="mt-4 border-t pt-4"><h3 className="mb-3 font-semibold">Actividad técnica de {vehiculoMap.get(vehiculoId)?.patente ?? "este vehículo"}</h3>{historialTecnico.length ? historialTecnico.slice(0,20).map((evento) => <div key={evento.id} className="border-b py-3 text-sm"><div className="flex flex-wrap justify-between gap-2"><strong>{evento.titulo}</strong><span className="text-xs text-muted-foreground">{dateLabel(evento.fecha)}</span></div><p className="mt-1 text-muted-foreground">{evento.tipo} · {evento.detalle || "Sin detalle adicional"}</p></div>) : <p className="text-sm text-muted-foreground">Todavía no hay registros técnicos asociados a este vehículo.</p>}</div>}
      </section>
    </div>
  );
}
