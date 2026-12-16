import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { QrCode, Plus, Printer, Link2, Unlink, Ban, Upload, LoaderCircle, Camera } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { miTallerQuery } from "@/lib/taller";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route=createFileRoute("/_authenticated/panel/codigos-qr")({
 head:()=>({meta:[{title:"Gestión de códigos QR · R&M Motors"}]}),
 loader:({context})=>context.queryClient.ensureQueryData(miTallerQuery),
 component:CodigosQRPage,
  errorComponent: ({ error, reset }) => (
    <div className="mx-auto max-w-xl space-y-3 rounded-xl border border-destructive/40 bg-card p-6">
      <h1 className="font-display text-xl font-bold">No se pudo cargar esta sección</h1>
      <p className="text-sm text-muted-foreground">{error instanceof Error ? error.message : String(error)}</p>
      <Button type="button" onClick={reset}>Reintentar</Button>
    </div>
  ),
});
type Codigo={id:string;codigo:string;estado:"disponible"|"asignado"|"desactivado";vehiculo_id:string|null;created_at:string};
type DetectorQR = new (options:{formats:string[]})=>{detect:(source:HTMLVideoElement)=>Promise<{rawValue:string}[]>};
function CodigosQRPage(){
 const {data:taller}=useSuspenseQuery(miTallerQuery);const qc=useQueryClient();
 // eslint-disable-next-line @typescript-eslint/no-explicit-any
 const db=supabase as any;
 const [cantidad,setCantidad]=useState("12");const [importar,setImportar]=useState("");const [asignaciones,setAsignaciones]=useState<Record<string,string>>({});const [reemplazos,setReemplazos]=useState<Record<string,string>>({});const [modoImpresion,setModoImpresion]=useState(false);const [scanOpen,setScanOpen]=useState(false);const [scanError,setScanError]=useState("");const videoRef=useRef<HTMLVideoElement>(null);
 const codigos=useQuery({queryKey:["inventario-qr",taller?.id],enabled:!!taller?.id,queryFn:async()=>{const {data,error}=await supabase.from("codigos_qr").select("*").eq("taller_id",taller!.id).order("created_at",{ascending:false});if(error)throw error;return data as Codigo[]}});
 const vehiculos=useQuery({queryKey:["vehiculos-qr",taller?.id],enabled:!!taller?.id,queryFn:async()=>{const {data,error}=await supabase.from("vehiculos").select("id,patente,marca,modelo").eq("taller_id",taller!.id).order("patente");if(error)throw error;return data??[]}});
 const refrescar=async()=>{await Promise.all([qc.invalidateQueries({queryKey:["inventario-qr",taller?.id],refetchType:"all"}),qc.invalidateQueries({queryKey:["vehiculos-qr",taller?.id],refetchType:"all"}),qc.invalidateQueries({queryKey:["vehiculos"]}),qc.invalidateQueries({queryKey:["vehiculo"]})]);await Promise.all([codigos.refetch(),vehiculos.refetch()]);};
 useEffect(()=>{if(!modoImpresion)return undefined;const timer=window.setTimeout(()=>{window.print();setModoImpresion(false);},250);return()=>window.clearTimeout(timer);},[modoImpresion]);
 useEffect(()=>{
  if(!scanOpen)return undefined;
  let detenido=false;let frame=0;let stream:MediaStream|null=null;
  const video=videoRef.current;
  const iniciar=async():Promise<void>=>{
   const Detector=(window as unknown as {BarcodeDetector?:DetectorQR}).BarcodeDetector;
   if(!Detector){setScanError("Este navegador no admite lectura QR por cámara. Podés pegar o importar los códigos manualmente.");return;}
   if(!navigator.mediaDevices?.getUserMedia){setScanError("No hay acceso a la cámara en este dispositivo.");return;}
   try{
    stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});
    if(detenido){stream.getTracks().forEach(track=>track.stop());return;}
    if(!video)throw new Error("No se pudo iniciar la vista de cámara.");
    video.srcObject=stream;await video.play();
    const detector=new Detector({formats:["qr_code"]});
    const leer=async()=>{
     if(detenido)return;
     if(video.readyState>=HTMLMediaElement.HAVE_CURRENT_DATA){
      try{
       const codigosDetectados=await detector.detect(video);
       if(codigosDetectados.length){
        const raw=codigosDetectados[0]?.rawValue;if(!raw){frame=requestAnimationFrame(()=>void leer());return;}
        let token=raw;
        try{const parsed=new URL(raw);if(parsed.pathname.includes("/historial/")){const partes=parsed.pathname.split("/").filter(Boolean);token=partes.at(-1)??raw;}}catch{/* El QR contiene un token directo. */}
        setImportar(actual=>[actual.trim(),token.trim()].filter(Boolean).join("\n"));
        setScanOpen(false);return;
       }
      }catch{setScanError("No se pudo leer el QR. Probá acercar o enfocar nuevamente.");}
     }
     frame=requestAnimationFrame(()=>void leer());
    };
    void leer();
   }catch(err){setScanError(err instanceof Error?err.message:"No se pudo acceder a la cámara.");}
  };
  void iniciar();
  return()=>{detenido=true;if(frame)cancelAnimationFrame(frame);stream?.getTracks().forEach(track=>track.stop());if(video)video.srcObject=null;};
 },[scanOpen]);
 const generar=useMutation({mutationFn:async()=>{const n=Number(cantidad);if(!Number.isInteger(n)||n<1||n>1000)throw new Error("Elegí una cantidad entre 1 y 1000.");const rows=Array.from({length:n},()=>({taller_id:taller!.id,codigo:crypto.randomUUID().replace(/-/g,""),estado:"disponible"}));const {error}=await supabase.from("codigos_qr").insert(rows);if(error)throw error;},onSuccess:async()=>{await refrescar();toast.success("Códigos QR generados y agregados al inventario.");},onError:e=>toast.error(e instanceof Error?e.message:"No se pudieron generar los QR")});
 const importarCodigos=useMutation({mutationFn:async()=>{const tokens=[...new Set(importar.split(/[\s,;]+/).map(x=>x.trim()).filter(Boolean))];if(!tokens.length)throw new Error("Pegá uno o más identificadores QR.");if(tokens.some(t=>t.length<16))throw new Error("Cada token debe tener al menos 16 caracteres.");const rows=tokens.map(token=>({taller_id:taller!.id,codigo:token,estado:"disponible"}));const {error}=await supabase.from("codigos_qr").insert(rows);if(error)throw error;return tokens.length;},onSuccess:async(n)=>{setImportar("");await refrescar();toast.success(n+" códigos importados.");},onError:e=>toast.error(e instanceof Error?e.message:"No se pudieron importar los códigos")});
 const asignar=useMutation({mutationFn:async({codigo,vehiculoId}:{codigo:Codigo;vehiculoId:string})=>{if(!vehiculoId)throw new Error("Seleccioná un vehículo.");const {data,error}=await supabase.rpc("asignar_codigo_qr",{_codigo_id:codigo.id,_vehiculo_id:vehiculoId});if(error)throw error;if(data!==true)throw new Error("La base de datos no confirmó la asignación del QR.");},onSuccess:async(_data,variables)=>{setAsignaciones(actual=>{const next={...actual};delete next[variables.codigo.id];return next;});qc.setQueryData<Codigo[]>(["inventario-qr",taller?.id],current=>(current??[]).map(item=>item.id===variables.codigo.id?{...item,estado:"asignado",vehiculo_id:variables.vehiculoId}:item));await refrescar();toast.success("QR asignado y pantalla actualizada.");window.location.reload();},onError:e=>toast.error(e instanceof Error?e.message:"No se pudo asignar")});
 const desvincular=useMutation({mutationFn:async(c:Codigo)=>{const {data,error}=await db.rpc("desvincular_codigo_qr",{_codigo_id:c.id});if(error)throw error;if(data!==true)throw new Error("No se pudo desvincular el QR.");},onSuccess:async()=>{await refrescar();toast.success("QR desvinculado y devuelto al inventario.");},onError:e=>toast.error(e instanceof Error?e.message:"No se pudo desvincular")});
  const desactivar=useMutation({mutationFn:async(c:Codigo)=>{if(c.estado==="asignado"){const {data,error}=await db.rpc("desactivar_codigo_qr",{_codigo_id:c.id});if(error)throw error;if(data!==true)throw new Error("No se pudo revocar el QR.");}else{const {error}=await supabase.from("codigos_qr").update({estado:"desactivado"}).eq("id",c.id).eq("taller_id",taller!.id);if(error)throw error;}},onSuccess:async()=>{await refrescar();toast.success("Código QR desactivado y asociación revocada.");},onError:e=>toast.error(e instanceof Error?e.message:"No se pudo desactivar")});
 const rows=codigos.data??[];const disponibles=rows.filter(x=>x.estado==="disponible").length;const asignados=rows.filter(x=>x.estado==="asignado").length;const url=(token:string)=>(typeof window!=="undefined"?window.location.origin:"")+"/historial/"+token;
 return <div className="space-y-5">
  <header><h1 className="font-display text-2xl font-bold">Gestión de códigos QR</h1><p className="text-sm text-muted-foreground">Generá lotes, imprimí obleas, importá códigos preimpresos y asigná cada QR cuando ingrese el vehículo.</p></header>
  <div className="grid gap-3 sm:grid-cols-3"><div className="rounded-xl border p-4"><p className="text-sm text-muted-foreground">Total de códigos</p><p className="text-2xl font-bold">{rows.length}</p></div><div className="rounded-xl border p-4"><p className="text-sm text-muted-foreground">Disponibles</p><p className="text-2xl font-bold">{disponibles}</p></div><div className="rounded-xl border p-4"><p className="text-sm text-muted-foreground">Asignados</p><p className="text-2xl font-bold">{asignados}</p></div></div>
  <div className="grid gap-4 lg:grid-cols-2">
   <section className="space-y-3 rounded-xl border bg-card p-4"><h2 className="flex items-center gap-2 font-semibold"><QrCode className="size-5"/> Generar nuevos códigos</h2><p className="text-sm text-muted-foreground">Se crean tokens únicos sin vehículo asociado. Podés imprimirlos ahora y asignarlos más adelante.</p><div className="flex gap-2"><Input type="number" min="1" max="1000" value={cantidad} onChange={e=>setCantidad(e.target.value)}/><Button disabled={generar.isPending} onClick={()=>generar.mutate()}><Plus className="size-4"/> Generar lote</Button></div><p className="text-xs text-muted-foreground">Máximo 1000 por lote. Podés imprimir todos los QR activos o guardarlos como PDF desde la ventana de impresión.</p></section>
   <section className="space-y-3 rounded-xl border bg-card p-4"><h2 className="flex items-center gap-2 font-semibold"><Upload className="size-5"/> Importar códigos existentes</h2><p className="text-sm text-muted-foreground">Pegá los identificadores de tus QR preimpresos o leelos con la cámara. Separalos por salto de línea, coma o espacio.</p><Button type="button" variant="outline" onClick={()=>{setScanError("");setScanOpen(true);}}><Camera className="size-4"/> Escanear QR con cámara</Button>{scanOpen&&<div className="space-y-2 rounded-lg border p-2"><video ref={videoRef} autoPlay muted playsInline className="max-h-64 w-full rounded-md bg-black object-contain"/>{scanError&&<p role="alert" className="text-xs text-destructive">{scanError}</p>}<Button type="button" variant="ghost" size="sm" onClick={()=>setScanOpen(false)}>Cerrar escáner</Button></div>}<input type="file" accept=".csv,text/csv" className="block w-full text-xs file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-3 file:py-2" onChange={async(e)=>{const file=e.target.files?.[0];if(!file)return;const rows=(await file.text()).split(/\r?\n/).map(row=>(row.split(/[;,]/)[0]??"").trim().replace(/^["']|["']$/g,"")).filter(Boolean);const tokens=rows.filter((value,index)=>!(index===0&&/codigo|token|qr/i.test(value)));setImportar(tokens.join("\n"));e.target.value="";}}/><textarea className="min-h-24 w-full rounded-md border bg-background p-3 font-mono text-xs" placeholder={"Identificador QR 1\nIdentificador QR 2"} value={importar} onChange={e=>setImportar(e.target.value)}/><Button variant="outline" disabled={importarCodigos.isPending} onClick={()=>importarCodigos.mutate()}><Upload className="size-4"/> Importar al inventario</Button></section>
  </div>
  <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Inventario de QR</h2><Button variant="outline" onClick={()=>setModoImpresion(true)}><Printer className="size-4"/> Imprimir QR activos / PDF</Button></div>
  {codigos.isLoading?<div className="flex justify-center p-8"><LoaderCircle className="size-5 animate-spin"/></div>:codigos.error?<p className="rounded-lg border border-destructive/40 p-4 text-sm text-destructive">{String(codigos.error)}</p>:rows.length===0?<div className="rounded-xl border border-dashed p-10 text-center"><QrCode className="mx-auto mb-3 size-9 text-muted-foreground"/><p className="font-semibold">Todavía no hay códigos en el inventario</p><p className="mt-1 text-sm text-muted-foreground">Generá un lote o importá tus QR preimpresos.</p></div>:<div className="qr-print-area"><style>{`@media print { body * { visibility: hidden !important; } .qr-print-area, .qr-print-area * { visibility: visible !important; } .qr-print-area { position: absolute; inset: 0 auto auto 0; width: 100%; } .qr-print-grid { display: grid !important; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 7mm; } .qr-card { break-inside: avoid; page-break-inside: avoid; border: 1px solid #222; } .no-print { display: none !important; } }`}</style><div className="qr-print-grid grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{rows.filter(c=>!modoImpresion||c.estado!=="desactivado").map(c=><article key={c.id} className="qr-card space-y-3 rounded-xl border bg-card p-4">
   <div className="flex items-center justify-between"><span className="font-mono text-xs text-muted-foreground">{c.codigo.slice(0,10)}…</span><span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold">{c.estado==="disponible"?"Disponible":c.estado==="asignado"?"Asignado":"Desactivado"}</span></div>
   <div className="flex justify-center rounded-lg bg-white p-3"><QRCodeSVG value={url(c.codigo)} size={156} level="M" marginSize={2}/></div>
   {c.estado==="disponible"?<div className="space-y-2"><select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={asignaciones[c.id]??""} onChange={e=>setAsignaciones(a=>({...a,[c.id]:e.target.value}))}><option value="">Asignar a un vehículo…</option>{(vehiculos.data??[]).map((v)=><option key={v.id} value={v.id}>{v.patente} · {v.marca??""} {v.modelo??""}</option>)}</select><Button className="w-full" size="sm" disabled={asignar.isPending||!asignaciones[c.id]} onClick={()=>{const vehiculoId=asignaciones[c.id];if(vehiculoId)asignar.mutate({codigo:c,vehiculoId});}}><Link2 className="size-4"/> Asignar QR</Button></div>:c.estado==="asignado"?<div className="space-y-2 no-print"><p className="text-center text-xs text-muted-foreground">Vinculado a {(vehiculos.data??[]).find(v=>v.id===c.vehiculo_id)?.patente??"un vehículo"}.</p><select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={reemplazos[c.id]??""} onChange={e=>setReemplazos(a=>({...a,[c.id]:e.target.value}))}><option value="">Elegir un QR nuevo disponible…</option>{rows.filter(q=>q.estado==="disponible").map(q=><option key={q.id} value={q.id}>{q.codigo.slice(0,12)}…</option>)}</select><Button className="w-full" size="sm" variant="outline" disabled={asignar.isPending||!reemplazos[c.id]||!c.vehiculo_id} onClick={()=>{const nuevo=rows.find(q=>q.id===reemplazos[c.id]);if(nuevo&&c.vehiculo_id)asignar.mutate({codigo:nuevo,vehiculoId:c.vehiculo_id});}}><Link2 className="size-4"/> Reemplazar QR</Button><p className="text-xs text-muted-foreground">El QR anterior volverá automáticamente al inventario para poder reutilizarlo.</p><Button className="w-full" size="sm" variant="ghost" disabled={desvincular.isPending} onClick={()=>{if(window.confirm("¿Desvincular este QR? Volverá a estar disponible y dejará de mostrar el historial del vehículo actual."))desvincular.mutate(c);}}><Unlink className="size-4"/> Desvincular y reutilizar</Button></div>:<p className="text-center text-xs text-muted-foreground">Este QR no permite consultar información.</p>}
   {c.estado!=="desactivado"&&<Button className="w-full no-print" variant="ghost" size="sm" disabled={desactivar.isPending} onClick={()=>{if(window.confirm(c.estado==="asignado"?"¿Desactivar este QR perdido? Se quitará del vehículo y dejará de abrir su historial.":"¿Desactivar este código QR?"))desactivar.mutate(c);}}><Ban className="size-4"/> {c.estado==="asignado"?"Desactivar por pérdida":"Desactivar código"}</Button>}
   <a className="block truncate text-center text-xs text-muted-foreground underline no-print" href={url(c.codigo)} target="_blank" rel="noreferrer">Abrir enlace público</a>
  </article>)}</div></div>}
  <p className="text-xs text-muted-foreground">Los códigos sin asignar no muestran datos del vehículo. Al asignarlos, el enlace comienza a mostrar el historial público. Reemplazar o desvincular devuelve el QR anterior al inventario; si se pierde, podés desactivarlo y revocar su asociación.</p>
 </div>;
}
