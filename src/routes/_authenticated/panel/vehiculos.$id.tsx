import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { QRCodeSVG } from "qrcode.react";
import { ArrowLeft, Camera, ClipboardList, ExternalLink, MessageCircle, Printer, Trash2, ImagePlus } from "lucide-react";
import { vehiculoQuery } from "@/lib/clientes";
import { miTallerQuery } from "@/lib/taller";
import { linkWhatsApp } from "@/lib/whatsapp";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/panel/vehiculos/$id")({
  head: () => ({ meta: [{ title: "Ficha del vehículo · R&M Motors" }] }),
  loader: async ({ context, params }) => {
    const v = await context.queryClient.ensureQueryData(vehiculoQuery(params.id));
    if (!v) throw notFound();
  },
  component: FichaVehiculo,
  errorComponent: ({ error }) => <p className="text-destructive">{error instanceof Error ? error.message : "Error al cargar"}</p>,
  notFoundComponent: () => (
    <div className="space-y-3"><p>No encontramos ese vehículo.</p><Link to="/panel/clientes" className="text-primary underline">Volver a Clientes y vehículos</Link></div>
  ),
});

const ESTADOS: Record<string, string> = { pendiente: "Pendiente", recibido: "Vehículo recibido", diagnostico: "En diagnóstico", esperando_autorizacion: "Esperando autorización", esperando_repuestos: "En espera de repuestos", reparacion: "En reparación", pruebas: "En pruebas", listo_para_retirar: "Listo para retirar", completado: "Trabajo completado", en_proceso: "En proceso", terminado: "Terminado", entregado: "Entregado", cancelado: "Cancelado", no_realizado: "No realizado" };
type DetectorQR = new (options: { formats: string[] }) => { detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]> };

function FichaVehiculo() {
  const { id } = Route.useParams();
  const { data: v } = useSuspenseQuery({ ...vehiculoQuery(id), refetchInterval: 15000 });
  const { data: taller } = useSuspenseQuery(miTallerQuery);
  const qc=useQueryClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db=supabase as any;
  const [codigoQrId,setCodigoQrId]=useState("");
  const [subiendoFoto,setSubiendoFoto]=useState(false);
  const [scanOpen,setScanOpen]=useState(false);
  const [scanError,setScanError]=useState("");
  const videoRef=useRef<HTMLVideoElement>(null);
  const qrAsignado=useQuery({queryKey:["qr-asignado-vehiculo",id,taller?.id],enabled:!!taller?.id,queryFn:async()=>{const {data,error}=await supabase.from("codigos_qr").select("id,codigo").eq("taller_id",taller!.id).eq("vehiculo_id",id).eq("estado","asignado").maybeSingle();if(error)throw error;return data;}});
  const fotoVehiculo=useQuery({queryKey:["foto-vehiculo",id,v?.foto_path],enabled:!!v?.foto_path,queryFn:async()=>{const {data,error}=await supabase.storage.from("vehicle-photos").createSignedUrl(v!.foto_path!,60*60);if(error)throw error;return data.signedUrl;}});
  async function actualizarFoto(file:File|null){
    if(!file)return;
    if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>5*1024*1024){toast.error("Elegí una imagen JPG, PNG o WebP de hasta 5 MB.");return;}
    setSubiendoFoto(true);
    try{
      const extension=file.type==="image/png"?"png":file.type==="image/webp"?"webp":"jpg";
      const ruta=`${taller!.id}/${id}/${Date.now()}.${extension}`;
      const {error:uploadError}=await supabase.storage.from("vehicle-photos").upload(ruta,file,{contentType:file.type,upsert:true});
      if(uploadError)throw uploadError;
      const {error:updateError}=await supabase.from("vehiculos").update({foto_path:ruta}).eq("id",id).eq("taller_id",taller!.id);
      if(updateError){await supabase.storage.from("vehicle-photos").remove([ruta]);throw updateError;}
      if(v?.foto_path && v.foto_path!==ruta) await supabase.storage.from("vehicle-photos").remove([v.foto_path]);
      await qc.invalidateQueries({queryKey:["vehiculo",id]});
      toast.success("Foto del vehículo actualizada.");
    }catch(error){toast.error(error instanceof Error?error.message:"No se pudo guardar la foto.");}
    finally{setSubiendoFoto(false);}
  }
  const historialTecnicoQuery = useQuery({
    queryKey: ["historial-tecnico-vehiculo", id, taller?.id],
    enabled: Boolean(taller?.id),
    refetchInterval: 15000,
    queryFn: async () => {
      if (!v) return { trabajos: [], items: [], diagnosticos: [], estadosOrden: [], garantias: [], estadosTrabajo: [] };
      const ordenIds = (v.ordenes ?? []).map((o) => o.id);
      const [trabajosRes, itemsRes, diagnosticosRes, estadosOrdenRes] = await Promise.all([
        ordenIds.length ? supabase.from("trabajos_orden").select("id,orden_id,descripcion_publica,descripcion,estado,created_at,updated_at").eq("taller_id", taller!.id).in("orden_id", ordenIds).order("created_at", { ascending: false }) : Promise.resolve({ data: [], error: null }),
        ordenIds.length ? supabase.from("orden_items").select("id,orden_id,tipo,descripcion,cantidad,precio_unitario,completado,created_at").eq("taller_id", taller!.id).in("orden_id", ordenIds).order("created_at", { ascending: false }) : Promise.resolve({ data: [], error: null }),
        supabase.from("diagnosticos").select("id,sistema,sintomas,diagnostico,recomendacion,estado,created_at,kilometraje").eq("taller_id", taller!.id).eq("vehiculo_id", id).order("created_at", { ascending: false }),
        ordenIds.length ? supabase.from("historial_estados_orden").select("id,orden_id,estado_anterior,estado_nuevo,ocurrido_en").eq("taller_id", taller!.id).in("orden_id", ordenIds).order("ocurrido_en", { ascending: false }) : Promise.resolve({ data: [], error: null }),
      ]);
      if (trabajosRes.error) throw trabajosRes.error;
      if (itemsRes.error) throw itemsRes.error;
      if (diagnosticosRes.error) throw diagnosticosRes.error;
      if (estadosOrdenRes.error) throw estadosOrdenRes.error;
      const trabajos = trabajosRes.data ?? [];
      const trabajoIds = trabajos.map((t) => t.id);
      const [garantiasRes, estadosTrabajoRes] = await Promise.all([
        trabajoIds.length ? supabase.from("certificados_garantia").select("id,trabajo_id,aplica,descripcion_publica,fecha_inicio,fecha_vencimiento,dias,condiciones,preset_nombre,emitido_en").eq("taller_id", taller!.id).in("trabajo_id", trabajoIds).order("emitido_en", { ascending: false }) : Promise.resolve({ data: [], error: null }),
        trabajoIds.length ? supabase.from("historial_estados_trabajo").select("id,trabajo_id,estado_anterior,estado_nuevo,ocurrido_en").eq("taller_id", taller!.id).in("trabajo_id", trabajoIds).order("ocurrido_en", { ascending: false }) : Promise.resolve({ data: [], error: null }),
      ]);
      if (garantiasRes.error) throw garantiasRes.error;
      if (estadosTrabajoRes.error) throw estadosTrabajoRes.error;
      return { trabajos, items: itemsRes.data ?? [], diagnosticos: diagnosticosRes.data ?? [], estadosOrden: estadosOrdenRes.data ?? [], garantias: garantiasRes.data ?? [], estadosTrabajo: estadosTrabajoRes.data ?? [] };
    },
  });
  const codigosDisponibles=useQuery({queryKey:["qr-disponibles",taller?.id],enabled:!!taller?.id,queryFn:async()=>{const {data,error}=await supabase.from("codigos_qr").select("id,codigo").eq("taller_id",taller!.id).eq("estado","disponible").order("created_at",{ascending:true});if(error)throw error;return data??[];}});
  const asignarQr=useMutation({mutationFn:async(codigoId:string)=>{if(!codigoId)throw new Error("Seleccioná o escaneá un código QR disponible.");const {error}=await supabase.rpc("asignar_codigo_qr",{_codigo_id:codigoId,_vehiculo_id:v!.id});if(error)throw error;},onSuccess:async()=>{await Promise.all([qc.invalidateQueries({queryKey:["vehiculo",id]}),qc.invalidateQueries({queryKey:["qr-asignado-vehiculo",id,taller?.id]}),qc.invalidateQueries({queryKey:["qr-disponibles",taller?.id]}),qc.invalidateQueries({queryKey:["inventario-qr",taller?.id]})]);setCodigoQrId("");toast.success("QR vinculado al vehículo y oblea actualizada.");},onError:e=>toast.error(e instanceof Error?e.message:"No se pudo asignar el QR.")});

  useEffect(()=>{
    if(!scanOpen)return;
    let detenido=false;let frame=0;let stream:MediaStream|null=null;const video=videoRef.current;
    const iniciar=async()=>{
      const Detector=(window as unknown as {BarcodeDetector?:DetectorQR}).BarcodeDetector;
      if(!Detector){setScanError("Este navegador no admite lectura QR por cámara. Podés seleccionar el código desde la lista.");return;}
      if(!navigator.mediaDevices?.getUserMedia){setScanError("No hay acceso a la cámara en este dispositivo.");return;}
      try{
        stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});
        if(detenido){stream.getTracks().forEach(t=>t.stop());return;}
        if(!video)throw new Error("No se pudo iniciar la cámara.");
        video.srcObject=stream;await video.play();const detector=new Detector({formats:["qr_code"]});
        const leer=async()=>{
          if(detenido)return;
          if(video.readyState>=HTMLMediaElement.HAVE_CURRENT_DATA){
            try{
              const detectados=await detector.detect(video);
              if(detectados.length){
                const raw=detectados[0]?.rawValue;if(!raw){frame=requestAnimationFrame(()=>void leer());return;}let token=raw;
                try{const parsed=new URL(raw);if(parsed.pathname.includes("/historial/"))token=parsed.pathname.split("/").filter(Boolean).at(-1)??raw;}catch{/* El QR puede contener el token directamente. */}
                const encontrado=(codigosDisponibles.data??[]).find(q=>q.codigo===token.trim());
                if(!encontrado){setScanError("Ese QR no está disponible en el inventario de este taller. Verificá que esté importado y sin asignar.");frame=requestAnimationFrame(()=>void leer());return;}
                detenido=true;setScanOpen(false);stream?.getTracks().forEach(t=>t.stop());asignarQr.mutate(encontrado.id);return;
              }
            }catch{setScanError("No se pudo leer el QR. Probá enfocar nuevamente.");}
          }
          frame=requestAnimationFrame(()=>void leer());
        };
        void leer();
      }catch(err){setScanError(err instanceof Error?err.message:"No se pudo acceder a la cámara.");}
    };
    void iniciar();
    return()=>{detenido=true;if(frame)cancelAnimationFrame(frame);stream?.getTracks().forEach(t=>t.stop());if(video)video.srcObject=null;};
  },[scanOpen,codigosDisponibles.data]);
  const borrarQr=useMutation({mutationFn:async()=>{const {error}=await db.rpc("desasignar_codigo_qr",{_vehiculo_id:v!.id});if(error)throw error;},onSuccess:async()=>{await Promise.all([qc.invalidateQueries({queryKey:["vehiculo",id]}),qc.invalidateQueries({queryKey:["qr-asignado-vehiculo",id,taller?.id]}),qc.invalidateQueries({queryKey:["qr-disponibles",taller?.id]}),qc.invalidateQueries({queryKey:["inventario-qr",taller?.id]})]);toast.success("QR desvinculado. La oblea quedó vacía y el código anterior fue desactivado.");},onError:e=>toast.error(e instanceof Error?e.message:"No se pudo borrar la vinculación QR.")});
  if (!v) return null;
  const tokenQr = qrAsignado.data?.codigo ?? null;
  const url = tokenQr ? `${typeof window !== "undefined" ? window.location.origin : ""}/historial/${tokenQr}` : "";
  const wa = linkWhatsApp(v.cliente?.telefono);
  const ordenes = [...(v.ordenes ?? [])].sort((a, b) => b.fecha_ingreso.localeCompare(a.fecha_ingreso));
  const dato = (l: string, val: string | number | null | undefined) => (
    <div className="min-w-0"><dt className="text-xs text-muted-foreground">{l}</dt><dd className="truncate font-medium">{val ?? "—"}</dd></div>
  );

  return (
    <div className="space-y-5">
      <Link to="/panel/clientes" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground no-print"><ArrowLeft className="size-4" /> Clientes y vehículos</Link>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-5 no-print">
          <section className="rounded-xl border bg-card p-5">
            {fotoVehiculo.data && <img src={fotoVehiculo.data} alt={`Foto de ${v.patente}`} className="mb-4 max-h-64 w-full rounded-xl border object-cover" />}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><span className="inline-block rounded-md border-2 border-foreground px-3 py-1 font-mono text-2xl font-bold tracking-widest">{v.patente}</span><label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium hover:bg-muted"><ImagePlus className="size-4"/>{subiendoFoto?"Guardando foto…":fotoVehiculo.data?"Cambiar foto":"Agregar foto"}<input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" className="sr-only" disabled={subiendoFoto} onChange={(e)=>{void actualizarFoto(e.target.files?.[0]??null);e.currentTarget.value="";}}/></label></div>
            <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
              {dato("Marca", v.marca)}{dato("Modelo", v.modelo)}{dato("Año", v.anio)}
              {dato("Kilometraje", v.km != null ? `${v.km.toLocaleString("es-AR")} km` : null)}{dato("Motor", v.motor)}{dato("Tipo", v.tipo)}{dato("Uso", v.uso)}{dato("Color", v.color)}{dato("Chasis / VIN", v.vin)}
            </dl>
          </section>
          {v.cliente && (
            <section className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border bg-card p-5">
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">Dueño</p>
                <p className="truncate font-semibold">{v.cliente.nombre}</p>
                <p className="truncate text-sm text-muted-foreground">{[v.cliente.telefono, v.cliente.dni_cuit].filter(Boolean).join(" · ")}</p>
                {v.cliente.notas && <p className="mt-1 text-sm">{v.cliente.notas}</p>}
              </div>
              {wa && <a href={wa} target="_blank" rel="noreferrer" className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-[#25D366] px-4 font-medium text-white"><MessageCircle className="size-5" /><span className="hidden sm:inline">WhatsApp</span></a>}
            </section>
          )}
          <section className="rounded-xl border bg-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-semibold">Documentación técnica</h2>
                <p className="mt-1 text-sm text-muted-foreground">Buscar manuales Toyota candidatos para este modelo y año.</p>
              </div>
              <Link to="/panel/herramientas-externas" className="inline-flex min-h-10 items-center rounded-lg border px-3 py-2 text-sm font-medium hover:bg-muted">
                Buscar en biblioteca
              </Link>
            </div>
          </section>
          <section className="rounded-xl border bg-card p-5">
            <h2 className="mb-3 flex items-center gap-2 font-semibold"><ClipboardList className="size-4" /> Historial del vehículo</h2>
            {ordenes.length === 0 ? (
              <p className="text-sm text-muted-foreground">Todavía no hay órdenes de trabajo para este vehículo.</p>
            ) : (
              <ul className="divide-y">
                {ordenes.map((o) => (
                  <li key={o.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 py-3">
                    <div className="min-w-0"><p className="font-medium">#{o.numero} · {new Date(o.fecha_ingreso).toLocaleDateString("es-AR")}</p><p className="truncate text-sm text-muted-foreground">{o.descripcion ?? "Sin descripción"}</p></div>
                    <span className="shrink-0 self-start rounded-full bg-accent px-2.5 py-0.5 text-xs font-medium text-accent-foreground">{ESTADOS[o.estado] ?? o.estado}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="space-y-4 rounded-xl border bg-card p-5">
            <div><h2 className="font-semibold">Historial técnico, trabajos y garantías</h2><p className="mt-1 text-xs text-muted-foreground">Registro de diagnósticos, reparaciones, repuestos, cambios de estado y garantías emitidas.</p></div>
            {historialTecnicoQuery.isPending ? <p className="text-sm text-muted-foreground">Cargando historial técnico…</p> : historialTecnicoQuery.error ? <p className="text-sm text-destructive">No se pudo cargar el historial: {historialTecnicoQuery.error instanceof Error ? historialTecnicoQuery.error.message : "Error desconocido"}</p> : <>
              <div className="space-y-2">
                <h3 className="text-sm font-semibold">Trabajos realizados</h3>
                {(historialTecnicoQuery.data.trabajos).length ? historialTecnicoQuery.data.trabajos.map((trabajo) => <article key={trabajo.id} className="rounded-lg border p-3"><div className="flex flex-wrap items-center justify-between gap-2"><p className="font-medium">{trabajo.descripcion_publica || trabajo.descripcion}</p><span className="rounded-full bg-accent px-2 py-1 text-xs text-accent-foreground">{ESTADOS[trabajo.estado] ?? trabajo.estado}</span></div><p className="mt-1 text-xs text-muted-foreground">OT #{v.ordenes?.find((o) => o.id === trabajo.orden_id)?.numero ?? "—"} · {new Date(trabajo.created_at).toLocaleString("es-AR")}</p></article>) : <p className="text-xs text-muted-foreground">Todavía no hay trabajos individuales registrados.</p>}
              </div>
              <div className="space-y-2">
                <h3 className="text-sm font-semibold">Diagnósticos</h3>
                {historialTecnicoQuery.data.diagnosticos.length ? historialTecnicoQuery.data.diagnosticos.map((d) => <article key={d.id} className="rounded-lg border p-3"><p className="font-medium">{d.sistema} · {d.estado}</p>{d.sintomas && <p className="mt-1 text-sm">{d.sintomas}</p>}{d.diagnostico && <p className="mt-1 text-sm"><b>Conclusión:</b> {d.diagnostico}</p>}{d.recomendacion && <p className="mt-1 text-sm"><b>Recomendación:</b> {d.recomendacion}</p>}<p className="mt-1 text-xs text-muted-foreground">{new Date(d.created_at).toLocaleString("es-AR")}{d.kilometraje != null ? " · " + d.kilometraje.toLocaleString("es-AR") + " km" : ""}</p></article>) : <p className="text-xs text-muted-foreground">No hay diagnósticos registrados.</p>}
              </div>
              <div className="space-y-2">
                <h3 className="text-sm font-semibold">Repuestos y materiales</h3>
                {historialTecnicoQuery.data.items.length ? <ul className="divide-y">{historialTecnicoQuery.data.items.map((item) => <li key={item.id} className="py-2 text-sm"><div className="flex justify-between gap-2"><span>{item.cantidad} × {item.descripcion}</span><span className="shrink-0 font-medium">{(Number(item.cantidad) * Number(item.precio_unitario)).toLocaleString("es-AR", { style: "currency", currency: "ARS" })}</span></div><p className="text-xs text-muted-foreground">OT #{v.ordenes?.find((o) => o.id === item.orden_id)?.numero ?? "—"} · {item.tipo} · {item.completado ? "Realizado" : "Pendiente"}</p></li>)}</ul> : <p className="text-xs text-muted-foreground">No hay repuestos o materiales registrados.</p>}
              </div>
              <div className="space-y-2">
                <h3 className="text-sm font-semibold">Garantías emitidas</h3>
                {historialTecnicoQuery.data.garantias.length ? historialTecnicoQuery.data.garantias.map((g) => <article key={g.id} className="rounded-lg border p-3"><p className="font-medium">{g.descripcion_publica || g.preset_nombre || "Garantía de reparación"}</p><p className="mt-1 text-xs text-muted-foreground">{g.aplica ? "Aplica garantía" : "Sin garantía"} · Inicio: {g.fecha_inicio} · Vencimiento: {g.fecha_vencimiento ?? "Sin fecha informada"}</p>{(()=>{const trabajo=historialTecnicoQuery.data.trabajos.find((t)=>t.id===g.trabajo_id);return trabajo?<p className="mt-1 text-xs font-medium text-primary">OT #{v.ordenes?.find((o)=>o.id===trabajo.orden_id)?.numero??"—"} · {ESTADOS[trabajo.estado]??trabajo.estado} · Actualizado: {new Date(trabajo.updated_at).toLocaleString("es-AR")}</p>:null;})()}{g.condiciones && <p className="mt-2 text-sm">{g.condiciones}</p>}</article>) : <p className="text-xs text-muted-foreground">No hay garantías emitidas para los trabajos registrados.</p>}
              </div>
              <div className="space-y-2">
                <h3 className="text-sm font-semibold">Cambios de estado</h3>
                {[...historialTecnicoQuery.data.estadosOrden.map((e) => ({ id: e.id, fecha: e.ocurrido_en, ordenId: e.orden_id, anterior: e.estado_anterior, nuevo: e.estado_nuevo, tipo: "Orden" })), ...historialTecnicoQuery.data.estadosTrabajo.map((e) => ({ id: e.id, fecha: e.ocurrido_en, ordenId: null, anterior: e.estado_anterior, nuevo: e.estado_nuevo, tipo: "Trabajo" }))].sort((a, b) => b.fecha.localeCompare(a.fecha)).map((e) => <p key={e.id} className="text-xs text-muted-foreground">{new Date(e.fecha).toLocaleString("es-AR")} · {e.tipo}: {ESTADOS[e.anterior ?? ""] ?? e.anterior ?? "Inicio"} → {ESTADOS[e.nuevo] ?? e.nuevo}</p>)}
              </div>
            </>}
          </section>
        </div>

        <aside className="space-y-3">
          <section className="no-print mx-auto w-full max-w-[340px] space-y-3 rounded-xl border bg-card p-4">
            <h2 className="font-semibold">Asignar / reemplazar QR</h2>
            <p className="text-xs text-muted-foreground">Elegí un código disponible del inventario para esta ficha. Si borrás la vinculación, el código anterior queda desactivado y el historial del vehículo se conserva.</p>
            {qrAsignado.error&&<p role="alert" className="rounded-md border border-destructive/40 p-2 text-xs text-destructive">No se pudo verificar la asignación del QR: {qrAsignado.error instanceof Error?qrAsignado.error.message:"Error desconocido"}</p>}{tokenQr&&<div className="rounded-md border bg-muted/40 p-2 text-xs"><p className="font-medium text-foreground">QR actualmente asignado</p><p className="mt-1 break-all font-mono text-muted-foreground">{tokenQr.slice(0,16)}…</p>{taller?.rol === "dueno" && <Button type="button" className="mt-2 w-full" size="sm" variant="destructive" disabled={borrarQr.isPending} onClick={()=>{if(window.confirm("¿Borrar la asignación del QR de este vehículo? El código quedará desactivado y el historial se conservará."))borrarQr.mutate();}}><Trash2 className="size-4"/> {borrarQr.isPending?"Borrando…":"Borrar QR"}</Button>}</div>}
            {!tokenQr&&<p className="text-xs text-muted-foreground">Este vehículo todavía no tiene un QR asignado.</p>}
            <select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={codigoQrId} onChange={e=>setCodigoQrId(e.target.value)}>
              <option value="">Seleccionar QR disponible…</option>
              {(codigosDisponibles.data??[]).map((q)=><option key={q.id} value={q.id}>{q.codigo.slice(0,12)}…</option>)}
            </select>
            <Button className="w-full" disabled={!codigoQrId||asignarQr.isPending} onClick={()=>asignarQr.mutate(codigoQrId)}>{asignarQr.isPending?"Asignando…":"Asignar este QR al vehículo"}</Button>
            {codigosDisponibles.data?.length===0&&<p className="text-xs text-muted-foreground">No hay códigos disponibles. <Link to="/panel/codigos-qr" className="text-primary underline">Generá un lote en Gestión de QR.</Link></p>}
          </section>
          <div className="oblea mx-auto w-[300px] rounded-2xl border-2 border-foreground bg-white p-5 text-center text-black">
            <div className="flex items-center justify-center gap-2">
              {taller?.logoUrl && <img src={taller.logoUrl} alt="" className="size-10 rounded-md object-cover" />}
              <p className="font-display text-lg font-bold leading-tight">{taller?.nombre}</p>
            </div>
            <div className="my-4 flex h-[220px] items-center justify-center rounded-lg border border-dashed border-neutral-300 bg-white">
              {qrAsignado.isLoading ? <span className="text-xs text-neutral-400">Consultando QR…</span> : tokenQr ? <QRCodeSVG value={url} size={200} level="M" marginSize={1}/> : null}
            </div>
            <p className="font-mono text-2xl font-bold tracking-widest">{v.patente}</p>
            <p className="mt-1 text-xs">{tokenQr ? "Escaneá para ver el historial de servicio" : "QR pendiente de asignación"}</p>
          </div>
          <div className="no-print mx-auto grid w-[300px] gap-2">
            <Button type="button" variant="outline" onClick={()=>{setScanError("");setScanOpen(true);}}><Camera className="size-4"/> Escanear QR con cámara y asignar</Button>
            {scanOpen&&<div className="space-y-2 rounded-lg border bg-card p-2"><video ref={videoRef} autoPlay muted playsInline className="max-h-64 w-full rounded-md bg-black object-contain"/><p className="text-center text-xs text-muted-foreground">Enfocá el QR preimpreso. Si está disponible, se asignará automáticamente a este vehículo.</p>{scanError&&<p role="alert" className="text-xs text-destructive">{scanError}</p>}<Button type="button" variant="ghost" size="sm" className="w-full" onClick={()=>setScanOpen(false)}>Cerrar cámara</Button></div>}
            {tokenQr&&<><Button size="lg" onClick={() => window.print()}><Printer className="size-4" /> Imprimir / Descargar Oblea QR</Button><Button variant="outline" asChild><a href={url} target="_blank" rel="noreferrer"><ExternalLink className="size-4" /> Ver portal público</a></Button><p className="text-center text-xs text-muted-foreground">Para descargarla, elegí “Guardar como PDF” al imprimir.</p></>}
            {!tokenQr&&<p className="text-center text-xs text-muted-foreground">La oblea quedará sin código hasta que asignes uno del inventario.</p>}
          </div>
        </aside>
      </div>
    </div>
  );
}
