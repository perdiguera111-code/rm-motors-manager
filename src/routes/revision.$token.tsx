import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Camera, CheckCircle2, ClipboardCheck, LoaderCircle, Wrench } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/revision/$token")({
  head: () => ({ meta: [{ title: "Hoja de revisión · R&M Motors" }, { name: "robots", content: "noindex,nofollow" }] }),
  component: HojaRevision,
});

const sectores = [
  ["motor", "Motor"], ["transmision", "Transmisión"], ["tren_delantero", "Tren delantero"],
  ["frenos", "Frenos"], ["electricidad", "Electricidad"], ["refrigeracion", "Refrigeración"],
  ["carroceria", "Carrocería"], ["otros", "Otros"],
] as const;
type Sector = typeof sectores[number][0];
type Nivel = "requiere_reparacion" | "recomendacion" | "informativo";
type Foto = { nombre: string; tipo: string; base64: string };
type EmpleadoInternoRevision = { id: string; nombre: string; apellido: string | null; especialidad: string | null };
type DatosCedulaRevision = { numero?: string | null; titular?: string | null };
type EstadoChecklist = "correcto" | "requiere_atencion" | "no_aplica";
const checklistGeneral = [
  ["niveles", "Niveles de aceite y fluidos"], ["refrigeracion", "Sistema de refrigeración y mangueras"],
  ["correas", "Correas y tensores"], ["fugas", "Pérdidas de aceite o fluidos"],
  ["frenos", "Frenos y desgaste"], ["neumaticos", "Neumáticos y presión"],
  ["luces", "Luces y señalización"], ["bateria", "Batería y carga"],
  ["direccion", "Dirección y suspensión"], ["limpiaparabrisas", "Limpiaparabrisas y lavaparabrisas"],
  ["escape", "Escape y soportes"], ["seguridad", "Elementos de seguridad"],
] as const;

async function leerFoto(file: File): Promise<Foto> {
  const bitmap = await createImageBitmap(file);
  const escala = Math.min(1, 1440 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * escala));
  canvas.height = Math.max(1, Math.round(bitmap.height * escala));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("No se pudo preparar una foto.");
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  let blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.72));
  if (!blob) throw new Error("No se pudo comprimir una foto.");
  if (blob.size > 700 * 1024) {
    blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.52));
  }
  if (!blob || blob.size > 800 * 1024) throw new Error("Una foto sigue siendo demasiado pesada. Elegí otra imagen.");
  const base64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("No se pudo leer una foto."));
    reader.readAsDataURL(blob);
  });
  return { nombre: file.name, tipo: "image/jpeg", base64 };
}

function HojaRevision() {
  const { token } = Route.useParams();
  const [cargando, setCargando] = useState(true);
  const [vehiculo, setVehiculo] = useState<{ patente: string; marca: string | null; modelo: string | null; anio: number | null; km: number | null } | null>(null);
  const [taller, setTaller] = useState("");
  const [clienteRevision, setClienteRevision] = useState<{ nombre: string | null; telefono: string | null } | null>(null);
  const [datosCedula, setDatosCedula] = useState<DatosCedulaRevision>({});
  const [error, setError] = useState("");
  const [observaciones, setObservaciones] = useState<Partial<Record<Sector, string>>>({});
  const [niveles, setNiveles] = useState<Partial<Record<Sector, Nivel>>>({});
  const [checklist, setChecklist] = useState<Partial<Record<string, EstadoChecklist>>>({});
  const [comentario, setComentario] = useState("");
  const [nombreMecanico, setNombreMecanico] = useState("");
  const [empleadosInternos, setEmpleadosInternos] = useState<EmpleadoInternoRevision[]>([]);
  const [empleadoSeleccionadoId, setEmpleadoSeleccionadoId] = useState("");
  const [archivos, setArchivos] = useState<File[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [enviada, setEnviada] = useState(false);

  useEffect(() => {
    let activa = true;
    void supabase.functions.invoke("revision-mecanico", { body: { action: "obtener", token } }).then(({ data, error: invokeError }) => {
      if (!activa) return;
      if (invokeError || !data || data.estado !== "pendiente") {
        setError(data?.error ?? "Este enlace no está disponible. Pedile al dueño del taller que genere uno nuevo.");
      } else {
        setVehiculo(data.vehiculo);
        setTaller(data.taller);
        setClienteRevision(data.cliente ?? null);
        setDatosCedula(data.datos_cedula ?? {});
        const empleados = Array.isArray(data.empleados) ? data.empleados as EmpleadoInternoRevision[] : [];
        setEmpleadosInternos(empleados);
        if (empleados.length > 0) {
          const asignado = empleados.find((empleado) => empleado.id === data.empleado_asignado_id) ?? empleados[0];
          if (asignado) {
            setEmpleadoSeleccionadoId(asignado.id);
            setNombreMecanico([asignado.nombre, asignado.apellido].filter(Boolean).join(" "));
          }
        }
      }
    }).catch(() => {
      if (activa) setError("No se pudo verificar el enlace. Comprobá tu conexión e intentá nuevamente.");
    }).finally(() => { if (activa) setCargando(false); });
    return () => { activa = false; };
  }, [token]);

  const cantidadObservaciones = useMemo(() => Object.values(observaciones).filter((v) => Boolean(v?.trim())).length + Object.keys(checklist).length, [observaciones, checklist]);

  function actualizarFoto(files: FileList | null) {
    const nuevos = Array.from(files ?? []);
    if (nuevos.length + archivos.length > 3) {
      setError("Podés adjuntar hasta 3 fotos.");
      return;
    }
    if (nuevos.some((f) => !["image/jpeg", "image/png", "image/webp"].includes(f.type) || f.size > 12 * 1024 * 1024)) {
      setError("Usá fotos JPG, PNG o WebP de hasta 12 MB cada una; se comprimen antes de enviarlas.");
      return;
    }
    setError("");
    setArchivos((actuales) => [...actuales, ...nuevos]);
  }

  async function enviar() {
    setError("");
    if (empleadosInternos.length > 0 && !empleadoSeleccionadoId) {
      setError("Seleccioná el empleado responsable de la revisión.");
      return;
    }
    if ((empleadosInternos.length === 0 || empleadoSeleccionadoId === "otro") && (nombreMecanico.trim().length < 2 || nombreMecanico.trim().length > 100)) {
      setError("Ingresá tu nombre o identificación de trabajo (entre 2 y 100 caracteres).");
      return;
    }
    if (cantidadObservaciones === 0 && comentario.trim().length < 3) {
      setError("Agregá al menos una observación o un comentario general.");
      return;
    }
    setEnviando(true);
    try {
      const items = [
        ...sectores.flatMap(([sector]) => {
          const descripcion = observaciones[sector]?.trim();
          return descripcion ? [{ sector, descripcion, estado: niveles[sector] ?? "requiere_reparacion" }] : [];
        }),
        ...checklistGeneral.flatMap(([key, label]) => {
          const estado = checklist[key];
          if (!estado) return [];
          const detalle = estado === "correcto" ? "Correcto" : estado === "requiere_atencion" ? "Requiere atención" : "No aplica";
          return [{ sector: "otros" as Sector, descripcion: `Checklist general — ${label}: ${detalle}`, estado: estado === "requiere_atencion" ? "requiere_reparacion" as Nivel : "informativo" as Nivel }];
        }),
      ];
      const fotos = await Promise.all(archivos.map(leerFoto));
      const { data, error: invokeError } = await supabase.functions.invoke("revision-mecanico", {
        body: { action: "enviar", token, mecanico_nombre: nombreMecanico.trim(), empleado_taller_id: empleadoSeleccionadoId && empleadoSeleccionadoId !== "otro" ? empleadoSeleccionadoId : null, observaciones: items, comentario_general: comentario.trim(), fotos },
      });
      if (invokeError || data?.estado !== "enviada") {
        throw new Error(data?.error ?? "No se pudo enviar. El enlace quizá ya fue utilizado o venció.");
      }
      setEnviada(true);
      setArchivos([]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo enviar la revisión.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="min-h-screen bg-muted/40 px-3 py-6 sm:px-5">
      <div className="mx-auto max-w-2xl space-y-5">
        <header className="rounded-2xl bg-[#111827] p-5 text-white shadow-sm">
          <div className="flex items-center gap-3"><div className="grid size-11 place-items-center rounded-xl bg-red-600"><Wrench className="size-6" /></div><div><p className="text-xs uppercase tracking-wider text-white/60">R&M Motors Manager</p><h1 className="font-display text-xl font-bold">{taller || "Hoja de revisión"}</h1></div></div>
          <p className="mt-4 text-sm text-white/80">Completá la inspección del vehículo. Al tocar «Guardar y enviar», la hoja se cierra y el enlace no se puede volver a utilizar.</p>
        </header>

        {cargando ? <div className="flex items-center justify-center gap-2 rounded-xl border bg-card p-10 text-sm text-muted-foreground"><LoaderCircle className="size-5 animate-spin" />Verificando enlace privado…</div>
        : enviada ? <section className="space-y-3 rounded-xl border bg-card p-8 text-center"><CheckCircle2 className="mx-auto size-14 text-green-600" /><h2 className="font-display text-xl font-bold">¡Revisión enviada!</h2><p className="text-sm text-muted-foreground">La información ya llegó al taller. Esta hoja quedó cerrada y el enlace no permite volver a editar ni enviar otra revisión.</p></section>
        : error && !vehiculo ? <section className="rounded-xl border bg-card p-7 text-center"><ClipboardCheck className="mx-auto mb-3 size-10 text-muted-foreground" /><h2 className="font-semibold">Enlace no disponible</h2><p className="mt-2 text-sm text-muted-foreground">{error}</p></section>
        : vehiculo && <><section className="rounded-xl border bg-card p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Vehículo a inspeccionar</p>
          <p className="mt-2 inline-block rounded-md border-2 border-foreground px-3 py-1 font-mono text-xl font-bold tracking-widest">{vehiculo.patente}</p>
          <p className="mt-2 font-semibold">{[vehiculo.marca,vehiculo.modelo,vehiculo.anio].filter(Boolean).join(" ")}</p>
          {vehiculo.km != null && <p className="text-sm text-muted-foreground">Kilometraje registrado: {vehiculo.km.toLocaleString("es-AR")} km</p>}
          {clienteRevision?.nombre && <p className="mt-2 text-sm"><b>Cliente:</b> {clienteRevision.nombre}{clienteRevision.telefono ? " · " + clienteRevision.telefono : ""}</p>}
          {(datosCedula.numero || datosCedula.titular) && <p className="mt-1 text-xs text-muted-foreground"><b>Cédula:</b> {[datosCedula.numero, datosCedula.titular].filter(Boolean).join(" · ")}</p>}
        </section>

        <section className="space-y-4 rounded-xl border bg-card p-4 sm:p-5">
          <div><h2 className="font-display text-lg font-bold">Inspección por sector</h2><p className="text-sm text-muted-foreground">Completá sólo los sectores que revisaste. Podés dejar los demás vacíos.</p></div>
          {empleadosInternos.length > 0 && <div className="space-y-2"><label htmlFor="empleado-mecanico" className="font-semibold">Empleado responsable</label><select id="empleado-mecanico" value={empleadoSeleccionadoId} onChange={(event) => { const id = event.target.value; setEmpleadoSeleccionadoId(id); const empleado = empleadosInternos.find((item) => item.id === id); setNombreMecanico(empleado ? [empleado.nombre, empleado.apellido].filter(Boolean).join(" ") : ""); }} required className="h-11 w-full rounded-md border bg-background px-3 text-sm"><option value="">Seleccionar empleado…</option>{empleadosInternos.map((empleado) => <option key={empleado.id} value={empleado.id}>{[empleado.nombre, empleado.apellido].filter(Boolean).join(" ")}{empleado.especialidad ? " · " + empleado.especialidad : ""}</option>)}<option value="otro">Otro (escribir nombre)</option></select></div>}
          {(empleadosInternos.length === 0 || empleadoSeleccionadoId === "otro") && <div className="space-y-2"><label htmlFor="nombre-mecanico" className="font-semibold">Tu nombre o identificación de trabajo</label><input id="nombre-mecanico" value={nombreMecanico} onChange={(e) => setNombreMecanico(e.target.value)} maxLength={100} required placeholder="Ej.: Cristian / Mecánico electricista" className="h-11 w-full rounded-md border bg-background px-3 text-sm" /></div>}
          {sectores.map(([key, label]) => <div key={key} className="space-y-2 rounded-lg border p-3">
            <label htmlFor={`obs-${key}`} className="font-semibold">{label}</label>
            <Textarea id={`obs-${key}`} rows={2} placeholder={`Observaciones de ${label.toLowerCase()}…`} value={observaciones[key] ?? ""} onChange={(e) => setObservaciones((a) => ({ ...a, [key]: e.target.value }))} />
            <select aria-label={`Tipo de observación: ${label}`} value={niveles[key] ?? "requiere_reparacion"} onChange={(e) => setNiveles((a) => ({ ...a, [key]: e.target.value as Nivel }))} className="h-10 w-full rounded-md border bg-background px-3 text-sm">
              <option value="requiere_reparacion">Requiere reparación</option><option value="recomendacion">Recomendación</option><option value="informativo">Sólo informativo</option>
            </select>
          </div>)}
          <section className="space-y-3 rounded-xl border bg-card p-3"><div><h2 className="font-semibold">Checklist de revisiones generales</h2><p className="text-xs text-muted-foreground">Marcá el resultado de cada punto que revises. Los que dejes sin seleccionar no se registran.</p></div><div className="grid gap-2 sm:grid-cols-2">{checklistGeneral.map(([key, label]) => <label key={key} className="space-y-1 rounded-lg border p-2 text-sm"><span className="font-medium">{label}</span><select aria-label={label} value={checklist[key] ?? ""} onChange={(e) => setChecklist((actual) => { const next = { ...actual }; if (e.target.value) next[key] = e.target.value as EstadoChecklist; else delete next[key]; return next; })} className="h-10 w-full rounded-md border bg-background px-2 text-sm"><option value="">Sin revisar</option><option value="correcto">Correcto</option><option value="requiere_atencion">Requiere atención</option><option value="no_aplica">No aplica</option></select></label>)}</div></section>
          <div className="space-y-2"><label htmlFor="comentario-general" className="font-semibold">Observación general</label><Textarea id="comentario-general" rows={3} placeholder="Comentarios adicionales sobre el estado general del vehículo…" value={comentario} onChange={(e) => setComentario(e.target.value)} /></div>
          <div className="space-y-2"><label htmlFor="fotos-revision" className="flex items-center gap-2 font-semibold"><Camera className="size-4" />Fotos del vehículo o cédula (opcional)</label><input id="fotos-revision" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" multiple onChange={(e) => actualizarFoto(e.target.files)} className="block w-full text-sm file:mr-3 file:rounded-lg file:border file:bg-muted file:px-3 file:py-2" />{archivos.length > 0 && <ul className="space-y-1 text-xs text-muted-foreground">{archivos.map((f,i) => <li key={i} className="flex justify-between gap-2"><span className="truncate">{f.name}</span><button type="button" onClick={() => setArchivos((a) => a.filter((_,n) => n !== i))} className="text-destructive">Quitar</button></li>)}</ul>}</div>
        </section>

        {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
        <div className="space-y-2"><Button className="h-12 w-full text-base" disabled={enviando} onClick={() => void enviar()}>{enviando ? <><LoaderCircle className="mr-2 size-4 animate-spin" />Enviando revisión…</> : <><ClipboardCheck className="mr-2 size-4" />Guardar y enviar</>}</Button><p className="text-center text-xs text-muted-foreground">Al enviar, la hoja se cierra definitivamente. Si necesitás otra inspección, el dueño deberá enviarte un enlace nuevo.</p></div>
        </>}
      </div>
    </main>
  );
}
