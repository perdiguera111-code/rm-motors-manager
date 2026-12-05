import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ImagePlus, Loader2, Save, Settings } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { miTallerQuery } from "@/lib/taller";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authenticated/panel/configuracion")({
  head: () => ({ meta: [{ title: "Configuración del Taller · R&M Motors" }] }),
  component: ConfiguracionPage,
});

function ConfiguracionPage() {
  const { data: taller } = useSuspenseQuery(miTallerQuery);
  const qc = useQueryClient();
  const [nombre, setNombre] = useState(taller?.nombre ?? "");
  const [telefono, setTelefono] = useState(taller?.telefono ?? "");
  const [direccion, setDireccion] = useState(taller?.direccion ?? "");
  const [logo, setLogo] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(taller?.logoUrl ?? null);

  useEffect(() => {
    if (!logo) setPreview(taller?.logoUrl ?? null);
  }, [taller?.logoUrl, logo]);

  const guardar = useMutation({
    mutationFn: async () => {
      if (!taller) throw new Error("No encontramos el taller.");
      if (taller.rol !== "dueno") throw new Error("Solo el dueño del taller puede modificar estos datos.");
      if (!nombre.trim()) throw new Error("El nombre del taller es obligatorio.");
      let logoPath: string | null | undefined;
      if (logo) {
        const { data: auth } = await supabase.auth.getUser();
        if (!auth.user) throw new Error("La sesión venció. Volvé a ingresar.");
        const extension = logo.name.split(".").pop()?.toLowerCase() || "png";
        logoPath = `${auth.user.id}/logo-${crypto.randomUUID()}.${extension}`;
        const { error } = await supabase.storage.from("logos").upload(logoPath, logo, { contentType: logo.type });
        if (error) throw new Error("No se pudo subir el logo: " + error.message);
      }
      const cambios = {
        nombre: nombre.trim(),
        telefono: telefono.trim() || null,
        direccion: direccion.trim() || null,
        ...(logoPath ? { logo_url: logoPath } : {}),
      };
      const { error } = await supabase.from("talleres").update(cambios).eq("id", taller.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: miTallerQuery.queryKey });
      setLogo(null);
      toast.success("Datos del taller actualizados.");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "No se pudo guardar la configuración."),
  });

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div><h1 className="font-display text-2xl font-bold">Configuración del taller</h1><p className="text-sm text-muted-foreground">Mantené actualizados los datos que aparecen en el panel, las obleas y el portal público.</p></div>
      <form className="space-y-5 rounded-xl border bg-card p-4 sm:p-6" onSubmit={(event) => { event.preventDefault(); guardar.mutate(); }}>
        <div className="flex items-center gap-4">
          <label className="grid size-20 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-xl border-2 border-dashed bg-muted text-muted-foreground hover:border-primary">
            {preview ? <img src={preview} alt="Vista previa del logo" className="size-full object-cover" /> : <ImagePlus className="size-6" />}
            <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" aria-label="Cambiar logo del taller" onChange={(event) => {
              const file = event.target.files?.[0] ?? null;
              if (file && file.size > 5 * 1024 * 1024) { toast.error("El logo debe pesar menos de 5 MB."); return; }
              setLogo(file);
              setPreview(file ? URL.createObjectURL(file) : taller?.logoUrl ?? null);
            }} />
          </label>
          <div className="text-sm"><p className="font-medium">Logo del taller</p><p className="text-muted-foreground">PNG, JPG o WebP. Máximo 5 MB.</p><p className="mt-1 text-xs text-muted-foreground">El logo se almacena en un espacio privado.</p></div>
        </div>
        <div className="space-y-1.5"><Label htmlFor="config-nombre">Nombre del taller *</Label><Input id="config-nombre" required value={nombre} onChange={(e) => setNombre(e.target.value)} /></div>
        <div className="space-y-1.5"><Label htmlFor="config-telefono">Teléfono / WhatsApp</Label><Input id="config-telefono" type="tel" value={telefono} onChange={(e) => setTelefono(e.target.value)} /></div>
        <div className="space-y-1.5"><Label htmlFor="config-direccion">Dirección</Label><Input id="config-direccion" value={direccion} onChange={(e) => setDireccion(e.target.value)} /></div>
        <Button type="submit" className="w-full" disabled={guardar.isPending}>{guardar.isPending ? <><Loader2 className="size-4 animate-spin" /> Guardando…</> : <><Save className="size-4" /> Guardar cambios</>}</Button>
      </form>
      <div className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground"><Settings className="mb-2 size-5" /><p className="font-medium text-foreground">Datos del taller protegidos</p><p>Los cambios se aplican únicamente a tu taller. Los clientes y vehículos de otros talleres permanecen aislados.</p></div>
    </div>
  );
}
