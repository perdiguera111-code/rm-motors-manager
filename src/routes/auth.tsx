import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Loader2, Wrench, Mail, Smartphone } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { usePreferencias } from "@/components/PreferenciasProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export const Route = createFileRoute("/auth")({
 head:()=>({meta:[{title:"Ingresar · R&M Motors"},{name:"description",content:"Ingresá o creá la cuenta de tu taller en R&M Motors."}]}),
 component:AuthPage,
});
function AuthPage(){
 const navigate=useNavigate();const {traducir,idioma,setIdioma}=usePreferencias();
 const [email,setEmail]=useState("");const [password,setPassword]=useState("");
 const [nombre,setNombre]=useState("");const [apellido,setApellido]=useState("");const [dni,setDni]=useState("");const [telefonoRegistro,setTelefonoRegistro]=useState("");
 const [cargando,setCargando]=useState(false);const [enviado,setEnviado]=useState(false);
 const [recuperar,setRecuperar]=useState(false);const [telefono,setTelefono]=useState("");
 const [codigo,setCodigo]=useState("");const [smsEnviado,setSmsEnviado]=useState(false);
 async function conTiempo<T>(promise:Promise<T>):Promise<T>{
  return Promise.race([promise,new Promise<never>((_,reject)=>window.setTimeout(()=>reject(new Error("La conexión está tardando demasiado. Revisá internet e intentá otra vez.")),20000))]);
 }
 async function ingresar(e:React.FormEvent){
  e.preventDefault();if(cargando)return;setCargando(true);
  try{const {error}=await conTiempo(supabase.auth.signInWithPassword({email:email.trim(),password}));if(error)throw error;await navigate({to:"/panel"});}
  catch(err){toast.error(err instanceof Error?err.message:"No se pudo iniciar sesión.");}
  finally{setCargando(false);}
 }
 async function registrar(e:React.FormEvent){
  e.preventDefault();if(cargando)return;
  if(!nombre.trim()||!apellido.trim()){toast.error("Ingresá tu nombre y apellido.");return;}
  const dniLimpio=dni.replace(/\\D/g,"");if(!/^\\d{7,8}$/.test(dniLimpio)){toast.error("Ingresá un DNI válido de 7 u 8 números.");return;}
  const telefonoLimpio=telefonoRegistro.trim();if(telefonoLimpio.replace(/\\D/g,"").length<8){toast.error("Ingresá un número de teléfono válido.");return;}
  if(password.length<8){toast.error("Usá una contraseña de al menos 8 caracteres.");return;}setCargando(true);
  try{const {error}=await conTiempo(supabase.auth.signUp({email:email.trim(),password,options:{emailRedirectTo:window.location.origin+"/panel",data:{nombre:nombre.trim(),apellido:apellido.trim(),nombre_completo:`${nombre.trim()} ${apellido.trim()}`,dni:dniLimpio,telefono:telefonoLimpio}}}));if(error)throw error;setEnviado(true);}
  catch(err){toast.error(err instanceof Error?err.message:"No se pudo crear la cuenta.");}
  finally{setCargando(false);}
 }
 async function google(){
  if(cargando)return;setCargando(true);
  try{
   const {data,error}=await supabase.auth.signInWithOAuth({provider:"google",options:{redirectTo:window.location.origin+"/panel",skipBrowserRedirect:true}});
   if(error){if(/unsupported provider|provider is not enabled/i.test(error.message))throw new Error("El acceso con Google todavía no está habilitado en Supabase Auth. Hay que configurar el Client ID y Client Secret de Google en el proyecto de autenticación.");throw error;}
   if(!data.url)throw new Error("Supabase no devolvió la dirección de acceso de Google.");
   const comprobacion=await fetch(data.url,{method:"GET",redirect:"manual",headers:{apikey:import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] ?? ""}});
   if(comprobacion.status>=400){
    const payload=await comprobacion.json().catch(()=>({}));
    const mensaje=String(payload?.msg??payload?.message??"");
    if(/unsupported provider|provider is not enabled/i.test(mensaje))throw new Error("El acceso con Google todavía no está habilitado en Supabase Auth. Hay que configurar el Client ID y Client Secret de Google en el proyecto de autenticación.");
    throw new Error(mensaje||"Google rechazó el inicio de sesión. Revisá la configuración del proveedor.");
   }
   window.location.assign(data.url);
  }catch(err){const mensaje=err instanceof Error?err.message:"No se pudo iniciar con Google.";toast.error(/unsupported provider|provider is not enabled/i.test(mensaje)?"El acceso con Google todavía no está habilitado en Supabase Auth. Hay que configurar el Client ID y Client Secret de Google en el proyecto de autenticación.":mensaje);setCargando(false);}
 }
 async function pedirRecuperacion(e:React.FormEvent){
  e.preventDefault();if(!email.trim()){toast.error("Ingresá el email de tu cuenta.");return;}setCargando(true);
  try{const {error}=await supabase.auth.resetPasswordForEmail(email.trim(),{redirectTo:window.location.origin+"/auth/restablecer"});if(error)throw error;setEnviado(true);toast.success("Si existe una cuenta con ese email, recibirás el enlace de recuperación.");}
  catch(err){toast.error(err instanceof Error?err.message:"No se pudo enviar el enlace.");}
  finally{setCargando(false);}
 }
 async function pedirSms(e:React.FormEvent){
  e.preventDefault();if(!telefono.trim())return;setCargando(true);
  try{const {error}=await supabase.auth.signInWithOtp({phone:telefono.trim(),options:{shouldCreateUser:false}});if(error)throw error;setSmsEnviado(true);toast.success("Si el número está vinculado a una cuenta, recibirás un código SMS.");}
  catch(err){toast.error(err instanceof Error?err.message:"No se pudo enviar el código. Puede que el servicio SMS no esté configurado.");}
  finally{setCargando(false);}
 }
 async function verificarSms(e:React.FormEvent){
  e.preventDefault();if(!codigo.trim())return;setCargando(true);
  try{const {error}=await supabase.auth.verifyOtp({phone:telefono.trim(),token:codigo.trim(),type:"sms"});if(error)throw error;await navigate({to:"/panel"});}
  catch(err){toast.error(err instanceof Error?err.message:"Código incorrecto o vencido.");}
  finally{setCargando(false);}
 }
 if(enviado)return <div className="flex min-h-screen items-center justify-center bg-background px-4"><div className="w-full max-w-md rounded-2xl border bg-card p-6 text-center"><Mail className="mx-auto mb-3 size-9 text-primary"/><h1 className="font-display text-2xl font-bold">Revisá tu correo</h1><p className="mt-2 text-sm text-muted-foreground">Si la dirección corresponde a una cuenta, te enviaremos las instrucciones. Revisá también spam.</p><Button variant="outline" className="mt-6" onClick={()=>{setEnviado(false);setRecuperar(false);}}>Volver</Button></div></div>;
 return <div className="grid min-h-screen bg-background lg:grid-cols-2">
  <div className="hidden flex-col justify-between bg-sidebar p-12 text-sidebar-foreground lg:flex"><Link to="/" className="flex items-center gap-2 font-display text-xl font-bold text-sidebar-accent-foreground"><Wrench className="size-5 text-sidebar-primary"/> R&M Motors</Link><div><h2 className="font-display text-4xl font-bold leading-tight text-sidebar-accent-foreground">Tu taller, ordenado.<br/>Desde el celu o la compu.</h2><p className="mt-4 max-w-md">Órdenes de trabajo, clientes, vehículos, presupuestos, QR y administración en un solo lugar.</p></div><p className="text-sm">Hecho para talleres de Argentina.</p></div>
  <div className="flex items-center justify-center px-4 py-10"><div className="w-full max-w-sm">
   <Link to="/" className="mb-8 flex items-center gap-2 font-display text-xl font-bold lg:hidden"><Wrench className="size-5 text-primary"/> R&M Motors</Link>
   {recuperar?<div className="space-y-4"><h1 className="font-display text-2xl font-bold">Recuperar acceso</h1><p className="text-sm text-muted-foreground">Podés recuperar la contraseña por correo o volver a entrar con un teléfono que hayas verificado previamente.</p><form className="space-y-3" onSubmit={pedirRecuperacion}><Label htmlFor="rec-email">Email de la cuenta</Label><Input id="rec-email" type="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="tu@email.com"/><Button className="w-full" type="submit" disabled={cargando}>{cargando&&<Loader2 className="size-4 animate-spin"/>}Enviar enlace de recuperación</Button></form><div className="rounded-xl border p-4"><h2 className="flex items-center gap-2 font-semibold"><Smartphone className="size-4"/> ¿Olvidaste también el correo?</h2><p className="my-2 text-xs text-muted-foreground">Ingresá con el número que vinculaste y verificaste en Configuración. Una vez dentro podrás consultar tu email de cuenta.</p><form className="space-y-2" onSubmit={pedirSms}><Input type="tel" required placeholder="+5493815555555" value={telefono} onChange={e=>setTelefono(e.target.value)}/><Button className="w-full" type="submit" variant="outline" disabled={cargando}>Enviar código SMS</Button></form>{smsEnviado&&<form className="mt-3 space-y-2" onSubmit={verificarSms}><Input inputMode="numeric" autoComplete="one-time-code" placeholder="Código de 6 dígitos" value={codigo} onChange={e=>setCodigo(e.target.value)}/><Button className="w-full" type="submit" disabled={cargando}>Verificar e ingresar</Button></form>}</div><Button variant="ghost" className="w-full" onClick={()=>setRecuperar(false)}>Volver a ingresar</Button></div>
   :<><h1 className="font-display text-2xl font-bold">{traducir("Bienvenido a R&M Motors")}</h1><p className="mb-6 mt-1 text-sm text-muted-foreground">Ingresá a tu taller o creá una cuenta nueva.</p><Button type="button" variant="outline" className="mb-4 w-full" size="lg" disabled={cargando} onClick={()=>void google()}><Mail className="size-4"/> {traducir("Continuar con Google")}</Button><div className="mb-5 flex items-center gap-3 text-xs text-muted-foreground"><div className="h-px flex-1 bg-border"/><span>o con tu correo</span><div className="h-px flex-1 bg-border"/></div>
    <Tabs defaultValue="ingresar"><TabsList className="mb-6 grid w-full grid-cols-2"><TabsTrigger value="ingresar">{traducir("Ingresar")}</TabsTrigger><TabsTrigger value="registro">{traducir("Crear cuenta")}</TabsTrigger></TabsList>
     <TabsContent value="ingresar"><form onSubmit={ingresar} className="space-y-4"><div className="space-y-2"><Label htmlFor="login-email">{traducir("Email")}</Label><Input id="login-email" type="email" required autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)}/></div><div className="space-y-2"><Label htmlFor="login-pass">{traducir("Contraseña")}</Label><Input id="login-pass" type="password" required autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/></div><button type="button" onClick={()=>setRecuperar(true)} className="text-sm text-primary underline">{traducir("¿Olvidaste tu contraseña o correo?")}</button><Button type="submit" className="w-full" size="lg" disabled={cargando}>{cargando&&<Loader2 className="size-4 animate-spin"/>}Ingresar</Button></form></TabsContent>
     <TabsContent value="registro"><form onSubmit={registrar} className="space-y-4"><div className="grid grid-cols-1 gap-3 sm:grid-cols-2"><div className="space-y-2"><Label htmlFor="signup-nombre">Nombre</Label><Input id="signup-nombre" required autoComplete="given-name" value={nombre} onChange={e=>setNombre(e.target.value)} placeholder="Tu nombre"/></div><div className="space-y-2"><Label htmlFor="signup-apellido">Apellido</Label><Input id="signup-apellido" required autoComplete="family-name" value={apellido} onChange={e=>setApellido(e.target.value)} placeholder="Tu apellido"/></div></div><div className="space-y-2"><Label htmlFor="signup-dni">DNI</Label><Input id="signup-dni" required inputMode="numeric" autoComplete="off" value={dni} onChange={e=>setDni(e.target.value.replace(/[^0-9.\\-]/g,""))} placeholder="Sin puntos"/></div><div className="space-y-2"><Label htmlFor="signup-telefono">Número de teléfono</Label><Input id="signup-telefono" type="tel" required autoComplete="tel" value={telefonoRegistro} onChange={e=>setTelefonoRegistro(e.target.value)} placeholder="+54 9 381..."/></div><div className="space-y-2"><Label htmlFor="signup-email">{traducir("Email")}</Label><Input id="signup-email" type="email" required autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)}/></div><div className="space-y-2"><Label htmlFor="signup-pass">{traducir("Contraseña")}</Label><Input id="signup-pass" type="password" required minLength={8} autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)}/><p className="text-xs text-muted-foreground">Mínimo 8 caracteres.</p></div><div className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm"><p className="font-medium">Prueba gratuita · Sin pago obligatorio</p><p className="mt-1 text-muted-foreground">No necesitás tarjeta ni pagar para crear tu cuenta. Podés elegir un plan más adelante.</p></div><Button type="submit" className="w-full" size="lg" disabled={cargando}>{cargando&&<Loader2 className="size-4 animate-spin"/>}Crear cuenta</Button></form></TabsContent>
    </Tabs><p className="mt-5 text-center text-xs text-muted-foreground">Al continuar aceptás usar tus datos sólo para gestionar el acceso y el taller.</p></>}
  </div></div>
 </div>;
}
