import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Building2, Save, Languages, Palette, ShieldCheck, Smartphone, Mail, Link2, LoaderCircle, ImagePlus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { miTallerQuery } from "@/lib/taller";
import { usePreferencias, type Idioma, type Tema, type ModoColor } from "@/components/PreferenciasProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authenticated/panel/configuracion")({
  head: () => ({ meta: [{ title: "Configuración del Taller · R&M Motors" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(miTallerQuery),
  component: ConfiguracionPage,
});

const TEMAS: {id:Tema;nombre:string;color:string}[] = [
 {id:"rojo",nombre:"Rojo R&M",color:"#DC2626"},
 {id:"azul",nombre:"Azul",color:"#2563eb"},
 {id:"verde",nombre:"Verde",color:"#16845b"},
 {id:"violeta",nombre:"Violeta",color:"#8b45c7"},
 {id:"ambar",nombre:"Ámbar",color:"#c58b17"},
 {id:"celeste",nombre:"Celeste",color:"#38a6d8"},
 {id:"turquesa",nombre:"Turquesa",color:"#159e99"},
 {id:"rosa",nombre:"Rosa",color:"#df527c"},
 {id:"gris",nombre:"Grafito",color:"#596273"},
];

function ConfiguracionPage(){
 const {data:taller}=useSuspenseQuery(miTallerQuery);
 const qc=useQueryClient();
 const {idioma,tema,setIdioma,setTema,modoColor,setModoColor,traducir}=usePreferencias();
 const [nombre,setNombre]=useState(taller?.nombre??"");
 const [telefono,setTelefono]=useState(taller?.telefono??"");
 const [direccion,setDireccion]=useState(taller?.direccion??"");
 const [logo,setLogo]=useState<File|null>(null);
 const [guardando,setGuardando]=useState(false);
 const [telefonoCuenta,setTelefonoCuenta]=useState("");
 const [codigo,setCodigo]=useState("");
 const [verificando,setVerificando]=useState(false);
 const [google,setGoogle]=useState(false);
 const [telefonoVerificado,setTelefonoVerificado]=useState(false);
 const [email,setEmail]=useState("");
 const [nuevaPassword,setNuevaPassword]=useState("");
 const [confirmarPassword,setConfirmarPassword]=useState("");
 const [cambiandoPassword,setCambiandoPassword]=useState(false);
 useEffect(()=>{void supabase.auth.getUser().then(({data})=>{setTelefonoCuenta(data.user?.phone??"");setTelefonoVerificado(Boolean(data.user?.phone_confirmed_at));setEmail(data.user?.email??"");setGoogle(Boolean(data.user?.identities?.some(i=>i.provider==="google")));});},[]);
 async function guardarTaller(e:React.FormEvent){
  e.preventDefault();if(!taller)return;
  if(taller.rol!=="dueno"){toast.error("Sólo el dueño puede modificar los datos del taller.");return;}
  setGuardando(true);
  try{
   let logoPath:string|undefined;
   if(logo){
    const ext=logo.name.split(".").pop()?.toLowerCase()||"png";
    logoPath=taller.id+"/logo-"+Date.now()+"."+ext;
    const {error}=await supabase.storage.from("logos").upload(logoPath,logo,{upsert:true,contentType:logo.type});
    if(error)throw error;
   }
   const update={nombre:nombre.trim(),telefono:telefono.trim()||null,direccion:direccion.trim()||null,...(logoPath?{logo_url:logoPath}:{})};
   const {error}=await supabase.from("talleres").update(update).eq("id",taller.id);
   if(error)throw error;
   await qc.invalidateQueries({queryKey:miTallerQuery.queryKey});
   toast.success("Datos del taller actualizados.");
  }catch(err){toast.error(err instanceof Error?err.message:"No se pudo guardar la configuración.");}
  finally{setGuardando(false);}
 }
 async function vincularTelefono(e:React.FormEvent){
  e.preventDefault();
  const numero=telefonoCuenta.trim();
  if(!numero){toast.error("Ingresá el teléfono con código de país, por ejemplo +5493815555555.");return;}
  setVerificando(true);
  try{
   const {error}=await supabase.auth.updateUser({phone:numero});
   if(error)throw error;
   setTelefonoVerificado(false);
   toast.success("Te enviamos un código SMS para verificar el teléfono.");
  }catch(err){toast.error(err instanceof Error?err.message:"No se pudo enviar el código.");}
  finally{setVerificando(false);}
 }
 async function confirmarTelefono(e:React.FormEvent){
  e.preventDefault();if(!telefonoCuenta.trim()||!codigo.trim())return;
  setVerificando(true);
  try{
   const {error}=await supabase.auth.verifyOtp({phone:telefonoCuenta.trim(),token:codigo.trim(),type:"phone_change"});
   if(error)throw error;
   setCodigo("");setTelefonoVerificado(true);toast.success("Teléfono verificado. Podés usarlo para recuperar el acceso mediante SMS.");
  }catch(err){toast.error(err instanceof Error?err.message:"No se pudo verificar el teléfono.");}
  finally{setVerificando(false);}
 }
 async function cambiarPassword(e:React.FormEvent){
  e.preventDefault();
  if(nuevaPassword.length<8){toast.error("La contraseña debe tener al menos 8 caracteres.");return;}
  if(nuevaPassword!==confirmarPassword){toast.error("Las contraseñas no coinciden.");return;}
  setCambiandoPassword(true);
  try{
   const {error}=await supabase.auth.updateUser({password:nuevaPassword});
   if(error)throw error;
   setNuevaPassword("");setConfirmarPassword("");
   toast.success("Contraseña actualizada correctamente.");
  }catch(err){toast.error(err instanceof Error?err.message:"No se pudo actualizar la contraseña. Volvé a iniciar sesión e intentá nuevamente.");}
  finally{setCambiandoPassword(false);}
 }
 async function vincularGoogle(){
  try{const {error}=await supabase.auth.linkIdentity({provider:"google",options:{redirectTo:window.location.origin+"/panel/configuracion"}});if(error)throw error;}
  catch(err){toast.error(err instanceof Error?err.message:"No se pudo iniciar la vinculación con Google.");}
 }
 return <div className="space-y-6">
  <header><h1 className="font-display text-2xl font-bold">{traducir("Configuración")}</h1><p className="text-sm text-muted-foreground">{traducir("Administrá los datos del taller, tu cuenta y la apariencia de R&M Motors.")}</p></header>
  <GestionSucursales />
  {taller?.rol === "dueno" && (
    <section className="space-y-4 rounded-xl border bg-card p-5">
      <div>
        <h2 className="font-semibold">Administración del taller</h2>
        <p className="mt-1 text-sm text-muted-foreground">Plan, equipo y auditoría centralizados en Configuración.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <article className="rounded-lg border p-4">
          <h3 className="font-medium">Mi plan y pagos</h3>
          <p className="mt-1 text-sm text-muted-foreground">Consultá la suscripción, sucursales facturables y pagos de la organización.</p>
          <Button asChild variant="outline" className="mt-3 w-full"><Link to="/panel/facturacion">Abrir mi plan</Link></Button>
        </article>
        <article className="rounded-lg border p-4">
          <h3 className="font-medium">Empleados y permisos</h3>
          <p className="mt-1 text-sm text-muted-foreground">Registrá empleados, enviá invitaciones y administrá los accesos por sucursal.</p>
          <Button asChild variant="outline" className="mt-3 w-full"><Link to="/panel/empleados">Administrar equipo</Link></Button>
        </article>
        <article className="rounded-lg border p-4">
          <h3 className="font-medium">Auditoría de sucursales</h3>
          <p className="mt-1 text-sm text-muted-foreground">Consultá los movimientos y la actividad operativa de la organización.</p>
          <Button asChild variant="outline" className="mt-3 w-full"><Link to="/panel/auditoria">Ver auditoría</Link></Button>
        </article>
      </div>
    </section>
  )}
  <section className="rounded-xl border bg-card p-5">
   <h2 className="mb-4 flex items-center gap-2 font-semibold"><Building2 className="size-5"/> {traducir("Datos del taller")}</h2>
   {taller?.rol!=="dueno"&&<p className="mb-3 rounded-lg bg-muted p-3 text-sm">{traducir("Tu usuario puede consultar esta información, pero sólo el dueño puede editarla.")}</p>}
   <form className="space-y-4" onSubmit={guardarTaller}>
    <div className="flex items-center gap-4"><label className="grid size-20 cursor-pointer place-items-center overflow-hidden rounded-xl border-2 border-dashed bg-muted text-muted-foreground">{logo?<img src={URL.createObjectURL(logo)} alt="Vista previa del logo" className="size-full object-cover"/>:taller?.logoUrl?<img src={taller.logoUrl} alt="Logo del taller" className="size-full object-cover"/>:<ImagePlus className="size-6"/>}<input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={e=>setLogo(e.target.files?.[0]??null)}/></label><div className="text-sm"><p className="font-medium">{traducir("Logo del taller")}</p><p className="text-muted-foreground">{traducir("PNG, JPG o WebP. Hasta 5 MB.")}</p></div></div>
    <div className="grid gap-4 sm:grid-cols-2"><div className="space-y-2"><Label htmlFor="taller-nombre">{traducir("Nombre del taller")}</Label><Input id="taller-nombre" required maxLength={100} value={nombre} onChange={e=>setNombre(e.target.value)} disabled={taller?.rol!=="dueno"}/></div><div className="space-y-2"><Label htmlFor="taller-telefono">{traducir("Teléfono público del taller")}</Label><Input id="taller-telefono" type="tel" value={telefono} onChange={e=>setTelefono(e.target.value)} disabled={taller?.rol!=="dueno"}/></div></div>
    <div className="space-y-2"><Label htmlFor="taller-direccion">{traducir("Dirección")}</Label><Input id="taller-direccion" value={direccion} onChange={e=>setDireccion(e.target.value)} disabled={taller?.rol!=="dueno"}/></div>
    <Button type="submit" disabled={guardando||taller?.rol!=="dueno"}><Save className="size-4"/>{guardando?"Guardando…":"Guardar datos del taller"}</Button>
   </form>
  </section>
  <section className="rounded-xl border bg-card p-5"><h2 className="font-semibold">Personalización del panel principal</h2><p className="mt-1 text-sm text-muted-foreground">Cada integrante puede ordenar, ocultar o volver a mostrar los accesos directos de su inicio.</p><Button asChild variant="outline" className="mt-3"><Link to="/panel">Abrir inicio y personalizar</Link></Button></section>
  <section className="rounded-xl border bg-card p-5">
   <h2 className="mb-4 flex items-center gap-2 font-semibold"><Palette className="size-5"/> {traducir("Apariencia y color")}</h2>
   <p className="mb-3 text-sm text-muted-foreground">{traducir("Elegí el color principal de los botones, indicadores y detalles del panel.")}</p>
   <div className="mb-5 grid grid-cols-3 gap-2">
    {([{id:"claro",label:"Claro"},{id:"oscuro",label:"Oscuro"},{id:"sistema",label:"Automático"}] as {id:ModoColor;label:string}[]).map(m=><button key={m.id} type="button" onClick={()=>setModoColor(m.id)} aria-pressed={modoColor===m.id} className={"rounded-lg border px-3 py-3 text-sm font-semibold transition "+(modoColor===m.id?"border-primary bg-accent text-foreground ring-2 ring-primary/20":"hover:bg-muted")}>{m.label}{modoColor===m.id&&<span className="ml-1 text-primary">✓</span>}</button>)}
   </div>
   <p className="mb-3 text-sm font-medium">{traducir("Color principal")}</p>
   <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{TEMAS.map(t=><button key={t.id} type="button" onClick={()=>setTema(t.id)} aria-pressed={tema===t.id} className={"flex items-center gap-2 rounded-lg border p-3 text-sm font-medium "+(tema===t.id?"border-primary ring-2 ring-primary/30":"hover:bg-muted")}><span className="size-5 shrink-0 rounded-full" style={{backgroundColor:t.color}}/><span>{traducir(t.nombre)}</span>{tema===t.id&&<span className="ml-auto text-primary">✓</span>}</button>)}</div>
   <p className="mt-3 text-xs text-muted-foreground">{traducir("La apariencia se guarda en este dispositivo. El modo automático sigue la configuración de tu teléfono o computadora.")}</p>
  </section>
  <section className="rounded-xl border bg-card p-5">
   <h2 className="mb-4 flex items-center gap-2 font-semibold"><Languages className="size-5"/> {traducir("Idioma")}</h2>
   <p className="mb-3 text-sm text-muted-foreground">{traducir("La selección se guarda en este dispositivo y podés cambiarla cuando quieras.")}</p>
   <div className="grid gap-2 sm:grid-cols-3">{([{id:"es",label:"Español"},{id:"en",label:"English"},{id:"pt",label:"Português"}] as {id:Idioma;label:string}[]).map(x=><button key={x.id} type="button" onClick={()=>setIdioma(x.id)} aria-pressed={idioma===x.id} className={"rounded-lg border p-3 text-left text-sm font-semibold "+(idioma===x.id?"border-primary bg-accent":"hover:bg-muted")}>{x.label}{idioma===x.id&&<span className="float-right text-primary">✓</span>}</button>)}</div>
   <p className="mt-3 text-xs text-muted-foreground">{traducir("El idioma elegido cambia la navegación, la guía y las pantallas principales; algunas áreas aún conservan texto en español.")}</p>
  </section>
  <section className="rounded-xl border bg-card p-5">
   <h2 className="mb-2 flex items-center gap-2 font-semibold"><ShieldCheck className="size-5"/> {traducir("Seguridad y recuperación de cuenta")}</h2>
   <p className="mb-4 text-sm text-muted-foreground">{traducir("Email de la cuenta")}: <strong>{email||traducir("No disponible")}</strong></p>
   <div className="space-y-3 rounded-lg bg-muted/50 p-4"><div className="flex items-center gap-2 font-medium"><Link2 className="size-4"/> {traducir("Cuenta de Google")}</div><p className="text-sm text-muted-foreground">{google?traducir("Google está vinculado a esta cuenta."):traducir("Vinculá tu cuenta de Google para poder ingresar con Gmail.")}</p>{google?<span className="rounded-md bg-muted px-3 py-2 text-sm font-medium">{traducir("Google vinculado")}</span>:<Button variant="outline" onClick={()=>void vincularGoogle()}><Mail className="size-4"/>{traducir("Vincular Google")}</Button>}<p className="text-xs text-muted-foreground">{traducir("La vinculación requiere que el proveedor Google esté habilitado en Supabase Auth.")}</p></div>
   <form className="mt-4 space-y-3 rounded-lg border p-4" onSubmit={cambiarPassword}>
    <div className="font-medium">{traducir("Cambiar contraseña")}</div>
    <p className="text-sm text-muted-foreground">{traducir("Si recuperaste el acceso con Google o SMS, podés establecer una contraseña nueva desde acá.")}</p>
    <div className="grid gap-2 sm:grid-cols-2">
     <div className="space-y-1"><Label>{traducir("Nueva contraseña")}</Label><Input type="password" autoComplete="new-password" minLength={8} required value={nuevaPassword} onChange={e=>setNuevaPassword(e.target.value)} placeholder={traducir("Mínimo 8 caracteres")}/></div>
     <div className="space-y-1"><Label>{traducir("Confirmar contraseña")}</Label><Input type="password" autoComplete="new-password" minLength={8} required value={confirmarPassword} onChange={e=>setConfirmarPassword(e.target.value)} placeholder={traducir("Repetí la contraseña")}/></div>
    </div>
    <Button type="submit" disabled={cambiandoPassword||!nuevaPassword||!confirmarPassword}>{cambiandoPassword?<LoaderCircle className="size-4 animate-spin"/>:null}{traducir("Actualizar contraseña")}</Button>
   </form>
   <div className="mt-4 space-y-3 rounded-lg border p-4"><div className="flex items-center gap-2 font-medium"><Smartphone className="size-4"/> {traducir("Teléfono verificado para recuperar el acceso")}</div><p className="text-sm text-muted-foreground">{telefonoVerificado ? `${traducir("Teléfono verificado")}: ${telefonoCuenta}. ${traducir("Podés usarlo para recuperar el acceso mediante SMS.")}` : traducir("Al verificar un número, podrás recibir un código SMS para volver a ingresar si olvidás tu correo o contraseña. Debe estar habilitado el proveedor SMS en Supabase.")}</p><form className="flex flex-col gap-2 sm:flex-row" onSubmit={vincularTelefono}><Input aria-label="Teléfono con código de país" type="tel" placeholder="+5493815555555" value={telefonoCuenta} onChange={e=>{setTelefonoCuenta(e.target.value);setTelefonoVerificado(false);}}/><Button type="submit" variant="outline" disabled={verificando}><Smartphone className="size-4"/> {traducir("Enviar código")}</Button></form><form className="flex flex-col gap-2 sm:flex-row" onSubmit={confirmarTelefono}><Input aria-label="Código SMS" inputMode="numeric" autoComplete="one-time-code" placeholder={traducir("Código de 6 dígitos")} value={codigo} onChange={e=>setCodigo(e.target.value)}/><Button type="submit" disabled={verificando||!codigo.trim()}>{verificando?<LoaderCircle className="size-4 animate-spin"/> :traducir("Verificar teléfono")}</Button></form><p className="text-xs text-muted-foreground">{traducir("No usamos DNI como clave de búsqueda ni mostramos correos a partir de un documento. El teléfono se valida por SMS antes de permitir acceso.")}</p></div>
  </section>
 </div>;
}


function GestionSucursales() {
 const {data:taller}=useSuspenseQuery(miTallerQuery);
 const qc=useQueryClient();
 const [nombre,setNombre]=useState("");
 const [direccion,setDireccion]=useState("");
 const [telefono,setTelefono]=useState("");
 const [creando,setCreando]=useState(false);
 const sucursalesQuery=useQuery({
  queryKey:["mis-sucursales"],
  queryFn:async()=>{
   const {data,error}=await supabase.rpc("listar_sucursales_empresa");
   if(error)throw error;
   return data;
  },
  enabled:taller?.rol==="dueno",
 });
 if(taller?.rol!=="dueno")return null;
 async function gestionarSucursal(accion:"desactivar_sucursal"|"archivar_sucursal"|"reactivar_sucursal"|"eliminar_sucursal_definitivamente",id:string){
  const mensajes={desactivar_sucursal:"¿Desactivar esta sucursal? Dejará de aparecer en el selector diario.",archivar_sucursal:"¿Archivar esta sucursal? Se conservarán todos sus datos e historial.",reactivar_sucursal:"¿Reactivar esta sucursal?",eliminar_sucursal_definitivamente:"¿Eliminar definitivamente esta sucursal? Sólo se permitirá si no tiene registros históricos vinculados."};
  let precioAceptado=false;
  try{
   if(accion==="reactivar_sucursal"){
    const {data:preview,error:previewError}=await supabase.functions.invoke("billing-checkout",{body:{action:"preview-branch-price"}});
    if(previewError)throw previewError;
    if(preview?.error)throw new Error(preview.error);
    const actual=Number(preview?.total_actual_centavos??0);
    const nuevo=Number(preview?.total_nuevo_centavos??0);
    const cantidad=Number(preview?.sucursales_nuevas??0);
    const requiere=preview?.requiere_aceptacion===true;
    if(nuevo>actual||requiere){
     const dinero=(centavos:number)=>new Intl.NumberFormat("es-AR",{style:"currency",currency:"ARS",maximumFractionDigits:0}).format(centavos/100);
     if(!window.confirm(`${mensajes[accion]} La organización quedará con ${cantidad} sucursales activas y una cuota mensual de ${dinero(nuevo)} (actual: ${dinero(actual)}). ¿Aceptás continuar?`))return;
    }else if(!window.confirm(mensajes[accion]))return;
    if(requiere){
     const {data:aceptacion,error:aceptacionError}=await supabase.functions.invoke("billing-checkout",{body:{action:"accept-branch-price"}});
     if(aceptacionError)throw aceptacionError;
     if(aceptacion?.error)throw new Error(aceptacion.error);
     precioAceptado=true;
    }
   }else if(!window.confirm(mensajes[accion]))return;

   const {error}=await supabase.rpc(accion,{_taller_id:id});
   if(error){
    if(precioAceptado){
     const {data:rollback,error:rollbackError}=await supabase.functions.invoke("billing-checkout",{body:{action:"rollback-branch-price"}});
     if(rollbackError||rollback?.error)throw new Error(`${error.message}. No se pudo revertir automáticamente la cuota; contactá soporte.`);
    }
    throw error;
   }

   let avisoCuota="";
   if(accion==="desactivar_sucursal"||accion==="archivar_sucursal"||(accion==="reactivar_sucursal"&&!precioAceptado)){
    const {data:sync,error:syncError}=await supabase.functions.invoke("billing-checkout",{body:{action:"sync-branch-price"}});
    if(syncError||sync?.error)avisoCuota=" La sucursal cambió de estado, pero no se pudo sincronizar la cuota mensual; contactá soporte para evitar diferencias de facturación.";
   }
   await Promise.all([qc.invalidateQueries({queryKey:["mis-sucursales"]}),qc.invalidateQueries({queryKey:miTallerQuery.queryKey})]);
   toast.success(accion==="eliminar_sucursal_definitivamente"?"Sucursal eliminada definitivamente.":"Estado de sucursal actualizado.");
   if(avisoCuota)toast.warning(avisoCuota);
  }catch(error){toast.error(error instanceof Error?error.message:"No se pudo completar la acción.");}
 }
 async function crear(e:React.FormEvent){
  e.preventDefault();
  if(nombre.trim().length<2){toast.error("Ingresá un nombre para la sucursal.");return;}
  setCreando(true);
  let precioAceptado = false;
  try{
   const {data:preview,error:previewError}=await supabase.functions.invoke("billing-checkout",{body:{action:"preview-branch-price"}});
   if(previewError)throw previewError;
   if(preview?.error)throw new Error(preview.error);
   const totalActual=Number(preview?.total_actual_centavos??0);
   const totalNuevo=Number(preview?.total_nuevo_centavos??0);
   const sucursalesNuevas=Number(preview?.sucursales_nuevas??0);
   const requiereAceptacion=preview?.requiere_aceptacion===true;
   if(totalNuevo>totalActual||requiereAceptacion){
    const dinero=(centavos:number)=>new Intl.NumberFormat("es-AR",{style:"currency",currency:"ARS",maximumFractionDigits:0}).format(centavos/100);
    const mensaje=`La organización tendrá ${sucursalesNuevas} sucursales activas. La cuota mensual pasará de ${dinero(totalActual)} a ${dinero(totalNuevo)}. El importe se factura una sola vez a la organización principal. ¿Aceptás continuar?`;
    if(!window.confirm(mensaje))return;
   }
   if(requiereAceptacion){
    const {data:aceptacion,error:aceptacionError}=await supabase.functions.invoke("billing-checkout",{body:{action:"accept-branch-price"}});
    if(aceptacionError)throw aceptacionError;
    if(aceptacion?.error)throw new Error(aceptacion.error);
    precioAceptado=true;
   }
   const {error:crearError}=await supabase.rpc("crear_sucursal",{_nombre:nombre.trim(),_direccion:direccion.trim()||null,_telefono:telefono.trim()||null});
   if(crearError){
    if(precioAceptado){
     const {data:rollback,error:rollbackError}=await supabase.functions.invoke("billing-checkout",{body:{action:"rollback-branch-price"}});
     if(rollbackError||rollback?.error)throw new Error(`${crearError.message}. Además, no se pudo revertir el cambio de cuota automáticamente; contactá soporte antes de volver a intentarlo.`);
    }
    throw crearError;
   }
   setNombre("");setDireccion("");setTelefono("");
   await Promise.all([
    qc.invalidateQueries({queryKey:["mis-sucursales"]}),
    qc.invalidateQueries({queryKey:miTallerQuery.queryKey}),
   ]);
   toast.success("Sucursal creada. Ya podés seleccionarla desde el encabezado.");
  }catch(error){
   toast.error(error instanceof Error?error.message:"No se pudo crear la sucursal.");
  }finally{setCreando(false);}
 }
 return <section className="rounded-xl border bg-card p-5 space-y-4">
  <div><h2 className="flex items-center gap-2 font-semibold"><Building2 className="size-5"/> Empresa y sucursales</h2><p className="mt-1 text-sm text-muted-foreground">Administrá las sucursales de una misma empresa. Cada una conserva su caja, clientes, vehículos, órdenes y stock separados.</p></div>
  <div className="grid gap-2 sm:grid-cols-2">
   {(sucursalesQuery.data??[]).map((s)=> <div key={s.taller_id} className="space-y-3 rounded-lg border p-3">
    <div><p className="font-medium">{s.nombre}<span className={"ml-2 rounded-full px-2 py-0.5 text-xs "+(s.activa?"bg-emerald-100 text-emerald-800":"bg-muted text-muted-foreground")}>{s.activa?"Activa":s.archivado_en?"Archivada":"Desactivada"}</span>{s.es_actual?<span className="ml-2 text-xs font-semibold text-primary">Actual</span>:null}</p>
    <p className="text-xs text-muted-foreground">{s.direccion||"Sin dirección"}{s.telefono?" · "+s.telefono:""}</p></div>
    <div className="flex flex-wrap gap-2">
     {s.activa && !s.es_actual && <><Button type="button" size="sm" variant="outline" onClick={()=>void gestionarSucursal("desactivar_sucursal",s.taller_id)}>Desactivar</Button><Button type="button" size="sm" variant="outline" onClick={()=>void gestionarSucursal("archivar_sucursal",s.taller_id)}>Archivar</Button></>}
     {!s.activa && <Button type="button" size="sm" variant="outline" onClick={()=>void gestionarSucursal("reactivar_sucursal",s.taller_id)}>Reactivar</Button>}
     {!s.activa && <Button type="button" size="sm" variant="destructive" onClick={()=>void gestionarSucursal("eliminar_sucursal_definitivamente",s.taller_id)}>Eliminar definitivamente</Button>}
     {s.es_actual && <span className="self-center text-xs text-muted-foreground">Cambiá a otra sucursal antes de desactivar o archivar.</span>}
    </div>
   </div>)}
  </div>
  <form onSubmit={crear} className="grid gap-3 rounded-lg bg-muted/40 p-4 sm:grid-cols-2">
   <div className="sm:col-span-2"><h3 className="font-medium">Agregar sucursal</h3><p className="text-xs text-muted-foreground">La sucursal nueva quedará dentro de esta empresa y los propietarios autorizados tendrán acceso.</p></div>
   <div className="space-y-1"><Label htmlFor="sucursal-nombre">Nombre *</Label><Input id="sucursal-nombre" required minLength={2} maxLength={140} value={nombre} onChange={e=>setNombre(e.target.value)} placeholder="Ej. Sucursal Yerba Buena"/></div>
   <div className="space-y-1"><Label htmlFor="sucursal-direccion">Dirección</Label><Input id="sucursal-direccion" value={direccion} onChange={e=>setDireccion(e.target.value)} placeholder="Dirección de la sucursal"/></div>
   <div className="space-y-1"><Label htmlFor="sucursal-telefono">Teléfono</Label><Input id="sucursal-telefono" value={telefono} onChange={e=>setTelefono(e.target.value)} placeholder="Teléfono de contacto"/></div>
   <div className="flex items-end"><Button type="submit" disabled={creando||nombre.trim().length<2} className="w-full">{creando?<LoaderCircle className="size-4 animate-spin"/>:<Building2 className="size-4"/>}Crear sucursal</Button></div>
  </form>
 </section>;
}
