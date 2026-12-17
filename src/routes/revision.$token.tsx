import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Camera, CheckCircle2, ClipboardCheck, LoaderCircle, Wrench } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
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
type Foto = { nombre: string; tipo: string; base64: string; categoria: "tablero" | "patente" | "cedula" | "general" };
type DatosVehiculo = { patente: string; marca: string; modelo: string; anio: string; km: string; datos_cedula: Record<string, string> };
type OCRApi = { recognize: (image: File, languages: string) => Promise<{ data: { text: string } }> };
type EstadoChecklist = "correcto" | "requiere_atencion" | "no_aplica";
const checklistGeneral = [
  ["niveles", "Niveles de aceite y fluidos"], ["refrigeracion", "Sistema de refrigeración y mangueras"],
  ["correas", "Correas y tensores"], ["fugas", "Pérdidas de aceite o fluidos"],
  ["frenos", "Frenos y desgaste"], ["neumaticos", "Neumáticos y presión"],
  ["luces", "Luces y señalización"], ["bateria", "Batería y carga"],
  ["direccion", "Dirección y suspensión"], ["limpiaparabrisas", "Limpiaparabrisas y lavaparabrisas"],
  ["escape", "Escape y soportes"], ["seguridad", "Elementos de seguridad"],
] as const;

async function leerFoto(file: File, categoria: Foto["categoria"]): Promise<Foto> {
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
  return { nombre: file.name, tipo: "image/jpeg", base64, categoria };
}

function HojaRevision() {
  const { token } = Route.useParams();
  const [cargando, setCargando] = useState(true);
  const [vehiculo, setVehiculo] = useState<{ patente: string; marca: string | null; modelo: string | null; anio: number | null; km: number | null } | null>(null);
  const [hojaRapida, setHojaRapida] = useState(false);
  const [datosVehiculo, setDatosVehiculo] = useState<DatosVehiculo>({ patente: "", marca: "", modelo: "", anio: "", km: "", datos_cedula: {} });
  const [leyendoOCR, setLeyendoOCR] = useState(false);
  const [taller, setTaller] = useState("");
  const [error, setError] = useState("");
  const [observaciones, setObservaciones] = useState<Partial<Record<Sector, string>>>({});
  const [niveles, setNiveles] = useState<Partial<Record<Sector, Nivel>>>({});
  const [checklist, setChecklist] = useState<Partial<Record<string, EstadoChecklist>>>({});
  const [comentario, setComentario] = useState("");
  const [nombreMecanico, setNombreMecanico] = useState("");
  const [archivos, setArchivos] = useState<Array<{ file: File; categoria: Foto["categoria"] }>>([]);
  const [enviando, setEnviando] = useState(false);
  const [enviada, setEnviada] = useState(false);

  useEffect(() => {
    let activa = true;
    void supabase.functions.invoke("revision-mecanico", { body: { action: "obtener", token } }).then(({ data, error: invokeError }) => {
      if (!activa) return;
      if (invokeError || !data || data.estado !== "pendiente") {
        setError(data?.error ?? "Este enlace no está disponible. Pedile al dueño del taller que genere uno nuevo.");
      } else {
        setVehiculo(data.vehiculo ?? null);
        setHojaRapida(!data.vehiculo);
        setDatosVehiculo({
          patente: data.datos_vehiculo?.patente ?? "",
          marca: data.datos_vehiculo?.marca ?? "",
          modelo: data.datos_vehiculo?.modelo ?? "",
          anio: data.datos_vehiculo?.anio ? String(data.datos_vehiculo.anio) : "",
          km: data.datos_vehiculo?.km !== "" && data.datos_vehiculo?.km != null ? String(data.datos_vehiculo.km) : "",
          datos_cedula: data.datos_vehiculo?.datos_cedula ?? {},
        });
        setTaller(data.taller);
      }
    }).catch(() => {
      if (activa) setError("No se pudo verificar el enlace. Comprobá tu conexión e intentá nuevamente.");
    }).finally(() => { if (activa) setCargando(false); });
    return () => { activa = false; };
  }, [token]);

  const cantidadObservaciones = useMemo(() => Object.values(observaciones).filter((v) => Boolean(v?.trim())).length + Object.keys(checklist).length, [observaciones, checklist]);

  async function analizarImagen(file: File, categoria: Foto["categoria"]) {
    if (categoria === "general") return;
    setLeyendoOCR(true);
    try {
      const win = window as Window & { Tesseract?: OCRApi };
      if (!win.Tesseract) {
        await new Promise<void>((resolve, reject) => {
          const script = document.createElement("script");
          script.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
          script.async = true;
          script.onload = () => resolve();
          script.onerror = () => reject(new Error("No se pudo cargar el lector OCR. Podés completar los datos manualmente."));
          document.head.appendChild(script);
        });
      }
      if (!win.Tesseract) throw new Error("El lector OCR no está disponible en este navegador.");
      const lectura = await win.Tesseract.recognize(file, "spa+eng");
      const texto = lectura.data.text.toUpperCase();
      const patente = texto.match(/\b([A-Z]{2}\s?\d{3}\s?[A-Z]{2}|[A-Z]{3}\s?\d{3})\b/)?.[1]?.replace(/\s/g, "") ?? "";
      const kmTexto = texto.match(/(?:ODO(?:METER)?|KILOMET(?:RAJE)?|KM)\D{0,18}(\d[\d.,]{2,9})/i)?.[1] ?? "";
      const km = kmTexto ? kmTexto.replace(/[^0-9]/g, "") : "";
      const lineas = texto.split(/\r?\n/).map((linea) => linea.trim()).filter(Boolean);
      const extraer = (etiqueta: RegExp) => {
        const indice = lineas.findIndex((linea) => etiqueta.test(linea));
        if (indice < 0) return "";
        const linea = lineas[indice] ?? "";
        const mismaLinea = linea.replace(etiqueta, "").replace(/^[:\s.-]+/, "").trim();
        if (mismaLinea) return mismaLinea.slice(0, 100);
        const siguiente = lineas[indice + 1] ?? "";
        return /^(MARCA|MODELO|MOTOR|CHASIS|CHASSIS|VIN|TIPO|USO|DOMINIO|PATENTE)\b/i.test(siguiente) ? "" : siguiente.slice(0, 100);
      };
      const valores = categoria === "cedula" ? {
        patente: patente || texto.match(/(?:DOMINIO|PATENTE)\s*[:-]?\s*([A-Z]{2,3}\s?\d{3}\s?[A-Z]{0,2})/i)?.[1]?.replace(/\s/g, "") || "",
        marca: extraer(/MARCA\s*[:-]?/i),
        modelo: extraer(/MODELO\s*[:-]?/i),
        anio: texto.match(/(?:AÑO|ANO)(?:\s+MODELO)?\s*[:-]?\s*((?:19|20)\d{2})/i)?.[1] ?? "",
        motor: extraer(/MOTOR\s*[:-]?/i),
        vin: extraer(/CHASIS|CHASSIS|VIN/i),
        tipo: extraer(/TIPO\s*[:-]?/i),
        uso: extraer(/USO\s*[:-]?/i),
      } : {};
      const cantidadReconocida =
        (categoria === "tablero" && km ? 1 : 0) +
        ((categoria === "patente" || categoria === "cedula") && patente ? 1 : 0) +
        Object.values(valores).filter(Boolean).length;
      setDatosVehiculo((actual) => {
        const next = { ...actual, datos_cedula: { ...actual.datos_cedula } };
        if (categoria === "tablero" && km) next.km = km;
        if ((categoria === "patente" || categoria === "cedula") && patente) next.patente = patente;
        for (const [key, value] of Object.entries(valores)) {
          if (!value) continue;
          if (["patente", "marca", "modelo", "anio"].includes(key)) {
            next[key as "patente" | "marca" | "modelo" | "anio"] = value;
          } else {
            next.datos_cedula[key] = value;
          }
        }
        return next;
      });
      if (cantidadReconocida > 0) toast.success("Datos leídos. Revisalos y corregí cualquier error antes de enviar.");
      else toast.warning("No se reconocieron datos claros. Probá con mejor luz o completalos manualmente.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo leer la imagen.");
    } finally {
      setLeyendoOCR(false);
    }
  }

  function actualizarFoto(files: FileList | null, categoria: Foto["categoria"]) {
    const nuevos = Array.from(files ?? []);
    if (!nuevos.length) return;
    if (nuevos.some((f) => !["image/jpeg", "image/png", "image/webp"].includes(f.type) || f.size > 12 * 1024 * 1024)) {
      setError("Usá fotos JPG, PNG o WebP de hasta 12 MB cada una; se comprimen antes de enviarlas.");
      return;
    }
    const disponibles = archivos.filter((a) => categoria === "general" ? true : a.categoria !== categoria);
    if (disponibles.length + nuevos.length > 3) {
      setError("Podés adjuntar hasta 3 fotos: tablero, patente y cédula.");
      return;
    }
    setError("");
    setArchivos((actuales) => [...(categoria === "general" ? actuales : actuales.filter((a) => a.categoria !== categoria)), ...nuevos.map((file) => ({ file, categoria }))]);
    if (categoria !== "general") void analizarImagen(nuevos[0]!, categoria);
  }

  async function enviar() {
    setError("");
    if (nombreMecanico.trim().length < 2 || nombreMecanico.trim().length > 100) {
      setError("Ingresá tu nombre o identificación de trabajo (entre 2 y 100 caracteres).");
      return;
    }
    const hayDatosVehiculo = Boolean(datosVehiculo.patente || datosVehiculo.km || datosVehiculo.marca || datosVehiculo.modelo);
    if (cantidadObservaciones === 0 && comentario.trim().length < 3 && !hayDatosVehiculo && archivos.length === 0) {
      setError("Completá al menos un dato del vehículo, una observación o adjuntá una foto.");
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
      const fotos = await Promise.all(archivos.map(({ file, categoria }) => leerFoto(file, categoria)));
      const { data, error: invokeError } = await supabase.functions.invoke("revision-mecanico", {
        body: { action: "enviar", token, mecanico_nombre: nombreMecanico.trim(), observaciones: items, comentario_general: comentario.trim(), datos_vehiculo: datosVehiculo, fotos },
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
        : error && !vehiculo && !hojaRapida ? <section className="rounded-xl border bg-card p-7 text-center"><ClipboardCheck className="mx-auto mb-3 size-10 text-muted-foreground" /><h2 className="font-semibold">Enlace no disponible</h2><p className="mt-2 text-sm text-muted-foreground">{error}</p></section>
        : !error && (vehiculo || hojaRapida) && <>
        {hojaRapida && <section className="rounded-xl border border-primary/30 bg-primary/5 p-4"><p className="font-semibold">Hoja en blanco · vehículo sin registrar</p><p className="mt-1 text-sm text-muted-foreground">No hace falta crear primero el cliente ni el vehículo. Completá lo que puedas y enviá la información al taller.</p></section>}
        {vehiculo && <section className="rounded-xl border bg-card p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Vehículo vinculado</p>
          <p className="mt-2 inline-block rounded-md border-2 border-foreground px-3 py-1 font-mono text-xl font-bold tracking-widest">{vehiculo.patente}</p>
          <p className="mt-2 font-semibold">{[vehiculo.marca,vehiculo.modelo,vehiculo.anio].filter(Boolean).join(" ")}</p>
          {vehiculo.km != null && <p className="text-sm text-muted-foreground">Kilometraje registrado: {vehiculo.km.toLocaleString("es-AR")} km</p>}
        </section>}
        <section className="space-y-4 rounded-xl border bg-card p-4 sm:p-5">
          <div><h2 className="font-display text-lg font-bold">Datos de ingreso</h2><p className="text-sm text-muted-foreground">Completá los datos manualmente o fotografiá el tablero, la patente y la cédula. El lector intentará reconocer el texto y te permitirá corregirlo.</p></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1"><label htmlFor="ingreso-patente" className="text-sm font-semibold">Patente</label><input id="ingreso-patente" value={datosVehiculo.patente} onChange={(e) => setDatosVehiculo((a) => ({ ...a, patente: e.target.value.toUpperCase() }))} maxLength={12} placeholder="AA123BB" className="h-11 w-full rounded-md border bg-background px-3 text-sm uppercase" /></div>
            <div className="space-y-1"><label htmlFor="ingreso-km" className="text-sm font-semibold">Kilometraje</label><input id="ingreso-km" type="number" min="0" max="9999999" inputMode="numeric" value={datosVehiculo.km} onChange={(e) => setDatosVehiculo((a) => ({ ...a, km: e.target.value }))} placeholder="Ej.: 125000" className="h-11 w-full rounded-md border bg-background px-3 text-sm" /></div>
            <div className="space-y-1"><label htmlFor="ingreso-marca" className="text-sm font-semibold">Marca</label><input id="ingreso-marca" value={datosVehiculo.marca} onChange={(e) => setDatosVehiculo((a) => ({ ...a, marca: e.target.value }))} placeholder="Marca" className="h-11 w-full rounded-md border bg-background px-3 text-sm" /></div>
            <div className="space-y-1"><label htmlFor="ingreso-modelo" className="text-sm font-semibold">Modelo</label><input id="ingreso-modelo" value={datosVehiculo.modelo} onChange={(e) => setDatosVehiculo((a) => ({ ...a, modelo: e.target.value }))} placeholder="Modelo" className="h-11 w-full rounded-md border bg-background px-3 text-sm" /></div>
            <div className="space-y-1"><label htmlFor="ingreso-anio" className="text-sm font-semibold">Año</label><input id="ingreso-anio" type="number" min="1900" max="2100" value={datosVehiculo.anio} onChange={(e) => setDatosVehiculo((a) => ({ ...a, anio: e.target.value }))} placeholder="Año" className="h-11 w-full rounded-md border bg-background px-3 text-sm" /></div>
            {Object.entries(datosVehiculo.datos_cedula).map(([key, value]) => <div key={key} className="space-y-1"><label className="text-sm font-semibold">{key.toUpperCase()}</label><input value={value} onChange={(e) => setDatosVehiculo((a) => ({ ...a, datos_cedula: { ...a.datos_cedula, [key]: e.target.value } }))} className="h-11 w-full rounded-md border bg-background px-3 text-sm" /></div>)}
          </div>
          {leyendoOCR && <p className="flex items-center gap-2 text-xs text-primary"><LoaderCircle className="size-4 animate-spin" />Leyendo texto de la fotografía…</p>}
          <div className="grid gap-3 sm:grid-cols-3">
            {([{ categoria: "tablero", label: "Foto del tablero / kilometraje" }, { categoria: "patente", label: "Foto de la patente" }, { categoria: "cedula", label: "Foto de la cédula" }] as const).map((item) => <label key={item.categoria} className="flex cursor-pointer flex-col gap-2 rounded-lg border border-dashed p-3 text-sm hover:bg-muted/40"><span className="font-semibold">{item.label}</span><span className="text-xs text-muted-foreground">Tomar foto o elegir imagen</span><input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" className="w-full text-xs" onChange={(e) => { actualizarFoto(e.target.files, item.categoria); e.currentTarget.value = ""; }} /></label>)}
          </div>
          {archivos.length > 0 && <ul className="space-y-1 text-xs text-muted-foreground">{archivos.map((a, i) => <li key={i} className="flex justify-between gap-2"><span className="truncate">{a.categoria}: {a.file.name}</span><button type="button" onClick={() => setArchivos((actuales) => actuales.filter((_, n) => n !== i))} className="text-destructive">Quitar</button></li>)}</ul>}
          <p className="text-xs text-muted-foreground">El OCR es una ayuda: revisá los datos reconocidos antes de enviarlos. Las fotos quedan privadas dentro del taller.</p>
        </section>
        <section className="space-y-4 rounded-xl border bg-card p-4 sm:p-5">
          <div><h2 className="font-display text-lg font-bold">Inspección por sector</h2><p className="text-sm text-muted-foreground">Completá sólo los sectores que revisaste. Podés dejar los demás vacíos.</p></div>
          <div className="space-y-2"><label htmlFor="nombre-mecanico" className="font-semibold">Tu nombre o identificación de trabajo</label><input id="nombre-mecanico" value={nombreMecanico} onChange={(e) => setNombreMecanico(e.target.value)} maxLength={100} required placeholder="Ej.: Cristian / Mecánico electricista" className="h-11 w-full rounded-md border bg-background px-3 text-sm" /></div>
          {sectores.map(([key, label]) => <div key={key} className="space-y-2 rounded-lg border p-3">
            <label htmlFor={`obs-${key}`} className="font-semibold">{label}</label>
            <Textarea id={`obs-${key}`} rows={2} placeholder={`Observaciones de ${label.toLowerCase()}…`} value={observaciones[key] ?? ""} onChange={(e) => setObservaciones((a) => ({ ...a, [key]: e.target.value }))} />
            <select aria-label={`Tipo de observación: ${label}`} value={niveles[key] ?? "requiere_reparacion"} onChange={(e) => setNiveles((a) => ({ ...a, [key]: e.target.value as Nivel }))} className="h-10 w-full rounded-md border bg-background px-3 text-sm">
              <option value="requiere_reparacion">Requiere reparación</option><option value="recomendacion">Recomendación</option><option value="informativo">Sólo informativo</option>
            </select>
          </div>)}
          <section className="space-y-3 rounded-xl border bg-card p-3"><div><h2 className="font-semibold">Checklist de revisiones generales</h2><p className="text-xs text-muted-foreground">Marcá el resultado de cada punto que revises. Los que dejes sin seleccionar no se registran.</p></div><div className="grid gap-2 sm:grid-cols-2">{checklistGeneral.map(([key, label]) => <label key={key} className="space-y-1 rounded-lg border p-2 text-sm"><span className="font-medium">{label}</span><select aria-label={label} value={checklist[key] ?? ""} onChange={(e) => setChecklist((actual) => { const next = { ...actual }; if (e.target.value) next[key] = e.target.value as EstadoChecklist; else delete next[key]; return next; })} className="h-10 w-full rounded-md border bg-background px-2 text-sm"><option value="">Sin revisar</option><option value="correcto">Correcto</option><option value="requiere_atencion">Requiere atención</option><option value="no_aplica">No aplica</option></select></label>)}</div></section>
          <div className="space-y-2"><label htmlFor="comentario-general" className="font-semibold">Observación general</label><Textarea id="comentario-general" rows={3} placeholder="Comentarios adicionales sobre el estado general del vehículo…" value={comentario} onChange={(e) => setComentario(e.target.value)} /></div>
          <div className="space-y-2"><label htmlFor="fotos-revision" className="flex items-center gap-2 font-semibold"><Camera className="size-4" />Fotos adicionales (opcional)</label><input id="fotos-revision" type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(e) => { actualizarFoto(e.target.files, "general"); e.currentTarget.value = ""; }} className="block w-full text-sm file:mr-3 file:rounded-lg file:border file:bg-muted file:px-3 file:py-2" /></div>
        </section>

        {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
        <div className="space-y-2"><Button className="h-12 w-full text-base" disabled={enviando} onClick={() => void enviar()}>{enviando ? <><LoaderCircle className="mr-2 size-4 animate-spin" />Enviando revisión…</> : <><ClipboardCheck className="mr-2 size-4" />Guardar y enviar</>}</Button><p className="text-center text-xs text-muted-foreground">Al enviar, la hoja se cierra definitivamente. Si necesitás otra inspección, el dueño deberá enviarte un enlace nuevo.</p></div>
        </>}
      </div>
    </main>
  );
}
