import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { LockKeyhole, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route=createFileRoute("/auth/restablecer")({head:()=>({meta:[{title:"Restablecer contraseña · R&M Motors"}]}),component:Restablecer});
function Restablecer(){
 const navigate=useNavigate();const [password,setPassword]=useState("");const [confirmar,setConfirmar]=useState("");const [guardando,setGuardando]=useState(false);
 async function submit(e:React.FormEvent){e.preventDefault();if(password.length<8){toast.error("La contraseña debe tener al menos 8 caracteres.");return;}if(password!==confirmar){toast.error("Las contraseñas no coinciden.");return;}setGuardando(true);try{const {data}=await supabase.auth.getSession();if(!data.session)throw new Error("El enlace venció o ya fue utilizado. Solicitá uno nuevo.");const {error}=await supabase.auth.updateUser({password});if(error)throw error;toast.success("Contraseña actualizada.");await navigate({to:"/panel"});}catch(err){toast.error(err instanceof Error?err.message:"No se pudo actualizar la contraseña.");}finally{setGuardando(false);}}
 return <div className="flex min-h-screen items-center justify-center bg-background px-4"><form onSubmit={submit} className="w-full max-w-md space-y-4 rounded-2xl border bg-card p-6"><LockKeyhole className="size-8 text-primary"/><h1 className="font-display text-2xl font-bold">Elegí una contraseña nueva</h1><p className="text-sm text-muted-foreground">Ingresá una contraseña segura para volver a entrar a R&M Motors.</p><div className="space-y-2"><Label htmlFor="new-password">Nueva contraseña</Label><Input id="new-password" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={e=>setPassword(e.target.value)}/></div><div className="space-y-2"><Label htmlFor="confirm-password">Repetir contraseña</Label><Input id="confirm-password" type="password" autoComplete="new-password" minLength={8} required value={confirmar} onChange={e=>setConfirmar(e.target.value)}/></div><Button className="w-full" type="submit" disabled={guardando}>{guardando?<Loader2 className="size-4 animate-spin"/>:"Guardar contraseña"}</Button></form></div>;
}
