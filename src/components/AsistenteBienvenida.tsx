import { useEffect, useState } from "react";
import { BellRing, Check } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

export function AsistenteBienvenida({ tallerId, nombreTaller }: { tallerId: string; nombreTaller: string }) {
  const [abierta, setAbierta] = useState(false);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    let vigente = true;
    void supabase.auth.getUser().then(({ data, error }) => {
      if (!vigente || error || !data.user) return;
      const vistos = data.user.user_metadata?.["rm_asistente_bienvenida"] ?? {};
      if (vistos[tallerId] !== true) setAbierta(true);
    }).catch(() => undefined);
    return () => { vigente = false; };
  }, [tallerId]);

  async function cerrar() {
    setGuardando(true);
    try {
      const { data, error } = await supabase.auth.getUser();
      if (error) throw error;
      if (!data.user) throw new Error("Sesión no disponible");
      const vistos = data.user.user_metadata?.["rm_asistente_bienvenida"] ?? {};
      const { error: guardarError } = await supabase.auth.updateUser({
        data: { ...data.user.user_metadata, rm_asistente_bienvenida: { ...vistos, [tallerId]: true } },
      });
      if (guardarError) throw guardarError;
      setAbierta(false);
    } catch {
      // Se permite cerrar el aviso aunque no se pueda guardar la preferencia.
      setAbierta(false);
    } finally {
      setGuardando(false);
    }
  }

  if (!abierta) return null;
  return (
    <div className="fixed inset-0 z-[110] flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <section role="dialog" aria-modal="true" aria-labelledby="asistente-bienvenida-titulo" className="w-full max-w-md rounded-t-2xl border bg-card p-5 text-card-foreground shadow-2xl sm:rounded-2xl sm:p-6">
        <div className="mb-4 flex items-center gap-3">
          <div className="grid size-11 place-items-center rounded-xl bg-primary text-primary-foreground"><BellRing className="size-5" /></div>
          <div><p className="text-xs font-semibold uppercase tracking-wide text-primary">{nombreTaller} Asistente</p><h2 id="asistente-bienvenida-titulo" className="font-display text-xl font-bold">¡Tu taller, siempre organizado!</h2></div>
        </div>
        <p className="text-sm leading-6 text-muted-foreground">Te ayudamos a recordar turnos, tareas y avisos importantes. El Asistente revisa los datos que ya registraste para que no se te escape ningún detalle.</p>
        <p className="mt-3 rounded-xl bg-muted/70 p-3 text-sm">Por ahora funciona con reglas automáticas y datos reales del taller. No es un chat de IA ni realiza acciones sin tu autorización.</p>
        <button type="button" onClick={() => void cerrar()} disabled={guardando} className="mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-60">
          <Check className="size-4" /> Entendido
        </button>
      </section>
    </div>
  );
}
