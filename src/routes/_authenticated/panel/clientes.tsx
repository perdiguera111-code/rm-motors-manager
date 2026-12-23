import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { Car, MessageCircle, Plus, Search, Trash2, User, List, LayoutGrid } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { clientesSinAutoQuery, vehiculosQuery } from "@/lib/clientes";
import { miTallerQuery } from "@/lib/taller";
import { obtenerUrlsFotosVehiculos } from "@/lib/vehicle-photos";
import { linkWhatsApp, normalizarPatente } from "@/lib/whatsapp";
import { MARCAS_VEHICULOS, modelosDeMarca } from "@/lib/catalogo-vehiculos";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/panel/clientes")({
  head: () => ({ meta: [{ title: "Clientes y vehículos · R&M Motors" }] }),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(vehiculosQuery),
      context.queryClient.ensureQueryData(clientesSinAutoQuery),
    ]),
  component: ClientesPage,
  errorComponent: ({ error }) => <p className="text-destructive">{error instanceof Error ? error.message : "Error al cargar"}</p>,
  notFoundComponent: () => <p>No encontrado</p>,
});

function ClientesPage() {
  const { data: vehiculos } = useSuspenseQuery(vehiculosQuery);
  const { data: sinAuto } = useSuspenseQuery(clientesSinAutoQuery);
  const qc = useQueryClient();
  const rutasFotos = useMemo(() => [...new Set(vehiculos.map((v) => v.foto_path).filter((path): path is string => Boolean(path)))].sort(), [vehiculos]);
  const fotosVehiculos = useQuery({
    queryKey: ["vehicle-photo-urls", ...rutasFotos],
    enabled: rutasFotos.length > 0,
    staleTime: 50 * 60 * 1000,
    queryFn: () => obtenerUrlsFotosVehiculos(rutasFotos),
  });
  const eliminarVehiculo = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from("vehiculos").delete().eq("id", id); if (error) throw error; },
    onSuccess: async () => { await Promise.all([qc.invalidateQueries({ queryKey: vehiculosQuery.queryKey }), qc.invalidateQueries({ queryKey: clientesSinAutoQuery.queryKey })]); toast.success("Vehículo eliminado."); },
    onError: (error) => toast.error(error instanceof Error ? error.message : "No se pudo eliminar el vehículo. Puede tener historial vinculado."),
  });
  const eliminarCliente = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from("clientes").delete().eq("id", id); if (error) throw error; },
    onSuccess: async () => { await Promise.all([qc.invalidateQueries({ queryKey: clientesSinAutoQuery.queryKey }), qc.invalidateQueries({ queryKey: vehiculosQuery.queryKey })]); toast.success("Cliente eliminado."); },
    onError: (error) => toast.error(error instanceof Error ? error.message : "No se pudo eliminar el cliente. Puede tener registros vinculados."),
  });
  const [q, setQ] = useState("");
  const [abierto, setAbierto] = useState(false);
  const [vista, setVista] = useState<"lista" | "mosaico">("lista");
  const [usuarioId, setUsuarioId] = useState<string | null>(null);
  useEffect(() => { void supabase.auth.getUser().then(({ data }) => setUsuarioId(data.user?.id ?? null)); }, []);
  useEffect(() => { if (!usuarioId) return; const key = `rm-clientes-vista-v1-${usuarioId}`; const guardada = localStorage.getItem(key); if (guardada === "lista" || guardada === "mosaico") setVista(guardada); }, [usuarioId]);
  function cambiarVista(next: "lista" | "mosaico") { setVista(next); if (usuarioId) localStorage.setItem(`rm-clientes-vista-v1-${usuarioId}`, next); }

  const filtro = q.trim().toLowerCase();
  const filtroDig = filtro.replace(/\D/g, "");
  const filtroPat = normalizarPatente(q);
  const lista = useMemo(
    () =>
      vehiculos.filter((v) => {
        if (!filtro) return true;
        return (
          (filtroPat && v.patente.includes(filtroPat)) ||
          (v.marca ?? "").toLowerCase().includes(filtro) ||
          (v.modelo ?? "").toLowerCase().includes(filtro) ||
          (v.cliente?.nombre ?? "").toLowerCase().includes(filtro) ||
          (filtroDig.length >= 3 && (v.cliente?.dni_cuit ?? "").replace(/\D/g, "").includes(filtroDig)) ||
          (filtroDig.length >= 3 && (v.cliente?.telefono ?? "").replace(/\D/g, "").includes(filtroDig))
        );
      }),
    [vehiculos, filtro, filtroDig, filtroPat],
  );
  const clientesFiltrados = sinAuto.filter(
    (c) => !filtro || c.nombre.toLowerCase().includes(filtro) || (filtroDig.length >= 3 && ((c.telefono ?? "").replace(/\D/g, "").includes(filtroDig) || (c.dni_cuit ?? "").replace(/\D/g, "").includes(filtroDig))),
  );

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <h1 className="truncate font-display text-2xl font-bold">Clientes y vehículos</h1>
        <Button size="lg" onClick={() => setAbierto(true)} className="h-12 px-4 text-base">
          <Plus className="size-5" /> <span className="hidden sm:inline">Nuevo Ingreso / Cliente</span><span className="sm:hidden">Nuevo</span>
        </Button>
      </div>
      <div className="flex justify-end gap-2" role="group" aria-label="Modo de visualización"><Button size="sm" variant={vista === "lista" ? "default" : "outline"} onClick={() => cambiarVista("lista")}><List className="size-4" /> Lista</Button><Button size="sm" variant={vista === "mosaico" ? "default" : "outline"} onClick={() => cambiarVista("mosaico")}><LayoutGrid className="size-4" /> Cuadrícula</Button></div>
      <div className="relative">
        <Search className="absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Buscar por patente, nombre, DNI, celular, marca o modelo…"
          aria-label="Buscar"
          className="h-14 rounded-xl pl-12 text-base shadow-sm"
        />
      </div>

      {lista.length === 0 && clientesFiltrados.length === 0 ? (
        <div className="rounded-xl border border-dashed p-10 text-center text-muted-foreground">
          {vehiculos.length === 0 && sinAuto.length === 0 ? "Todavía no cargaste clientes. Tocá “Nuevo” para empezar." : "No hay resultados para tu búsqueda."}
        </div>
      ) : (
        <div className={vista === "lista" ? "space-y-2" : "grid gap-3 sm:grid-cols-2 lg:grid-cols-3"}>
          {lista.map((v) => {
            const wa = linkWhatsApp(v.cliente?.telefono, `Hola ${v.cliente?.nombre ?? ""}, te escribimos del taller por tu ${v.marca ?? "auto"} ${v.patente}.`);
            return (
              <div key={v.id} className={vista === "lista" ? "relative flex items-center justify-between gap-3 rounded-xl border bg-card p-3 shadow-xs transition-shadow hover:shadow-md" : "relative overflow-hidden rounded-xl border bg-card shadow-xs transition-shadow hover:shadow-md"}>
                <Link to="/panel/vehiculos/$id" params={{ id: v.id }} className="absolute inset-0 rounded-xl" aria-label={`Ver ficha de ${v.patente}`} />
                {vista === "mosaico" && <div className="relative h-40 w-full overflow-hidden bg-muted">
                  {v.foto_path && fotosVehiculos.data?.[v.foto_path]
                    ? <img src={fotosVehiculos.data[v.foto_path]} alt={`Foto de ${v.marca ?? "vehículo"} ${v.modelo ?? ""} · ${v.patente}`} className="h-full w-full object-cover" loading="lazy" />
                    : <div className="grid h-full w-full place-items-center text-muted-foreground"><Car className="size-14 opacity-40" /><span className="sr-only">Vehículo sin foto</span></div>}
                </div>}
                <div className={vista === "lista" ? "grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3" : "relative z-10 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 p-4"}>
                  <div className="min-w-0">
                    <span className="inline-block rounded-md border-2 border-foreground bg-background px-2 py-0.5 font-mono text-lg font-bold tracking-widest">{v.patente}</span>
                    <p className="mt-2 truncate font-medium">{[v.marca, v.modelo, v.anio].filter(Boolean).join(" ") || "Sin datos del modelo"}</p>
                    <p className="flex items-center gap-1 truncate text-sm text-muted-foreground"><User className="size-3.5 shrink-0" />{v.cliente?.nombre ?? "Sin dueño"}</p>{v.cliente?.dni_cuit && <p className="text-xs text-muted-foreground">DNI: {v.cliente.dni_cuit}</p>}{v.cliente?.telefono && <p className="text-xs text-muted-foreground">{v.cliente.telefono}</p>}
                  </div>
                  <div className="relative z-10 flex shrink-0 flex-col gap-2">
                    {wa && <a href={wa} target="_blank" rel="noreferrer" className="grid size-11 place-items-center rounded-full bg-[#25D366] text-white" aria-label={`WhatsApp a ${v.cliente?.nombre}`}><MessageCircle className="size-5" /></a>}
                    <Button type="button" size="icon" variant="ghost" aria-label={`Eliminar vehículo ${v.patente}`} disabled={eliminarVehiculo.isPending} onClick={() => { if (window.confirm(`¿Seguro que deseas eliminar el vehículo ${v.patente}? Si tiene órdenes o historial, se conservará y la base impedirá borrarlo.`)) eliminarVehiculo.mutate(v.id); }}><Trash2 className="size-4 text-destructive"/></Button>
                  </div>
                </div>
              </div>
            );
          })}
          {clientesFiltrados.map((c) => {
            const wa = linkWhatsApp(c.telefono);
            return (
              <div key={c.id} className={vista === "lista" ? "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-dashed bg-card p-3" : "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-dashed bg-card p-4"}>
                <div className="min-w-0">
                  <p className="truncate font-medium">{c.nombre}</p>
                  <p className="text-sm text-muted-foreground">Cliente sin vehículo{c.dni_cuit ? ` · DNI ${c.dni_cuit}` : ""}{c.telefono ? ` · ${c.telefono}` : ""}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {wa && <a href={wa} target="_blank" rel="noreferrer" className="grid size-11 place-items-center rounded-full bg-[#25D366] text-white" aria-label={`WhatsApp a ${c.nombre}`}><MessageCircle className="size-5" /></a>}
                  <Button type="button" size="icon" variant="ghost" aria-label={`Eliminar cliente ${c.nombre}`} disabled={eliminarCliente.isPending} onClick={() => { if (window.confirm(`¿Seguro que deseas eliminar al cliente ${c.nombre}? Si tiene órdenes u otros registros vinculados, no se borrará.`)) eliminarCliente.mutate(c.id); }}><Trash2 className="size-4 text-destructive"/></Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
      <NuevoIngreso abierto={abierto} onClose={() => setAbierto(false)} vehiculosExistentes={vehiculos} />
    </div>
  );
}

type AutoForm = { patente: string; marca: string; modelo: string; anio: string; km: string; vin: string; motor: string; tipo: string; uso: string; foto: File | null };
const autoVacio = (): AutoForm => ({ patente: "", marca: "", modelo: "", anio: "", km: "", vin: "", motor: "", tipo: "", uso: "", foto: null });
type OCRApi = { recognize: (image: File, languages: string) => Promise<{ data: { text: string } }> };

function claveMarca(valor: string): string {
  return valor.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es").replace(/[^a-z0-9]/g, "");
}

function NuevoIngreso({ abierto, onClose, vehiculosExistentes }: { abierto: boolean; onClose: () => void; vehiculosExistentes: Array<{ marca: string | null; modelo: string | null }> }) {
  const qc = useQueryClient();
  const { data: taller } = useSuspenseQuery(miTallerQuery);
  const [cli, setCli] = useState({ nombre: "", telefono: "", dni_cuit: "", notas: "" });
  const [autos, setAutos] = useState<AutoForm[]>([autoVacio()]);
  const [leyendoCedula, setLeyendoCedula] = useState(false);
  const entradaCedulaRefs = useRef<Record<number, HTMLInputElement | null>>({});
  const marcasSugeridas = useMemo(() => [...new Set([
    ...MARCAS_VEHICULOS,
    ...vehiculosExistentes.map((v) => v.marca?.trim()).filter((marca): marca is string => Boolean(marca)),
  ])].sort((a, b) => a.localeCompare(b, "es")), [vehiculosExistentes]);
  const modelosGuardados = useMemo(() => {
    const resultado = new Map<string, Set<string>>();
    for (const vehiculo of vehiculosExistentes) {
      if (!vehiculo.marca || !vehiculo.modelo?.trim()) continue;
      const clave = claveMarca(vehiculo.marca);
      const modelos = resultado.get(clave) ?? new Set<string>();
      modelos.add(vehiculo.modelo.trim());
      resultado.set(clave, modelos);
    }
    return resultado;
  }, [vehiculosExistentes]);
  const opcionesModelo = (marca: string) => [...new Set([
    ...modelosDeMarca(marca),
    ...(modelosGuardados.get(claveMarca(marca)) ?? []),
  ])].sort((a, b) => a.localeCompare(b, "es"));

  async function escanearCedula(files: FileList | null, indice: number) {
    const imagenes = Array.from(files ?? []);
    if (!imagenes.length) return;
    if (imagenes.some((file) => !file.type.startsWith("image/") || file.size > 12 * 1024 * 1024)) {
      toast.error("Elegí imágenes de hasta 12 MB cada una.");
      return;
    }
    setLeyendoCedula(true);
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
      const lecturas = await Promise.all(imagenes.map((file) => win.Tesseract!.recognize(file, "spa+eng")));
      const texto = lecturas.map((lectura) => lectura.data.text).join("\n");
      const lineas = texto.split(/\r?\n/).map((linea) => linea.trim()).filter(Boolean);
      const extraer = (etiqueta: RegExp) => {
        const indiceLinea = lineas.findIndex((linea) => etiqueta.test(linea));
        if (indiceLinea < 0) return "";
        const lineaActual = lineas[indiceLinea];
        if (!lineaActual) return "";
        const mismaLinea = lineaActual.replace(etiqueta, "").replace(/^[:\s.-]+/, "").trim();
        if (mismaLinea) return mismaLinea;
        const siguiente = lineas[indiceLinea + 1] ?? "";
        return /^(MARCA|MODELO|MOTOR|CHASIS|CHASSIS|VIN|TIPO|USO|DOMINIO|PATENTE)\b/i.test(siguiente) ? "" : siguiente;
      };
      const dominio = texto.match(/(?:DOMINIO|PATENTE)\s*[:-]?\s*([A-Z]{2,3}\s?\d{3}\s?[A-Z]{0,2})/i)?.[1] ?? "";
      const anio = texto.match(/(?:AÑO|ANO)(?:\s+MODELO)?\s*[:-]?\s*((?:19|20)\d{2})/i)?.[1] ?? "";
      const valores = {
        patente: dominio.replace(/\s/g, ""),
        marca: extraer(/MARCA\s*[:-]?/i),
        modelo: extraer(/MODELO\s*[:-]?/i),
        anio,
        motor: extraer(/MOTOR\s*[:-]?/i),
        vin: extraer(/CHASIS|CHASSIS|VIN/i),
        tipo: extraer(/TIPO\s*[:-]?/i),
        uso: extraer(/USO\s*[:-]?/i),
      };
      setAutos((actuales) => actuales.map((auto, i) => i !== indice ? auto : ({
        ...auto,
        ...(valores.patente ? { patente: normalizarPatente(valores.patente) } : {}),
        ...(valores.marca ? { marca: valores.marca.trim() } : {}),
        ...(valores.modelo ? { modelo: valores.modelo.trim() } : {}),
        ...(valores.anio ? { anio: valores.anio } : {}),
        ...(valores.motor ? { motor: valores.motor.trim() } : {}),
        ...(valores.vin ? { vin: valores.vin.trim().toUpperCase() } : {}),
        ...(valores.tipo ? { tipo: valores.tipo.trim() } : {}),
        ...(valores.uso ? { uso: valores.uso.trim() } : {}),
      })));
      const reconocidos = Object.values(valores).filter((value) => value.trim()).length;
      if (reconocidos) toast.success("Datos leídos. Revisalos y corregí cualquier error antes de guardar.");
      else toast.warning("No se reconocieron datos claros. Probá con mejor luz o cargalos manualmente.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo leer la cédula.");
    } finally {
      setLeyendoCedula(false);
      if (entradaCedulaRefs.current[indice]) entradaCedulaRefs.current[indice]!.value = "";
    }
  }

  const guardar = useMutation({
    mutationFn: async () => {
      const { data: c, error } = await supabase
        .from("clientes")
        .insert({ nombre: cli.nombre.trim(), telefono: cli.telefono.trim() || null, dni_cuit: cli.dni_cuit.trim() || null, notas: cli.notas.trim() || null })
        .select("id")
        .single();
      if (error) throw error;
      const filas = autos
        .filter((a) => normalizarPatente(a.patente))
        .map((a) => ({
          cliente_id: c.id,
          patente: normalizarPatente(a.patente),
          marca: a.marca.trim() || null,
          modelo: a.modelo.trim() || null,
          anio: a.anio ? Number(a.anio) : null,
          km: a.km ? Number(a.km) : null,
          vin: a.vin.trim().toUpperCase() || null,
          motor: a.motor.trim() || null,
          tipo: a.tipo.trim() || null,
          uso: a.uso.trim() || null,
        }));
      if (filas.length) {
        const { data: insertados, error: e2 } = await supabase.from("vehiculos").insert(filas).select("id");
        if (e2) throw new Error(e2.code === "23505" ? "Esa patente ya está cargada en tu taller (el cliente se guardó igual)." : e2.message);
        for (const [index, vehiculo] of (insertados ?? []).entries()) {
          const foto = autos.filter((a) => normalizarPatente(a.patente))[index]?.foto;
          if (!foto) continue;
          const extension = foto.type === "image/png" ? "png" : foto.type === "image/webp" ? "webp" : "jpg";
          const ruta = `${taller!.id}/${vehiculo.id}/${Date.now()}.${extension}`;
          const { error: uploadError } = await supabase.storage.from("vehicle-photos").upload(ruta, foto, { contentType: foto.type, upsert: true });
          if (uploadError) throw uploadError;
          const { error: updateError } = await supabase.from("vehiculos").update({ foto_path: ruta }).eq("id", vehiculo.id).eq("taller_id", taller!.id);
          if (updateError) throw updateError;
        }
      }
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["vehiculos"] });
      qc.invalidateQueries({ queryKey: ["clientes-sin-auto"] });
    },
    onSuccess: () => {
      toast.success("Cliente guardado");
      setCli({ nombre: "", telefono: "", dni_cuit: "", notas: "" });
      setAutos([autoVacio()]);
      onClose();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo guardar"),
  });

  const setAuto = (i: number, k: Exclude<keyof AutoForm, "foto">, v: string) => setAutos((as) => as.map((a, j) => (j === i ? { ...a, [k]: v } : a)));
  const setFotoAuto = (i: number, foto: File | null) => setAutos((as) => as.map((a, j) => (j === i ? { ...a, foto } : a)));
  const waOk = !cli.telefono || linkWhatsApp(cli.telefono);

  return (
    <Dialog open={abierto} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>Nuevo ingreso / cliente</DialogTitle></DialogHeader>
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            guardar.mutate();
          }}
        >
          <datalist id="rm-marcas-vehiculos">{marcasSugeridas.map((marca) => <option key={marca} value={marca} />)}</datalist>
          <fieldset className="grid gap-3 sm:grid-cols-2">
            <legend className="mb-2 flex items-center gap-2 font-semibold"><User className="size-4" /> Cliente</legend>
            <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="c-nombre">Nombre *</Label><Input id="c-nombre" required value={cli.nombre} onChange={(e) => setCli({ ...cli, nombre: e.target.value })} /></div>
            <div className="space-y-1.5">
              <Label htmlFor="c-tel">Teléfono (WhatsApp)</Label>
              <Input id="c-tel" type="tel" inputMode="tel" placeholder="11 2345-6789" value={cli.telefono} onChange={(e) => setCli({ ...cli, telefono: e.target.value })} />
              {!waOk && <p className="text-xs text-destructive">Poné código de área + número, sin 0 ni 15 (ej: 11 2345-6789).</p>}
            </div>
            <div className="space-y-1.5"><Label htmlFor="c-dni">DNI / CUIT</Label><Input id="c-dni" value={cli.dni_cuit} onChange={(e) => setCli({ ...cli, dni_cuit: e.target.value })} /></div>
            <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="c-notas">Notas</Label><Textarea id="c-notas" rows={2} value={cli.notas} onChange={(e) => setCli({ ...cli, notas: e.target.value })} /></div>
          </fieldset>

          {autos.map((a, i) => (
            <fieldset key={i} className="grid gap-3 rounded-xl border p-4 sm:grid-cols-3">
              <legend className="flex items-center gap-2 px-1 font-semibold"><Car className="size-4" /> Vehículo {autos.length > 1 ? i + 1 : ""}</legend>
              <div className="space-y-1.5"><Label htmlFor={`patente-${i}`}>Patente</Label><Input id={`patente-${i}`} className="font-mono uppercase tracking-widest" placeholder="AB123CD" value={a.patente} onChange={(e) => setAuto(i, "patente", normalizarPatente(e.target.value))} /></div>
              <div className="space-y-1.5"><Label htmlFor={`marca-${i}`}>Marca</Label><Input id={`marca-${i}`} list="rm-marcas-vehiculos" autoComplete="off" placeholder="Buscá o escribí una marca" value={a.marca} onChange={(e) => { setAuto(i, "marca", e.target.value); }} /><p className="text-xs text-muted-foreground">Podés elegir una sugerencia o cargar una marca nueva.</p></div>
              <div className="space-y-1.5"><Label htmlFor={`modelo-${i}`}>Modelo</Label><Input id={`modelo-${i}`} list={`rm-modelos-${i}`} autoComplete="off" placeholder={a.marca.trim() ? "Buscá o escribí un modelo" : "Primero indicá la marca"} value={a.modelo} onChange={(e) => setAuto(i, "modelo", e.target.value)} /><datalist id={`rm-modelos-${i}`}>{opcionesModelo(a.marca).map((modelo) => <option key={modelo} value={modelo} />)}</datalist><p className="text-xs text-muted-foreground">Los modelos guardados en este taller también aparecen como sugerencias. Podés escribir uno nuevo.</p></div>
              <div className="space-y-1.5"><Label htmlFor={`anio-${i}`}>Año</Label><Input id={`anio-${i}`} type="number" inputMode="numeric" min={1900} max={2100} value={a.anio} onChange={(e) => setAuto(i, "anio", e.target.value)} /></div>
              <div className="space-y-1.5"><Label htmlFor={`km-${i}`}>Kilometraje actual</Label><Input id={`km-${i}`} type="number" inputMode="numeric" min={0} value={a.km} onChange={(e) => setAuto(i, "km", e.target.value)} /></div>
              <div className="space-y-1.5"><Label htmlFor={`vin-${i}`}>N° Chasis / VIN</Label><Input id={`vin-${i}`} placeholder="Opcional" value={a.vin} onChange={(e) => setAuto(i, "vin", e.target.value)} /></div>
              <div className="space-y-1.5"><Label htmlFor={`motor-${i}`}>Motor</Label><Input id={`motor-${i}`} value={a.motor} onChange={(e) => setAuto(i, "motor", e.target.value)} placeholder="Número / código de motor"/></div>
              <div className="space-y-1.5"><Label htmlFor={`tipo-${i}`}>Tipo</Label><Input id={`tipo-${i}`} value={a.tipo} onChange={(e) => setAuto(i, "tipo", e.target.value)} placeholder="Sedán, utilitario…"/></div>
              <div className="space-y-1.5"><Label htmlFor={`uso-${i}`}>Uso</Label><Input id={`uso-${i}`} value={a.uso} onChange={(e) => setAuto(i, "uso", e.target.value)} placeholder="Particular, comercial…"/></div>
              <div className="space-y-1.5 sm:col-span-3"><Label>Escaneo opcional de cédula</Label><div className="flex flex-wrap items-center gap-2"><Button type="button" variant="outline" disabled={leyendoCedula} onClick={() => { entradaCedulaRefs.current[i]?.click(); }}>{leyendoCedula ? "Leyendo cédula…" : "Escanear cédula"}</Button><span className="text-xs text-muted-foreground">Acepta foto de una o ambas caras, y capturas de cédula digital. No se guarda la imagen.</span></div><input ref={(element) => { entradaCedulaRefs.current[i] = element; }} type="file" accept="image/*" multiple capture="environment" className="sr-only" onChange={(e) => void escanearCedula(e.target.files, i)} /></div>
              <div className="space-y-1.5 sm:col-span-3"><Label htmlFor={`foto-auto-${i}`}>Foto del vehículo (opcional)</Label><Input id={`foto-auto-${i}`} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" onChange={(e) => setFotoAuto(i, e.target.files?.[0] ?? null)} /><p className="text-xs text-muted-foreground">Podés sacar una foto ahora o elegir una imagen. Hasta 5 MB.</p>{a.foto && <img src={URL.createObjectURL(a.foto)} alt="Vista previa del vehículo" className="h-28 w-44 rounded-lg border object-cover" />}</div>
              {autos.length > 1 && (
                <Button type="button" variant="ghost" size="sm" className="justify-self-start text-destructive sm:col-span-3" onClick={() => { if (window.confirm("¿Seguro que deseas quitar este vehículo del nuevo ingreso?")) setAutos((as) => as.filter((_, j) => j !== i)); }}>
                  <Trash2 className="size-4" /> Quitar vehículo
                </Button>
              )}
            </fieldset>
          ))}
          <Button type="button" variant="outline" className="w-full" onClick={() => setAutos((as) => [...as, autoVacio()])}><Plus className="size-4" /> Agregar otro vehículo</Button>
          <Button type="submit" size="lg" className="h-12 w-full text-base" disabled={guardar.isPending || !cli.nombre.trim()}>
            {guardar.isPending ? "Guardando…" : "Guardar"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
