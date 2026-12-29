import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { FileText, Plus, Trash2, Save, ArrowRight, LoaderCircle, Printer, Car } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { miTallerQuery } from "@/lib/taller";
import { obtenerUrlsFotosVehiculos } from "@/lib/vehicle-photos";
import { calcularPresupuesto, type ItemPresupuesto, type TipoItemPresupuesto } from "@/lib/presupuestos";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/panel/presupuestos")({
  head: () => ({ meta: [{ title: "Presupuestos · R&M Motors" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(miTallerQuery),
  component: PresupuestosPage,
  errorComponent: ({ error, reset }) => (
    <div className="mx-auto max-w-xl space-y-3 rounded-xl border border-destructive/40 bg-card p-6">
      <h1 className="font-display text-xl font-bold">No se pudieron cargar los presupuestos</h1>
      <p className="text-sm text-muted-foreground">{error instanceof Error ? error.message : String(error)}</p>
      <button type="button" onClick={reset} className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">Reintentar</button>
    </div>
  ),
});
type Linea = ItemPresupuesto & { costoUnitario: number };
type Presupuesto = { id:string; numero:number; cliente_id:string|null; cliente_nombre:string|null; cliente_telefono:string|null; vehiculo_id:string|null; patente:string|null; marca:string|null; modelo:string|null; anio:number|null; observaciones:string|null; estado:string; iva_activo:boolean; iva_porcentaje:number; descuento_manual_activo:boolean; descuento_manual_porcentaje:number; iva_sobre:"neto_con_descuentos"|"subtotal_sin_descuentos"; total:number; orden_id:string|null; created_at:string };
const money=(n:number)=>n.toLocaleString("es-AR",{style:"currency",currency:"ARS"});
const line=(tipo:TipoItemPresupuesto="reparacion"):Linea=>({id:crypto.randomUUID(),tipo,descripcion:"",cantidad:1,costoUnitario:0,precioUnitario:0,completado:false});
function parsearRenglonPegado(texto: string) {
 const limpio=texto.trim();
 const cantidadAlFinal=limpio.match(/\s*[x×]\s*(\d+(?:[.,]\d+)?)\s*(?:litros?|unidades?|uds?|u|l)?\s*$/i);
 if(!cantidadAlFinal)return {descripcion:limpio,cantidad:1};
 const cantidadTexto=cantidadAlFinal[1];
 if(!cantidadTexto)return {descripcion:limpio,cantidad:1};
 const cantidad=Number(cantidadTexto.replace(",","."));
 const descripcion=limpio.slice(0,cantidadAlFinal.index ?? limpio.length).trim().replace(/[–—,:;.]+$/,"");
 return Number.isFinite(cantidad)&&cantidad>0
  ? {descripcion:descripcion||limpio,cantidad}
  : {descripcion:limpio,cantidad:1};
}

const estados:Record<string,string>={pendiente:"Pendiente",enviado:"Enviado",aprobado:"Aprobado",rechazado:"Rechazado",vencido:"Vencido",convertido:"Convertido a OT"};

function PresupuestosPage(){
 const {data:taller}=useSuspenseQuery(miTallerQuery); const qc=useQueryClient();
 const [actual,setActual]=useState<Presupuesto|null>(null),[lineas,setLineas]=useState<Linea[]>([]);
 const [clienteId,setClienteId]=useState(""),[cliente,setCliente]=useState(""),[telefono,setTelefono]=useState("");
 const [vehiculoId,setVehiculoId]=useState(""),[patente,setPatente]=useState(""),[marca,setMarca]=useState(""),[modelo,setModelo]=useState(""),[anio,setAnio]=useState("");
 const [observaciones,setObservaciones]=useState(""),[iva,setIva]=useState(false),[ivaPct,setIvaPct]=useState("21"),[desc,setDesc]=useState(false),[descPct,setDescPct]=useState("0"),[ivaSobre,setIvaSobre]=useState<"neto_con_descuentos"|"subtotal_sin_descuentos">("neto_con_descuentos");
 const presupuestos=useQuery({queryKey:["presupuestos",taller?.id],enabled:!!taller?.id,queryFn:async()=>{const {data,error}=await supabase.from("presupuestos").select("*").eq("taller_id",taller!.id).order("created_at",{ascending:false});if(error)throw error;return data as Presupuesto[]}});
 const renglones=useQuery({queryKey:["presupuesto-items",taller?.id],enabled:!!taller?.id,queryFn:async()=>{const {data,error}=await supabase.from("presupuesto_items").select("*").eq("taller_id",taller!.id).order("posicion");if(error)throw error;return data??[]}});
 const clientes=useQuery({queryKey:["clientes-presupuesto",taller?.id],enabled:!!taller?.id,queryFn:async()=>{const {data,error}=await supabase.from("clientes").select("id,nombre,telefono").eq("taller_id",taller!.id).order("nombre");if(error)throw error;return data??[]}});
 const vehiculos=useQuery({queryKey:["vehiculos-presupuesto",taller?.id],enabled:!!taller?.id,queryFn:async()=>{const {data,error}=await supabase.from("vehiculos").select("id,cliente_id,patente,marca,modelo,anio,foto_path").eq("taller_id",taller!.id).order("patente");if(error)throw error;return data??[]}});
 const rutasFotosPresupuesto=useMemo(()=>[...new Set((vehiculos.data??[]).map(v=>v.foto_path).filter((path):path is string=>Boolean(path)))].sort(),[vehiculos.data]);
 const fotosPresupuesto=useQuery({queryKey:["vehicle-photo-urls",...rutasFotosPresupuesto],enabled:rutasFotosPresupuesto.length>0,staleTime:50*60*1000,queryFn:()=>obtenerUrlsFotosVehiculos(rutasFotosPresupuesto)});
 const vehiculosPorId=useMemo(()=>new Map((vehiculos.data??[]).map(v=>[v.id,v])),[vehiculos.data]);
 const [revisionImportada,setRevisionImportada]=useState(false);
 useEffect(()=>{
  const params=new URLSearchParams(window.location.search);
  const revisionId=params.get("revision");
  if(!revisionId||!taller?.id)return;
  window.history.replaceState({}, "", window.location.pathname);
  let cancelado=false;
  void (async()=>{
   try{
    // La tabla se incorpora mediante una migración nueva; los tipos generados se regeneran al validar el esquema local.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db=supabase as any;
    const {data:revision,error}=await db.from("revisiones_mecanico").select("id,vehiculo_id,observaciones,comentario_general,enviada_en,cliente_nombre,cliente_telefono,patente_ingresada,marca_ingresada,modelo_ingresado,anio_ingresado,km_ingreso").eq("id",revisionId).eq("taller_id",taller.id).eq("estado","enviada").single();
    if(error)throw error;
    let v: { id: string; cliente_id: string | null; patente: string | null; marca: string | null; modelo: string | null; anio: number | null } | null = null;
    if (revision.vehiculo_id) {
      const {data,error:ev}=await supabase.from("vehiculos").select("id,cliente_id,patente,marca,modelo,anio").eq("id",revision.vehiculo_id).eq("taller_id",taller.id).single();
      if(ev)throw ev;
      v=data;
    }
    if(cancelado)return;
    setActual(null);
    setClienteId(v?.cliente_id ?? "");
    if (!v?.cliente_id) setCliente(revision.cliente_nombre ?? "");
    setTelefono(revision.cliente_telefono ?? "");
    setVehiculoId(v?.id ?? "");
    setPatente(v?.patente ?? revision.patente_ingresada ?? "");
    setMarca(v?.marca ?? revision.marca_ingresada ?? "");
    setModelo(v?.modelo ?? revision.modelo_ingresado ?? "");
    setAnio(v?.anio ? String(v.anio) : revision.anio_ingresado ? String(revision.anio_ingresado) : "");
    const observacionesRevision=(revision.observaciones??[]) as Array<{sector:string;descripcion:string;estado:string}>;
    const nombres:Record<string,string>={motor:"Motor",transmision:"Transmisión",tren_delantero:"Tren delantero",frenos:"Frenos",electricidad:"Electricidad",refrigeracion:"Refrigeración",carroceria:"Carrocería",otros:"Otros"};
    const detalles=observacionesRevision.map(o=>`• ${nombres[o.sector]??o.sector} (${o.estado==="requiere_reparacion"?"Requiere reparación":o.estado==="recomendacion"?"Recomendación":"Informativo"}): ${o.descripcion}`);
    setObservaciones([`Revisión del mecánico · ${revision.enviada_en?new Date(revision.enviada_en).toLocaleString("es-AR"):""}`,...detalles,revision.comentario_general??""].filter(Boolean).join("\n"));
    const trabajosPresupuestables = observacionesRevision.filter((o) => o.estado === "requiere_reparacion");
    setLineas(trabajosPresupuestables.length ? trabajosPresupuestables.map((o) => ({ ...line("reparacion"), descripcion: `[${nombres[o.sector] ?? o.sector}] ${o.descripcion}` })) : [line()]);
    const clienteVehiculoId = v?.cliente_id;
    if(clienteVehiculoId){
      const {data:c}=await supabase.from("clientes").select("id,nombre,telefono").eq("id",clienteVehiculoId).eq("taller_id",taller.id).maybeSingle();
      if(!cancelado&&c){setClienteId(c.id);setCliente(c.nombre);setTelefono(c.telefono??"");}
    }
    if(!cancelado){setRevisionImportada(true);toast.success("Revisión cargada al borrador. Revisá los trabajos y completá los precios.");}
   }catch(e){if(!cancelado)toast.error(e instanceof Error?e.message:"No se pudo importar la revisión.");}
  })();
  return()=>{cancelado=true;};
 },[taller?.id]);

 const calc=useMemo(()=>calcularPresupuesto(lineas.map(({id,tipo,descripcion,cantidad,precioUnitario,completado})=>({id,tipo,descripcion:descripcion||"—",cantidad,precioUnitario,completado:!!completado})),{ivaActivo:iva,ivaPorcentaje:Number(ivaPct)||0,descuentoManualActivo:desc,descuentoManualPorcentaje:Number(descPct)||0,ivaSobre}),[lineas,iva,ivaPct,desc,descPct,ivaSobre]);
 function reset(){setRevisionImportada(false);setActual(null);setLineas([]);setClienteId("");setCliente("");setTelefono("");setVehiculoId("");setPatente("");setMarca("");setModelo("");setAnio("");setObservaciones("");setIva(false);setIvaPct("21");setDesc(false);setDescPct("0");setIvaSobre("neto_con_descuentos");}
 function nuevo(){reset();setLineas([line()]);}
 async function editar(p:Presupuesto){
  try{
   // Leer los renglones del presupuesto seleccionado en el momento de abrirlo.
   // No depender de una consulta global que puede estar desactualizada o aún cargando.
   const {data:items,error}=await supabase.from("presupuesto_items").select("id,presupuesto_id,tipo,descripcion,cantidad,costo_unitario,precio_unitario,completado,posicion").eq("taller_id",taller!.id).eq("presupuesto_id",p.id).order("posicion",{ascending:true});
   if(error)throw error;
   setActual(p);
   setClienteId(p.cliente_id??"");setCliente(p.cliente_nombre??"");setTelefono(p.cliente_telefono??"");
   setVehiculoId(p.vehiculo_id??"");setPatente(p.patente??"");setMarca(p.marca??"");setModelo(p.modelo??"");
   setAnio(p.anio?String(p.anio):"");setObservaciones(p.observaciones??"");
   setIva(p.iva_activo);setIvaPct(String(p.iva_porcentaje));setDesc(p.descuento_manual_activo);
   setDescPct(String(p.descuento_manual_porcentaje));setIvaSobre(p.iva_sobre);
   const xs=items??[];
   setLineas(xs.length?xs.map((x)=>({id:x.id,tipo:x.tipo as TipoItemPresupuesto,descripcion:x.descripcion,cantidad:Number(x.cantidad),costoUnitario:Number(x.costo_unitario),precioUnitario:Number(x.precio_unitario),completado:!!x.completado})):[line()]);
  }catch(error){toast.error(error instanceof Error?error.message:"No se pudieron cargar los renglones del presupuesto.");}
 }
 const guardar=useMutation({mutationFn:async()=>{
  if(!cliente.trim())throw new Error("Ingresá el nombre del cliente.");if(!lineas.length||lineas.some(x=>!x.descripcion.trim()))throw new Error("Completá la descripción de cada renglón.");
  let cid=clienteId||null;if(!cid){const {data,error}=await supabase.from("clientes").insert({taller_id:taller!.id,nombre:cliente.trim(),telefono:telefono.trim()||null}).select("id").single();if(error)throw error;cid=data.id;}
  const payload={taller_id:taller!.id,cliente_id:cid,cliente_nombre:cliente.trim(),cliente_telefono:telefono.trim()||null,vehiculo_id:vehiculoId||null,patente:patente.trim().toUpperCase()||null,marca:marca.trim()||null,modelo:modelo.trim()||null,anio:anio?Number(anio):null,observaciones:observaciones.trim()||null,iva_activo:iva,iva_porcentaje:Number(ivaPct)||0,descuento_manual_activo:desc,descuento_manual_porcentaje:Number(descPct)||0,iva_sobre:ivaSobre,subtotal:calc.subtotal,descuento_manual:calc.descuentoManual,bonificacion_automatica:calc.bonificacionAutomatica,iva_importe:calc.iva,total:calc.total};
  const rows=lineas.map((x,pos)=>({tipo:x.tipo,descripcion:x.descripcion.trim(),cantidad:x.cantidad,costo_unitario:x.costoUnitario,precio_unitario:x.precioUnitario,completado:!!x.completado,posicion:pos}));
  const {error}=await supabase.rpc("guardar_presupuesto",{_presupuesto_id:actual?.id??null,_datos:payload,_items:rows} as never);if(error)throw error;
 },onSuccess:async()=>{await Promise.all([qc.invalidateQueries({queryKey:["presupuestos",taller?.id]}),qc.invalidateQueries({queryKey:["presupuesto-items",taller?.id]}),qc.invalidateQueries({queryKey:["ordenes-trabajo",taller?.id]}),qc.invalidateQueries({queryKey:["items-economicos-orden",taller?.id]})]);toast.success(actual?.estado==="convertido"?"Presupuesto y orden de trabajo actualizados":"Presupuesto guardado");reset();},onError:e=>toast.error(e instanceof Error?e.message:"No se pudo guardar")});
 const estado=useMutation({mutationFn:async({p,s}:{p:Presupuesto;s:string})=>{const {error}=await supabase.from("presupuestos").update({estado:s}).eq("id",p.id).eq("taller_id",taller!.id);if(error)throw error;},onSuccess:()=>qc.invalidateQueries({queryKey:["presupuestos",taller?.id]}),onError:e=>toast.error(String(e))});
 const convertir=useMutation({mutationFn:async(p:Presupuesto)=>{const {data,error}=await supabase.rpc("convertir_presupuesto_a_orden",{_presupuesto_id:p.id});if(error)throw error;return data;},onSuccess:async()=>{await qc.invalidateQueries({queryKey:["presupuestos",taller?.id]});await qc.invalidateQueries({queryKey:["ordenes-trabajo",taller?.id]});toast.success("Presupuesto convertido en orden de trabajo");reset();},onError:e=>toast.error(e instanceof Error?e.message:"No se pudo convertir")});
 const aprobarYConvertir=useMutation({
  mutationFn:async(p:Presupuesto)=>{const {data,error}=await supabase.rpc("aprobar_y_convertir_presupuesto",{_presupuesto_id:p.id});if(error)throw error;return data;},
  onSuccess:async()=>{await Promise.all([qc.invalidateQueries({queryKey:["presupuestos",taller?.id]}),qc.invalidateQueries({queryKey:["ordenes-trabajo",taller?.id]}),qc.invalidateQueries({queryKey:["historial-estados-orden",taller?.id]})]);toast.success("Presupuesto aprobado y convertido en orden de trabajo.");},
  onError:e=>toast.error(e instanceof Error?e.message:"No se pudo aprobar y convertir el presupuesto."),
 });
 const papeleraDisponibleQuery=useQuery({
  queryKey:["papelera-disponible-presupuestos",taller?.id],
  enabled:taller?.rol==="dueno",
  queryFn:async()=>{const {error}=await supabase.from("papelera_registros").select("id").limit(1);if(error)throw error;return true;},
 });
 const eliminarPresupuesto=useMutation({
  mutationFn:async(p:Presupuesto)=>{const {error}=await supabase.from("presupuestos").delete().eq("id",p.id).eq("taller_id",taller!.id);if(error)throw error;},
  onSuccess:async()=>{await Promise.all([qc.invalidateQueries({queryKey:["presupuestos",taller?.id]}),qc.invalidateQueries({queryKey:["presupuesto-items",taller?.id]}),qc.invalidateQueries({queryKey:["papelera-registros"]})]);toast.success("Presupuesto enviado a la papelera.");},
  onError:e=>toast.error(e instanceof Error?e.message:"No se pudo enviar el presupuesto a la papelera."),
 });
 const eliminarOrdenVinculada=useMutation({
  mutationFn:async(p:Presupuesto)=>{
   if(!p.orden_id)throw new Error("Este presupuesto no tiene una orden vinculada.");
   const {error:desvincularError}=await supabase.from("presupuestos").update({orden_id:null,estado:"aprobado",convertido_en:null}).eq("id",p.id).eq("taller_id",taller!.id);
   if(desvincularError)throw desvincularError;
   const {error}=await supabase.from("ordenes_trabajo").delete().eq("id",p.orden_id).eq("taller_id",taller!.id);
   if(error){
    await supabase.from("presupuestos").update({orden_id:p.orden_id,estado:"convertido"}).eq("id",p.id).eq("taller_id",taller!.id);
    throw error;
   }
  },
  onSuccess:async()=>{await Promise.all([qc.invalidateQueries({queryKey:["presupuestos",taller?.id]}),qc.invalidateQueries({queryKey:["ordenes-trabajo",taller?.id]}),qc.invalidateQueries({queryKey:["papelera-registros"]})]);toast.success("La orden fue enviada a la papelera y el presupuesto quedó disponible para volver a convertir.");},
  onError:e=>toast.error(e instanceof Error?e.message:"No se pudo eliminar la orden vinculada."),
 });
 return <div className="space-y-5">
  <header className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="font-display text-2xl font-bold">Presupuestos</h1><p className="text-sm text-muted-foreground">Cotizá antes del ingreso y convertí la aprobación en una orden de trabajo.</p></div><Button onClick={nuevo}><Plus className="size-4"/> Nuevo presupuesto</Button></header>
  <style>{`@page { size: A4; margin: 10mm; } @media print { body * { visibility: hidden !important; } .presupuesto-print, .presupuesto-print * { visibility: visible !important; } .presupuesto-print { display: block !important; position: absolute; inset: 0 auto auto 0; width: 100%; padding: 0; color: #111 !important; background: #fff !important; font-family: Arial, sans-serif; font-size: 11px; } .presupuesto-print table { width: 100%; border-collapse: collapse; } .presupuesto-print th, .presupuesto-print td { border: 1px solid #bbb; padding: 7px 8px; text-align: left; vertical-align: top; } .presupuesto-print .num { text-align: right; white-space: nowrap; } .presupuesto-print .brand-red { color: #b5121b !important; } .presupuesto-print .red-panel { background: #bd1018 !important; color: white !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; } .presupuesto-print .black-panel { background: #111 !important; color: white !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; } .presupuesto-print .gray-panel { background: #eee !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; } .presupuesto-no-print { display: none !important; } }`}</style>
  {lineas.length>0&&<section className="presupuesto-print hidden text-black">
   <div className="grid grid-cols-[1.35fr_1fr] gap-4 border-b-2 border-neutral-300 pb-3">
    <div className="flex items-start gap-3">
     {taller?.logoUrl&&<img src={taller.logoUrl} alt="Logo del taller" className="h-16 w-16 object-contain"/>}
     <div><h1 className="text-2xl font-black tracking-tight">{taller?.nombre??"R&M MOTORS"} <span className="brand-red">TUCUMÁN</span></h1><p className="brand-red text-xs font-bold uppercase">Donde la pasión y la confianza se encuentran</p><p className="mt-2 text-sm font-semibold">{taller?.telefono??""}</p><p className="text-sm">{taller?.direccion??""}</p></div>
    </div>
    <div className="red-panel p-3">
     <h2 className="text-lg font-black">PRESUPUESTO DE REPARACIÓN</h2>
     <p className="mt-2 text-sm font-semibold">Fecha: {new Date(actual?.created_at??Date.now()).toLocaleDateString("es-AR")}</p>
     <p className="text-sm font-semibold">Presupuesto N.º: {actual?.numero??"BORRADOR"}</p>
     <p className="text-sm font-semibold">Validez: 15 días</p>
    </div>
   </div>
   <table className="mt-3 text-sm"><tbody>
    <tr><td><b>Cliente:</b> {cliente||"—"}</td><td><b>Vehículo:</b> {[marca,modelo,anio].filter(Boolean).join(" ")||"—"}</td></tr>
    <tr><td><b>Patente:</b> {patente||"—"}</td><td><b>Teléfono:</b> {telefono||"—"}</td></tr>
   </tbody></table>
   <div className="black-panel mt-3 px-3 py-2 text-base font-black">TRABAJOS A REALIZAR</div>
   <table className="text-sm"><thead><tr className="gray-panel"><th style={{width:"72%"}}>Descripción del trabajo / repuesto</th><th className="num">Importe</th></tr></thead><tbody>
    {lineas.map((i,n)=><tr key={i.id}><td><b>{n+1}.</b> &nbsp;{i.descripcion||"—"}</td><td className="num"><b>{money(i.cantidad*i.precioUnitario)}</b></td></tr>)}
   </tbody></table>
   <div className="red-panel mt-3 flex items-center justify-between px-4 py-3 text-lg font-black"><span>TOTAL DEL PRESUPUESTO</span><span>{money(calc.total)}</span></div>
   {(calc.descuentoManual>0||calc.bonificacionAutomatica>0)&&<div className="gray-panel border border-neutral-300 p-2 text-center text-sm font-semibold">{calc.descuentoManual>0&&<>Descuento: {money(calc.descuentoManual)}. </>}{calc.bonificacionAutomatica>0&&<>Bonificación: {money(calc.bonificacionAutomatica)}. </>}Total final: {money(calc.total)}</div>}
   <div className="mt-3">
    <div className="black-panel px-3 py-2 text-base font-black">CONDICIONES Y OBSERVACIONES</div>
    <div className="min-h-16 border border-neutral-300 p-3 text-sm whitespace-pre-wrap">{observaciones||"• El presupuesto contempla únicamente los trabajos y conceptos detallados.\n• Cualquier trabajo adicional será informado y presupuestado antes de realizarse.\n• Los repuestos y materiales se detallan según lo acordado con el cliente."}</div>
   </div>
   <div className="mt-12 grid grid-cols-2 gap-16 text-center text-sm"><div className="border-t border-black pt-2">Firma del cliente</div><div className="border-t border-black pt-2">R&M Motors</div></div>
   <div className="brand-red mt-8 border-y-2 border-red-700 py-2 text-center text-sm font-bold">R&M MOTORS &nbsp; | &nbsp; Donde la pasión y la confianza se encuentran.</div>
  </section>}
  {lineas.length>0&&actual?.estado==="convertido"&&<div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm"><b>Presupuesto convertido a OT.</b> Al guardar, se actualizarán los datos y los importes de la orden vinculada. El estado y el historial de la OT se conservarán.</div>}
  {lineas.length>0&&<section className="space-y-4 rounded-xl border bg-card p-4">
   <div className="flex items-center justify-between"><h2 className="font-semibold">{actual?"Editar presupuesto #"+actual.numero:"Nuevo presupuesto"}</h2><Button size="sm" variant="ghost" onClick={reset}>Cerrar</Button></div>{revisionImportada&&<p className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm text-primary">La revisión del mecánico se cargó como borrador. Revisá cada trabajo, eliminá lo que no corresponda y asigná los precios antes de guardar.</p>}
   <div className="grid gap-3 sm:grid-cols-2">
    <div className="space-y-2"><label className="text-sm font-medium">Cliente</label><select className="h-10 w-full rounded-md border bg-background px-3" value={clienteId} onChange={e=>{setClienteId(e.target.value);const c=(clientes.data??[]).find((x)=>x.id===e.target.value);if(c){setCliente(c.nombre);setTelefono(c.telefono??"");}}}><option value="">Nuevo / manual</option>{(clientes.data??[]).map((c)=><option key={c.id} value={c.id}>{c.nombre}</option>)}</select><Input placeholder="Nombre" value={cliente} onChange={e=>setCliente(e.target.value)}/><Input placeholder="Teléfono (opcional)" value={telefono} onChange={e=>setTelefono(e.target.value)}/></div>
    <div className="space-y-2"><label className="text-sm font-medium">Vehículo (no necesita haber ingresado)</label><select className="h-10 w-full rounded-md border bg-background px-3" value={vehiculoId} onChange={e=>{setVehiculoId(e.target.value);const v=(vehiculos.data??[]).find((x)=>x.id===e.target.value);if(v){setPatente(v.patente);setMarca(v.marca??"");setModelo(v.modelo??"");setAnio(v.anio?String(v.anio):"");if(v.cliente_id){const titular=(clientes.data??[]).find((c)=>c.id===v.cliente_id);if(titular){setClienteId(titular.id);setCliente(titular.nombre);setTelefono(titular.telefono??"");}}}}}><option value="">Sin vincular / cargar datos</option>{(vehiculos.data??[]).map((v)=><option key={v.id} value={v.id}>{v.patente} · {v.marca} {v.modelo}</option>)}</select><div className="grid grid-cols-2 gap-2"><Input placeholder="Patente" value={patente} onChange={e=>setPatente(e.target.value)}/><Input placeholder="Año" value={anio} onChange={e=>setAnio(e.target.value)}/><Input placeholder="Marca" value={marca} onChange={e=>setMarca(e.target.value)}/><Input placeholder="Modelo" value={modelo} onChange={e=>setModelo(e.target.value)}/></div></div>
   </div>
   <textarea className="min-h-16 w-full rounded-md border bg-background p-3 text-sm" placeholder="Observaciones del presupuesto" value={observaciones} onChange={e=>setObservaciones(e.target.value)}/>
   <div className="flex items-center justify-between gap-2"><div><h3 className="font-semibold">Renglones</h3><p className="text-xs text-muted-foreground">Agregá cada trabajo, repuesto o concepto en una línea.</p></div><span className="text-xs text-muted-foreground">{lineas.length} {lineas.length===1?"renglón":"renglones"}</span></div>
   {lineas.map((x,n)=><div key={x.id} className="grid grid-cols-[minmax(0,1.3fr)_84px_minmax(0,1fr)_auto] items-center gap-2 border-b py-2 last:border-b-0 sm:gap-3"><Input aria-label={"Mano de obra o repuesto del renglón "+(n+1)} className="min-w-0" placeholder="Mano de obra o repuesto · pegá varias líneas" value={x.descripcion} onChange={e=>setLineas(a=>a.map(y=>y.id===x.id?{...y,descripcion:e.target.value}:y))} onPaste={event=>{const texto=event.clipboardData.getData("text");const renglonesPegados=texto.split(/\r?\n/).map(t=>t.trim()).filter(Boolean);const tieneCantidad=/[x×]\s*\d+(?:[.,]\d+)?\s*(?:litros?|unidades?|uds?|u|l)?\s*$/i.test(texto.trim());if(renglonesPegados.length<2&&!tieneCantidad)return;event.preventDefault();const parseados=renglonesPegados.map(parsearRenglonPegado);setLineas(actuales=>{const indice=actuales.findIndex(y=>y.id===x.id);if(indice<0)return actuales;const base=actuales[indice];const primero=parseados[0];if(!base||!primero)return actuales;const reemplazo={...base,descripcion:primero.descripcion,cantidad:primero.cantidad};const adicionales=parseados.slice(1).map(r=>({...line(base.tipo),descripcion:r.descripcion,cantidad:r.cantidad}));const copia=[...actuales];copia.splice(indice,1,reemplazo);copia.splice(indice+1,0,...adicionales);return copia;});}}/><Input aria-label={"Cantidad del renglón "+(n+1)} className="min-w-0 text-center tabular-nums" inputMode="decimal" type="number" min="0.01" step="0.01" placeholder="Cant." value={x.cantidad} onChange={e=>setLineas(a=>a.map(y=>y.id===x.id?{...y,cantidad:Math.max(0.01,Number(e.target.value)||0)}:y))}/><Input aria-label={"Importe total del renglón "+(n+1)} className="min-w-0 text-right tabular-nums" inputMode="decimal" type="number" min="0" step="0.01" placeholder="Importe total" value={x.cantidad*x.precioUnitario} onChange={e=>setLineas(a=>a.map(y=>y.id===x.id?{...y,precioUnitario:Math.max(0,Number(e.target.value)||0)/Math.max(y.cantidad,0.01)}:y))}/><Button size="icon" variant="ghost" aria-label={"Eliminar renglón "+(n+1)} onClick={()=>{if(window.confirm("¿Seguro que deseas eliminar este renglón del presupuesto?"))setLineas(a=>a.filter(y=>y.id!==x.id));}}><Trash2 className="size-4 text-destructive"/></Button></div>)}
   <div className="flex justify-start pt-2"><Button type="button" variant="outline" onClick={()=>setLineas(a=>[...a,line()])}><Plus className="size-4"/> Agregar renglón</Button></div>
   <div className="space-y-4 rounded-lg bg-muted/40 p-3"><div className="flex flex-wrap gap-x-6 gap-y-3 text-sm"><div className="space-y-2"><label className="flex items-center gap-2"><input type="checkbox" checked={desc} onChange={e=>setDesc(e.target.checked)}/> Aplicar descuento</label>{desc&&<div className="flex items-center gap-2"><Input className="w-24" type="number" min="0" max="100" value={descPct} onChange={e=>setDescPct(e.target.value)}/> % descuento</div>}</div><div className="space-y-2"><label className="flex items-center gap-2"><input type="checkbox" checked={iva} onChange={e=>setIva(e.target.checked)}/> Aplicar IVA</label>{iva&&<><div className="flex items-center gap-2"><Input className="w-24" type="number" min="0" max="100" value={ivaPct} onChange={e=>setIvaPct(e.target.value)}/> % IVA</div><select className="h-9 rounded-md border bg-background px-2" value={ivaSobre} onChange={e=>setIvaSobre(e.target.value as typeof ivaSobre)}><option value="neto_con_descuentos">IVA después del descuento</option><option value="subtotal_sin_descuentos">IVA antes del descuento</option></select></>}</div></div><div className="ml-auto max-w-sm space-y-2 border-t pt-3 text-sm"><p className="flex justify-between"><span>Subtotal</span><b>{money(calc.subtotal)}</b></p>{desc&&<p className="flex justify-between"><span>Descuento ({descPct}%)</span><span>− {money(calc.descuentoManual)}</span></p>}{calc.bonificacionAutomatica>0&&<p className="flex justify-between"><span>Bonificación</span><span>− {money(calc.bonificacionAutomatica)}</span></p>}{iva&&<p className="flex justify-between"><span>IVA ({ivaPct}%)</span><span>{money(calc.iva)}</span></p>}<p className="flex justify-between border-t pt-2 text-lg font-bold"><span>TOTAL</span><span>{money(calc.total)}</span></p></div></div>
   <div className="flex justify-end gap-2 presupuesto-no-print"><Button variant="outline" onClick={()=>window.print()}><Printer className="size-4"/> Imprimir</Button><Button disabled={guardar.isPending} onClick={()=>guardar.mutate()}><Save className="size-4"/>{guardar.isPending?"Guardando…":actual?.estado==="convertido"?"Guardar y actualizar OT":"Guardar presupuesto"}</Button></div>
  </section>}
  {presupuestos.isLoading?<div className="flex justify-center p-8"><LoaderCircle className="size-5 animate-spin"/></div>:presupuestos.error?<p className="text-destructive">{String(presupuestos.error)}</p>:(presupuestos.data??[]).length===0?<div className="rounded-xl border border-dashed p-10 text-center"><FileText className="mx-auto mb-3 size-9 text-muted-foreground"/><p className="font-semibold">Todavía no hay presupuestos</p><Button className="mt-3" onClick={nuevo}><Plus className="size-4"/> Crear presupuesto</Button></div>:<div className="grid gap-3 lg:grid-cols-2">{(presupuestos.data??[]).map(p=>{const vehiculoFoto=p.vehiculo_id?vehiculosPorId.get(p.vehiculo_id):(vehiculos.data??[]).find(v=>v.patente===p.patente);const fotoUrl=vehiculoFoto?.foto_path?fotosPresupuesto.data?.[vehiculoFoto.foto_path]:undefined;return <article key={p.id} className="overflow-hidden rounded-xl border bg-card shadow-xs"><div className="h-40 w-full overflow-hidden bg-muted">{fotoUrl?<img src={fotoUrl} alt={`Foto de ${p.marca??vehiculoFoto?.marca??"vehículo"} ${p.modelo??vehiculoFoto?.modelo??""} · ${p.patente??vehiculoFoto?.patente??""}`} className="h-full w-full object-cover" loading="lazy"/>:<div className="grid h-full w-full place-items-center text-muted-foreground"><Car className="size-14 opacity-40"/></div>}</div><div className="space-y-3 p-4"><div className="flex justify-between gap-2"><div><p className="text-xs text-muted-foreground">Presupuesto #{p.numero}</p><h3 className="font-semibold">{p.cliente_nombre??"Cliente"}</h3><p className="text-sm text-muted-foreground">{[p.patente,p.marca,p.modelo].filter(Boolean).join(" · ")||"Vehículo sin identificar"}</p></div><span className="rounded-full bg-accent px-2 py-1 text-xs">{estados[p.estado]??p.estado}</span></div><div className="flex justify-between border-t pt-2"><span className="text-sm text-muted-foreground">{new Date(p.created_at).toLocaleDateString("es-AR")}</span><b>{money(Number(p.total))}</b></div><div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" disabled={renglones.isLoading} onClick={()=>editar(p)}>Abrir / editar</Button>{taller?.rol==="dueno"&&["pendiente","enviado"].includes(p.estado)&&p.vehiculo_id&&<Button size="sm" onClick={()=>{if(window.confirm("¿Aprobar el presupuesto #"+p.numero+" y crear su orden de trabajo?"))aprobarYConvertir.mutate(p);}} disabled={aprobarYConvertir.isPending}><ArrowRight className="size-4"/> Aprobar y convertir en OT</Button>}{["pendiente","enviado"].includes(p.estado)&&!p.vehiculo_id&&<Button size="sm" variant="outline" onClick={()=>estado.mutate({p,s:"aprobado"})}>Aprobar</Button>}{p.estado==="pendiente"&&<Button size="sm" variant="outline" onClick={()=>estado.mutate({p,s:"enviado"})}>Marcar enviado</Button>}{p.estado==="aprobado"&&p.vehiculo_id&&<Button size="sm" onClick={()=>convertir.mutate(p)} disabled={convertir.isPending}><ArrowRight className="size-4"/> Convertir en OT</Button>}{p.estado==="aprobado"&&!p.vehiculo_id&&<span className="self-center text-xs text-muted-foreground">Vinculá un vehículo para convertir a OT</span>}{p.orden_id&&<><span className="self-center text-xs text-muted-foreground">OT vinculada</span>{taller?.rol==="dueno"&&papeleraDisponibleQuery.data&&<Button size="sm" variant="destructive" disabled={eliminarOrdenVinculada.isPending} onClick={()=>{if(window.confirm("¿Enviar la orden de trabajo vinculada al presupuesto #"+p.numero+" a la papelera? El presupuesto se conservará."))eliminarOrdenVinculada.mutate(p);}}><Trash2 className="size-4"/> Eliminar OT</Button>}</>}{!p.orden_id&&taller?.rol==="dueno"&&papeleraDisponibleQuery.data&&<Button size="sm" variant="ghost" disabled={eliminarPresupuesto.isPending} onClick={()=>{if(window.confirm("¿Enviar el presupuesto #"+p.numero+" a la papelera?"))eliminarPresupuesto.mutate(p);}}><Trash2 className="size-4 text-destructive"/> Eliminar presupuesto</Button>}</div></div></article>;})}</div>}
 </div>;
}
