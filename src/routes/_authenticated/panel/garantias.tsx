import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Camera, ShieldCheck, Plus, CheckCircle2, Clock3, Upload, FileCheck2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { miTallerQuery } from "@/lib/taller";
import { crearSnapshotCertificadoGarantia } from "@/lib/garantias";
import { crearCopiaPublicableSinExif, validarArchivoEvidencia } from "@/lib/evidencias";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/_authenticated/panel/garantias")({
  head: () => ({ meta: [{ title: "Garantías y Evidencias · R&M Motors" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(miTallerQuery),
  component: GarantiasPage,
});

const CONDICIONES_BASE = "La cobertura se limita exclusivamente al trabajo y componente indicados en este certificado. No cubre daños causados o agravados por intervenciones de terceros sobre ese mismo componente o sistema cuando exista relación causal comprobable. Esta condición no anula coberturas de otros componentes ni derechos irrenunciables del consumidor.";
type Preset = { id: string; nombre: string; dias: number; condiciones: string; activo: boolean; predeterminado: boolean };
type Reparacion = { id: string; orden_id: string; descripcion_publica: string; estado: string };
type Orden = { id: string; numero: number; vehiculo_id: string | null };
type Vehiculo = { id: string; patente: string };
type Certificado = {
  id: string; trabajo_id: string; aplica: boolean; descripcion_publica: string;
  fecha_inicio: string; fecha_vencimiento: string | null; dias: number | null;
  condiciones: string; preset_nombre: string | null; emitido_en: string;
};
type Evidencia = { id: string; trabajo_id: string; fase: string; leyenda: string; visible_cliente: boolean; subido_en: string };
type Reclamo = {
  id: string; certificado_id: string; descripcion_cliente: string; estado: string;
  decision: string | null; created_at: string;
};

function fechaLocal() {
  const date = new Date();
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}
function fechaAR(value: string | null) {
  if (!value) return "—";
  const date = new Date(value.length === 10 ? `${value}T12:00:00` : value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("es-AR");
}

function GarantiasPage() {
  const { data: taller } = useSuspenseQuery(miTallerQuery);
  const qc = useQueryClient();
  const [presetNombre, setPresetNombre] = useState("");
  const [presetDias, setPresetDias] = useState("90");
  const [presetCondiciones, setPresetCondiciones] = useState(CONDICIONES_BASE);
  const [presetEditando, setPresetEditando] = useState<Preset | null>(null);
  const [presetEditNombre, setPresetEditNombre] = useState("");
  const [presetEditDias, setPresetEditDias] = useState("90");
  const [presetEditCondiciones, setPresetEditCondiciones] = useState(CONDICIONES_BASE);
  const [trabajoId, setTrabajoId] = useState("");
  const [opcion, setOpcion] = useState("preset");
  const [presetId, setPresetId] = useState("");
  const [diasPersonalizados, setDiasPersonalizados] = useState("90");
  const [modoPersonalizado, setModoPersonalizado] = useState("dias");
  const [fechaVencimientoPersonalizada, setFechaVencimientoPersonalizada] = useState("");
  const [fechaInicio, setFechaInicio] = useState(fechaLocal());
  const [condiciones, setCondiciones] = useState(CONDICIONES_BASE);
  const [trabajoEvidencia, setTrabajoEvidencia] = useState("");
  const [archivo, setArchivo] = useState<File | null>(null);
  const [fase, setFase] = useState("antes");
  const [leyenda, setLeyenda] = useState("");
  const [visibleCliente, setVisibleCliente] = useState(false);
  const [decisiones, setDecisiones] = useState<Record<string, string>>({});

  const presetsQuery = useQuery({
    queryKey: ["garantias-presets", taller?.id], enabled: Boolean(taller?.id),
    queryFn: async (): Promise<Preset[]> => {
      const { data, error } = await supabase.from("garantias_presets").select("*").eq("taller_id", taller!.id).order("dias");
      if (error) throw error;
      return data ?? [];
    },
  });
  const reparacionesQuery = useQuery({
    queryKey: ["garantias-reparaciones", taller?.id], enabled: Boolean(taller?.id),
    queryFn: async (): Promise<Reparacion[]> => {
      const { data, error } = await supabase.from("trabajos_orden").select("id,orden_id,descripcion_publica,estado").eq("taller_id", taller!.id).order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
  const ordenesQuery = useQuery({
    queryKey: ["garantias-ordenes", taller?.id], enabled: Boolean(taller?.id),
    queryFn: async (): Promise<Orden[]> => {
      const { data, error } = await supabase.from("ordenes_trabajo").select("id,numero,vehiculo_id").eq("taller_id", taller!.id);
      if (error) throw error;
      return data ?? [];
    },
  });
  const vehiculosQuery = useQuery({
    queryKey: ["garantias-vehiculos", taller?.id], enabled: Boolean(taller?.id),
    queryFn: async (): Promise<Vehiculo[]> => {
      const { data, error } = await supabase.from("vehiculos").select("id,patente").eq("taller_id", taller!.id);
      if (error) throw error;
      return data ?? [];
    },
  });
  const certificadosQuery = useQuery({
    queryKey: ["certificados-garantia", taller?.id], enabled: Boolean(taller?.id),
    queryFn: async (): Promise<Certificado[]> => {
      const { data, error } = await supabase.from("certificados_garantia").select("*").eq("taller_id", taller!.id).order("emitido_en", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
  const evidenciasQuery = useQuery({
    queryKey: ["evidencias-reparacion", taller?.id], enabled: Boolean(taller?.id),
    queryFn: async (): Promise<Evidencia[]> => {
      const { data, error } = await supabase.from("evidencias_reparacion").select("id,trabajo_id,fase,leyenda,visible_cliente,subido_en").eq("taller_id", taller!.id).order("subido_en", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
  const reclamosQuery = useQuery({
    queryKey: ["reclamos-garantia", taller?.id], enabled: Boolean(taller?.id),
    queryFn: async (): Promise<Reclamo[]> => {
      const { data, error } = await supabase.from("reclamos_garantia").select("*").eq("taller_id", taller!.id).order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const presets = presetsQuery.data ?? [];
  const reparaciones = reparacionesQuery.data ?? [];
  const certificados = useMemo(() => certificadosQuery.data ?? [], [certificadosQuery.data]);
  const ordenes = useMemo(() => new Map((ordenesQuery.data ?? []).map((o) => [o.id, o])), [ordenesQuery.data]);
  const patentes = useMemo(() => new Map((vehiculosQuery.data ?? []).map((v) => [v.id, v.patente])), [vehiculosQuery.data]);
  const certificadosPorTrabajo = useMemo(() => new Map(certificados.map((c) => [c.trabajo_id, c])), [certificados]);
  const reparacionesSinCertificado = reparaciones.filter((r) => !certificadosPorTrabajo.has(r.id));
  const reparacionSeleccionada = reparaciones.find((r) => r.id === trabajoId);
  const presetSeleccionado = presets.find((p) => p.id === presetId);

  const crearPreset = useMutation({
    mutationFn: async () => {
      const nombre = presetNombre.trim();
      const dias = Number(presetDias);
      if (!nombre || !Number.isInteger(dias) || dias < 0 || dias > 3650 || !presetCondiciones.trim()) throw new Error("Revisá nombre, duración y condiciones del preset");
      const { error } = await supabase.from("garantias_presets").insert({ taller_id: taller!.id, nombre, dias, condiciones: presetCondiciones.trim() });
      if (error) throw error;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["garantias-presets", taller?.id] });
      setPresetNombre(""); toast.success("Preset de garantía creado");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "No se pudo crear el preset"),
  });
  const editarPreset = useMutation({
    mutationFn: async () => {
      if (!presetEditando) throw new Error("No hay un plazo seleccionado");
      const nombre = presetEditNombre.trim();
      const dias = Number(presetEditDias);
      if (!nombre || !Number.isInteger(dias) || dias < 0 || dias > 3650 || !presetEditCondiciones.trim()) {
        throw new Error("Revisá nombre, duración y condiciones");
      }
      const { error } = await supabase.from("garantias_presets").update({
        nombre, dias, condiciones: presetEditCondiciones.trim(),
      }).eq("id", presetEditando.id).eq("taller_id", taller!.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["garantias-presets", taller?.id] });
      setPresetEditando(null);
      toast.success("Plazo actualizado. Los certificados anteriores no cambian.");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "No se pudo editar el plazo"),
  });
  const marcarPredeterminado = useMutation({
    mutationFn: async (preset: Preset) => { const { error } = await supabase.rpc("establecer_preset_garantia_predeterminado", { _preset_id: preset.id }); if (error) throw error; },
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: ["garantias-presets", taller?.id] }); toast.success("Plazo predeterminado actualizado. Se usará al entregar nuevas órdenes."); },
    onError: (error) => toast.error(error instanceof Error ? error.message : "No se pudo cambiar el plazo predeterminado"),
  });
  const cambiarPreset = useMutation({
    mutationFn: async ({ preset, activo }: { preset: Preset; activo: boolean }) => {
      if (!activo && preset.predeterminado) throw new Error("Elegí otro plazo predeterminado antes de desactivar éste.");
      const { error } = await supabase.from("garantias_presets").update({ activo }).eq("id", preset.id).eq("taller_id", taller!.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["garantias-presets", taller?.id] }),
    onError: (error) => toast.error(error instanceof Error ? error.message : "No se pudo actualizar el preset"),
  });
  const emitirCertificado = useMutation({
    mutationFn: async () => {
      if (!reparacionSeleccionada) throw new Error("Elegí una reparación");
      let seleccion:
        | { tipo: "sin_garantia" }
        | { tipo: "preset"; nombre: string; dias: number; condiciones: string }
        | { tipo: "personalizada"; dias?: number; fechaVencimiento?: string; condiciones: string };
      if (opcion === "sin_garantia") seleccion = { tipo: "sin_garantia" };
      else if (opcion === "preset") {
        if (!presetSeleccionado || !presetSeleccionado.activo) throw new Error("Elegí un preset habilitado");
        seleccion = { tipo: "preset", nombre: presetSeleccionado.nombre, dias: presetSeleccionado.dias, condiciones: presetSeleccionado.condiciones };
      } else if (modoPersonalizado === "fecha") {
        if (!fechaVencimientoPersonalizada) throw new Error("Elegí una fecha de vencimiento");
        seleccion = { tipo: "personalizada", fechaVencimiento: fechaVencimientoPersonalizada, condiciones };
      } else {
        seleccion = { tipo: "personalizada", dias: Number(diasPersonalizados), condiciones };
      }
      const snapshot = crearSnapshotCertificadoGarantia({
        id: crypto.randomUUID(), tallerId: taller!.id, trabajoId: reparacionSeleccionada.id,
        descripcionPublica: reparacionSeleccionada.descripcion_publica, fechaInicio, opcion: seleccion,
      });
      const { error } = await supabase.from("certificados_garantia").insert({
        id: snapshot.id, taller_id: snapshot.tallerId, trabajo_id: snapshot.trabajoId,
        aplica: snapshot.aplica, descripcion_publica: snapshot.descripcionPublica,
        fecha_inicio: snapshot.fechaInicio, fecha_vencimiento: snapshot.fechaVencimiento,
        dias: snapshot.dias, condiciones: snapshot.condiciones, preset_nombre: snapshot.presetNombre,
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["certificados-garantia", taller?.id] });
      toast.success("Certificado emitido. Sus condiciones quedaron guardadas y no se modificarán al editar presets.");
      setTrabajoId("");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "No se pudo emitir el certificado"),
  });

  const subirEvidencia = useMutation({
    mutationFn: async () => {
      if (!trabajoEvidencia || !archivo || !leyenda.trim()) throw new Error("Elegí reparación, foto y descripción");
      validarArchivoEvidencia(archivo);
      const certificado = certificadosPorTrabajo.get(trabajoEvidencia);
      if (visibleCliente && !certificado) throw new Error("Para compartir una foto en el QR, primero emití el certificado de garantía");
      const id = crypto.randomUUID();
      const extension = archivo.type === "image/png" ? "png" : archivo.type === "image/webp" ? "webp" : "jpg";
      const originalPath = `${taller!.id}/${trabajoEvidencia}/${id}-original.${extension}`;
      const { error: originalError } = await supabase.storage.from("repair-evidence").upload(originalPath, archivo, { contentType: archivo.type, upsert: false });
      if (originalError) throw originalError;

      let publicPath: string | null = null;
      if (visibleCliente) {
        const copia = await crearCopiaPublicableSinExif(archivo);
        publicPath = `${taller!.id}/${trabajoEvidencia}/${id}-cliente.webp`;
        const { error: publicError } = await supabase.storage.from("repair-evidence-public").upload(publicPath, copia, { contentType: "image/webp", upsert: false });
        if (publicError) throw publicError;
      }
      const { error } = await supabase.from("evidencias_reparacion").insert({
        id, taller_id: taller!.id, trabajo_id: trabajoEvidencia,
        certificado_id: certificado?.id ?? null, storage_path: originalPath,
        public_storage_path: publicPath, fase, leyenda: leyenda.trim(), visible_cliente: visibleCliente,
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["evidencias-reparacion", taller?.id] });
      toast.success("Evidencia guardada. El original quedó privado.");
      setArchivo(null); setLeyenda(""); setVisibleCliente(false);
      const input = document.getElementById("evidencia-archivo") as HTMLInputElement | null;
      if (input) input.value = "";
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "No se pudo subir la evidencia"),
  });

  const resolverReclamo = useMutation({
    mutationFn: async ({ reclamo, estado }: { reclamo: Reclamo; estado: "evaluando" | "aceptado" | "rechazado" }) => {
      const decision = (decisiones[reclamo.id] ?? "").trim();
      if ((estado === "aceptado" || estado === "rechazado") && decision.length < 10) {
        throw new Error("La decisión técnica debe tener al menos 10 caracteres");
      }
      const { error } = await supabase.from("reclamos_garantia").update({
        estado, decision: estado === "evaluando" ? null : decision,
      }).eq("id", reclamo.id).eq("taller_id", taller!.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["reclamos-garantia", taller?.id] });
      toast.success("Estado del reclamo actualizado");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "No se pudo actualizar el reclamo"),
  });

  return <div className="space-y-7">
    <header><h1 className="font-display text-2xl font-bold">Garantías y evidencias</h1><p className="text-sm text-muted-foreground">Certificados por reparación, fotografías y solicitudes de revisión.</p></header>

    <section className="space-y-3 rounded-xl border bg-card p-4">
      <div><h2 className="flex items-center gap-2 font-semibold"><ShieldCheck className="size-5" /> Plazos de garantía del taller</h2><p className="text-xs text-muted-foreground">Elegí qué plazo se aplicará automáticamente al entregar una orden. Los certificados ya emitidos conservan sus condiciones originales.</p></div>
      <div className="grid gap-2 sm:grid-cols-2">
        {presets.map((preset) => <div key={preset.id} className="flex items-center justify-between gap-3 rounded-lg border p-3">
          <div><p className="font-medium">{preset.nombre}</p><p className="text-xs text-muted-foreground">{preset.dias} días · {preset.activo ? "Habilitado" : "Deshabilitado"}{preset.predeterminado ? " · Predeterminado para entregas" : ""}</p></div>
          <div className="flex flex-wrap gap-2">
            {preset.activo && !preset.predeterminado && <Button size="sm" variant="outline" disabled={marcarPredeterminado.isPending} onClick={() => marcarPredeterminado.mutate(preset)}>Usar por defecto</Button>}
            <Button size="sm" variant="outline" onClick={() => { setPresetEditando(preset); setPresetEditNombre(preset.nombre); setPresetEditDias(String(preset.dias)); setPresetEditCondiciones(preset.condiciones); }}>Editar</Button>
            <Button size="sm" variant="outline" disabled={cambiarPreset.isPending} onClick={() => cambiarPreset.mutate({ preset, activo: !preset.activo })}>{preset.activo ? "Desactivar" : "Activar"}</Button>
          </div>
        </div>)}
      </div>
      {presetEditando && <form className="grid gap-3 rounded-lg border border-primary/30 p-3 sm:grid-cols-2" onSubmit={(event) => { event.preventDefault(); editarPreset.mutate(); }}>
        <p className="font-semibold sm:col-span-2">Editar plazo: {presetEditando.nombre}</p>
        <div className="space-y-1"><Label htmlFor="preset-edit-nombre">Nombre</Label><Input id="preset-edit-nombre" value={presetEditNombre} onChange={(event) => setPresetEditNombre(event.target.value)} required /></div>
        <div className="space-y-1"><Label htmlFor="preset-edit-dias">Duración en días</Label><Input id="preset-edit-dias" type="number" min={0} max={3650} value={presetEditDias} onChange={(event) => setPresetEditDias(event.target.value)} required /></div>
        <div className="space-y-1 sm:col-span-2"><Label htmlFor="preset-edit-condiciones">Condiciones</Label><Textarea id="preset-edit-condiciones" rows={3} value={presetEditCondiciones} onChange={(event) => setPresetEditCondiciones(event.target.value)} required /></div>
        <div className="flex gap-2 sm:col-span-2"><Button type="submit" disabled={editarPreset.isPending}>Guardar cambios</Button><Button type="button" variant="outline" onClick={() => setPresetEditando(null)}>Cancelar</Button></div>
      </form>}
      <form className="grid gap-3 border-t pt-3 sm:grid-cols-2" onSubmit={(event) => { event.preventDefault(); crearPreset.mutate(); }}>
        <div className="space-y-1"><Label htmlFor="preset-nombre">Nombre del nuevo plazo</Label><Input id="preset-nombre" value={presetNombre} onChange={(event) => setPresetNombre(event.target.value)} placeholder="Ej.: Garantía especial" required /></div>
        <div className="space-y-1"><Label htmlFor="preset-dias">Duración en días</Label><Input id="preset-dias" type="number" min={0} max={3650} value={presetDias} onChange={(event) => setPresetDias(event.target.value)} required /></div>
        <div className="space-y-1 sm:col-span-2"><Label htmlFor="preset-condiciones">Condiciones</Label><Textarea id="preset-condiciones" rows={3} value={presetCondiciones} onChange={(event) => setPresetCondiciones(event.target.value)} required /></div>
        <Button type="submit" className="sm:col-span-2" disabled={crearPreset.isPending}><Plus className="size-4" /> Crear plazo</Button>
      </form>
    </section>

    <section className="space-y-3 rounded-xl border bg-card p-4">
      <div><h2 className="font-semibold">Emitir certificado por reparación</h2><p className="text-xs text-muted-foreground">Cada reparación recibe su propio plazo, o se registra expresamente sin garantía. El certificado emitido es inmutable.</p></div>
      <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); emitirCertificado.mutate(); }}>
        <div className="space-y-1"><Label htmlFor="cert-trabajo">Reparación *</Label><select id="cert-trabajo" className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm" required value={trabajoId} onChange={(event) => setTrabajoId(event.target.value)}><option value="">Seleccionar reparación sin certificado…</option>{reparacionesSinCertificado.map((r) => { const o = ordenes.get(r.orden_id); const patente = o?.vehiculo_id ? patentes.get(o.vehiculo_id) : null; return <option key={r.id} value={r.id}>OT #{o?.numero ?? "—"} · {patente ?? "Sin patente"} · {r.descripcion_publica}</option>; })}</select></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1"><Label htmlFor="cert-opcion">Tipo de garantía</Label><select id="cert-opcion" className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm" value={opcion} onChange={(event) => { setOpcion(event.target.value); if (event.target.value === "preset" && presetSeleccionado) setCondiciones(presetSeleccionado.condiciones); }}><option value="preset">Usar plazo del taller</option><option value="personalizada">Duración personalizada</option><option value="sin_garantia">Sin garantía</option></select></div>
          <div className="space-y-1"><Label htmlFor="cert-inicio">Inicio de cobertura / emisión</Label><Input id="cert-inicio" type="date" value={fechaInicio} onChange={(event) => setFechaInicio(event.target.value)} required /></div>
        </div>
        {opcion === "preset" && <div className="space-y-1"><Label htmlFor="cert-preset">Plazo habilitado</Label><select id="cert-preset" className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm" value={presetId} onChange={(event) => { setPresetId(event.target.value); const selected = presets.find((p) => p.id === event.target.value); if (selected) setCondiciones(selected.condiciones); }} required><option value="">Seleccionar plazo…</option>{presets.filter((p) => p.activo).map((p) => <option key={p.id} value={p.id}>{p.nombre} ({p.dias} días)</option>)}</select></div>}
        {opcion === "personalizada" && <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1"><Label htmlFor="cert-modo-personalizado">Definir vencimiento por</Label><select id="cert-modo-personalizado" className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm" value={modoPersonalizado} onChange={(event) => setModoPersonalizado(event.target.value)}><option value="dias">Cantidad de días</option><option value="fecha">Fecha exacta</option></select></div>
          {modoPersonalizado === "dias"
            ? <div className="space-y-1"><Label htmlFor="cert-dias">Duración personalizada (días)</Label><Input id="cert-dias" type="number" min={0} max={3650} value={diasPersonalizados} onChange={(event) => setDiasPersonalizados(event.target.value)} required /></div>
            : <div className="space-y-1"><Label htmlFor="cert-fecha-vencimiento">Fecha exacta de vencimiento</Label><Input id="cert-fecha-vencimiento" type="date" min={fechaInicio} value={fechaVencimientoPersonalizada} onChange={(event) => setFechaVencimientoPersonalizada(event.target.value)} required /></div>}
        </div>}
        {opcion !== "sin_garantia" && <div className="space-y-1"><Label htmlFor="cert-condiciones">Condiciones que quedarán congeladas en el certificado</Label><Textarea id="cert-condiciones" rows={4} value={condiciones} onChange={(event) => setCondiciones(event.target.value)} required /></div>}
        <Button type="submit" disabled={emitirCertificado.isPending || !trabajoId}><FileCheck2 className="size-4" /> {emitirCertificado.isPending ? "Emitiendo…" : "Emitir certificado"}</Button>
      </form>
      <div className="space-y-2 border-t pt-3">
        <h3 className="text-sm font-semibold">Certificados emitidos ({certificados.length})</h3>
        {certificados.map((c) => <div key={c.id} className="rounded-lg border p-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-medium">{c.descripcion_publica}</p><span className="rounded-full bg-accent px-2 py-0.5 text-xs">{c.aplica ? `${c.dias} días` : "Sin garantía"}</span></div>
          <p className="text-xs text-muted-foreground">Inicio: {fechaAR(c.fecha_inicio)} · Vence: {fechaAR(c.fecha_vencimiento)} · Emitido: {fechaAR(c.emitido_en)}</p>
          <p className="mt-1 whitespace-pre-wrap text-xs">{c.condiciones}</p>
        </div>)}
        {certificados.length === 0 && <p className="text-xs text-muted-foreground">Todavía no se emitieron certificados.</p>}
      </div>
    </section>

    <section className="space-y-3 rounded-xl border bg-card p-4">
      <div><h2 className="flex items-center gap-2 font-semibold"><Camera className="size-5" /> Evidencia fotográfica</h2><p className="text-xs text-muted-foreground">El original se guarda privado e inmutable. Si compartís una foto, se genera otra copia sin metadatos EXIF/GPS para el QR.</p></div>
      <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); subirEvidencia.mutate(); }}>
        <div className="space-y-1"><Label htmlFor="evidencia-trabajo">Reparación *</Label><select id="evidencia-trabajo" className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm" required value={trabajoEvidencia} onChange={(event) => setTrabajoEvidencia(event.target.value)}><option value="">Seleccionar reparación…</option>{reparaciones.map((r) => <option key={r.id} value={r.id}>{r.descripcion_publica}</option>)}</select></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1"><Label htmlFor="evidencia-fase">Etapa</Label><select id="evidencia-fase" className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm" value={fase} onChange={(event) => setFase(event.target.value)}><option value="antes">Antes</option><option value="durante">Durante</option><option value="despues">Después</option></select></div>
          <div className="space-y-1"><Label htmlFor="evidencia-archivo">Foto (JPG, PNG o WebP, máx. 8 MB)</Label><Input id="evidencia-archivo" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setArchivo(event.target.files?.[0] ?? null)} required /></div>
        </div>
        <div className="space-y-1"><Label htmlFor="evidencia-leyenda">Qué muestra la foto *</Label><Input id="evidencia-leyenda" value={leyenda} onChange={(event) => setLeyenda(event.target.value)} maxLength={180} required placeholder="Ej.: Estado de la bomba antes del reemplazo" /></div>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={visibleCliente} onChange={(event) => setVisibleCliente(event.target.checked)} /> Compartir una copia sin metadatos en el QR del cliente (requiere certificado emitido)</label>
        <Button type="submit" disabled={subirEvidencia.isPending || !trabajoEvidencia || !archivo}><Upload className="size-4" /> {subirEvidencia.isPending ? "Subiendo…" : "Guardar evidencia"}</Button>
      </form>
      <div className="space-y-2 border-t pt-3">
        <h3 className="text-sm font-semibold">Fotos guardadas ({evidenciasQuery.data?.length ?? 0})</h3>
        {(evidenciasQuery.data ?? []).map((e) => <div key={e.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm"><div><p className="font-medium">{e.leyenda}</p><p className="text-xs text-muted-foreground">{e.fase} · {fechaAR(e.subido_en)}</p></div><span className="rounded-full bg-accent px-2 py-1 text-xs">{e.visible_cliente ? "Visible en QR" : "Privada"}</span></div>)}
      </div>
    </section>

    <section className="space-y-3 rounded-xl border bg-card p-4">
      <div><h2 className="flex items-center gap-2 font-semibold"><Clock3 className="size-5" /> Solicitudes de revisión de garantía</h2><p className="text-xs text-muted-foreground">Cada solicitud la evaluás vos como responsable del taller. Vos decidís si se acepta o se rechaza y registrás el fundamento; R&M AI no participa de esta evaluación.</p></div>
      {(reclamosQuery.data ?? []).map((reclamo) => {
        const certificado = certificados.find((c) => c.id === reclamo.certificado_id);
        return <article key={reclamo.id} className="space-y-2 rounded-lg border p-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-medium">{certificado?.descripcion_publica ?? "Garantía"}</p><span className="rounded-full bg-accent px-2 py-0.5 text-xs">{reclamo.estado}</span></div>
          <p className="text-xs text-muted-foreground">Recibido: {fechaAR(reclamo.created_at)}</p>
          <p className="whitespace-pre-wrap text-sm">{reclamo.descripcion_cliente}</p>
          {reclamo.decision && <p className="rounded-md bg-muted p-2 text-sm">Decisión registrada: {reclamo.decision}</p>}
          {reclamo.estado !== "aceptado" && reclamo.estado !== "rechazado" && <div className="space-y-2">
            <Textarea rows={3} value={decisiones[reclamo.id] ?? ""} onChange={(event) => setDecisiones((actual) => ({ ...actual, [reclamo.id]: event.target.value }))} placeholder="Fundamento técnico de la decisión (obligatorio para aceptar o rechazar)..." />
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" disabled={resolverReclamo.isPending} onClick={() => resolverReclamo.mutate({ reclamo, estado: "evaluando" })}>Marcar en evaluación</Button>
              <Button size="sm" disabled={resolverReclamo.isPending || (decisiones[reclamo.id] ?? "").trim().length < 10} onClick={() => resolverReclamo.mutate({ reclamo, estado: "aceptado" })}><CheckCircle2 className="size-3.5" /> Aceptar</Button>
              <Button size="sm" variant="destructive" disabled={resolverReclamo.isPending || (decisiones[reclamo.id] ?? "").trim().length < 10} onClick={() => resolverReclamo.mutate({ reclamo, estado: "rechazado" })}>Rechazar</Button>
            </div>
          </div>}
        </article>;
      })}
      {(reclamosQuery.data ?? []).length === 0 && <p className="text-sm text-muted-foreground">No hay solicitudes de revisión pendientes.</p>}
    </section>
  </div>;
}
