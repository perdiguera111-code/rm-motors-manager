import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Copy, Link2, Plus, QrCode, RotateCcw, ShieldOff } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type CodigoQR = { id: string; codigo: string; etiqueta: string | null; estado: "disponible" | "asignado" | "desactivado"; vehiculo_id: string | null; created_at: string };
type Vehiculo = { id: string; patente: string; marca: string | null; modelo: string | null };

export const Route = createFileRoute("/_authenticated/panel/codigos-qr")({
  head: () => ({ meta: [{ title: "Inventario QR · R&M Motors" }] }),
  component: CodigosQRPage,
});

function extraerCodigo(raw: string) {
  const value = raw.trim();
  try {
    const url = new URL(value);
    const part = url.pathname.split("/").filter(Boolean).at(-1);
    return part ? decodeURIComponent(part) : value;
  } catch {
    return value;
  }
}

function generarCodigo() {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function CodigosQRPage() {
  const qc = useQueryClient();
  const [codigo, setCodigo] = useState("");
  const [etiqueta, setEtiqueta] = useState("");
  const [asignaciones, setAsignaciones] = useState<Record<string, string>>({});

  const codigos = useQuery({
    queryKey: ["inventario-qr"],
    queryFn: async () => {
      const { data, error } = await supabase.from("codigos_qr").select("id,codigo,etiqueta,estado,vehiculo_id,created_at").order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as CodigoQR[];
    },
  });
  const vehiculos = useQuery({
    queryKey: ["qr-vehiculos"],
    queryFn: async () => {
      const { data, error } = await supabase.from("vehiculos").select("id,patente,marca,modelo").order("patente");
      if (error) throw error;
      return (data ?? []) as Vehiculo[];
    },
  });

  const refrescar = () => qc.invalidateQueries({ queryKey: ["inventario-qr"] });
  const registrar = useMutation({
    mutationFn: async () => {
      const value = extraerCodigo(codigo);
      if (value.length < 16 || value.length > 256) throw new Error("El contenido del QR debe tener entre 16 y 256 caracteres.");
      const { error } = await supabase.from("codigos_qr").insert({ codigo: value, etiqueta: etiqueta.trim() || null });
      if (error) throw new Error(error.code === "23505" ? "Ese código ya está cargado en el inventario." : error.message);
    },
    onSuccess: async () => { setCodigo(""); setEtiqueta(""); await refrescar(); toast.success("Código agregado al inventario."); },
    onError: (error) => toast.error(error instanceof Error ? error.message : "No se pudo guardar el QR."),
  });
  const actualizar = useMutation({
    mutationFn: async ({ id, estado, vehiculo_id }: { id: string; estado: string; vehiculo_id: string | null }) => {
      const { error } = await supabase.from("codigos_qr").update({ estado, vehiculo_id }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: async () => { await refrescar(); toast.success("Inventario QR actualizado."); },
    onError: (error) => toast.error(error instanceof Error ? error.message : "No se pudo actualizar el código."),
  });

  const resumen = useMemo(() => ({
    disponible: (codigos.data ?? []).filter((q) => q.estado === "disponible").length,
    asignado: (codigos.data ?? []).filter((q) => q.estado === "asignado").length,
    desactivado: (codigos.data ?? []).filter((q) => q.estado === "desactivado").length,
  }), [codigos.data]);

  function urlPublica(value: string) {
    return typeof window === "undefined" ? "" : `${window.location.origin}/historial/${encodeURIComponent(value)}`;
  }

  async function copiar(value: string) {
    try { await navigator.clipboard.writeText(urlPublica(value)); toast.success("Enlace copiado."); }
    catch { toast.error("No se pudo copiar el enlace en este dispositivo."); }
  }

  return (
    <div className="space-y-6">
      <div><h1 className="font-display text-2xl font-bold">Inventario de códigos QR</h1><p className="text-sm text-muted-foreground">Cargá códigos preimpresos, asignales vehículos y reutilizalos cuando los necesites.</p></div>
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <Resumen titulo="Disponibles" valor={resumen.disponible} />
        <Resumen titulo="Asignados" valor={resumen.asignado} />
        <Resumen titulo="Desactivados" valor={resumen.desactivado} />
      </div>
      <section className="rounded-xl border bg-card p-4 sm:p-5">
        <h2 className="mb-1 font-semibold">Incorporar código QR</h2>
        <p className="mb-4 text-xs text-muted-foreground">Escaneá el QR con un lector que escriba el contenido en el campo o pegá el identificador. Si el QR contiene un enlace del portal, se toma el último tramo de la dirección.</p>
        <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); registrar.mutate(); }}>
          <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="qr-codigo">Identificador / contenido del QR *</Label><div className="flex gap-2"><Input id="qr-codigo" required minLength={16} maxLength={512} value={codigo} onChange={(e) => setCodigo(e.target.value)} placeholder="Pegá o escaneá el código…" /><Button type="button" variant="outline" onClick={() => setCodigo(generarCodigo())} title="Generar un identificador nuevo"><Plus className="size-4" /><span className="hidden sm:inline">Generar</span></Button></div></div>
          <div className="space-y-1.5"><Label htmlFor="qr-etiqueta">Etiqueta (opcional)</Label><Input id="qr-etiqueta" value={etiqueta} onChange={(e) => setEtiqueta(e.target.value)} placeholder="Ej. Lote de obleas 2026" /></div>
          <Button type="submit" disabled={registrar.isPending}>{registrar.isPending ? "Guardando…" : "Agregar al inventario"}</Button>
        </form>
      </section>
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3"><h2 className="font-semibold">Códigos cargados</h2><span className="text-xs text-muted-foreground">{codigos.data?.length ?? 0} en total</span></div>
        {codigos.isLoading ? <p className="text-sm text-muted-foreground">Cargando inventario…</p> : codigos.isError ? <p className="text-sm text-destructive">No se pudo cargar el inventario.</p> : (codigos.data ?? []).length === 0 ? <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">Todavía no hay códigos QR. Cargá el primero arriba.</div> : (
          <div className="grid gap-3 lg:grid-cols-2">{(codigos.data ?? []).map((q) => {
            const vehiculo = vehiculos.data?.find((v) => v.id === q.vehiculo_id);
            const link = urlPublica(q.codigo);
            return <article key={q.id} className="grid grid-cols-[92px_minmax(0,1fr)] gap-3 rounded-xl border bg-card p-3 sm:p-4">
              <div className="flex flex-col items-center gap-1 rounded-lg bg-white p-2 text-black"><QRCodeSVG value={link || q.codigo} size={76} level="M" /><span className="text-[10px] font-medium">{q.estado}</span></div>
              <div className="min-w-0 space-y-2">
                <div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="truncate font-semibold">{q.etiqueta || "QR sin etiqueta"}</p><p className="break-all font-mono text-[11px] text-muted-foreground">{q.codigo}</p></div><span className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-medium ${q.estado === "asignado" ? "bg-emerald-500/10 text-emerald-700" : q.estado === "disponible" ? "bg-blue-500/10 text-blue-700" : "bg-muted text-muted-foreground"}`}>{q.estado}</span></div>
                {vehiculo && <p className="text-xs text-muted-foreground">Vehículo: <strong>{[vehiculo.patente,vehiculo.marca,vehiculo.modelo].filter(Boolean).join(" · ")}</strong></p>}
                {q.estado === "disponible" ? <div className="flex flex-wrap gap-2"><select aria-label="Vehículo a asignar" value={asignaciones[q.id] ?? ""} onChange={(e) => setAsignaciones((a) => ({ ...a, [q.id]: e.target.value }))} className="h-9 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-xs"><option value="">Seleccionar vehículo…</option>{(vehiculos.data ?? []).map((v) => <option key={v.id} value={v.id}>{v.patente} · {[v.marca,v.modelo].filter(Boolean).join(" ")}</option>)}</select><Button size="sm" disabled={!asignaciones[q.id] || actualizar.isPending} onClick={() => actualizar.mutate({ id: q.id, estado: "asignado", vehiculo_id: asignaciones[q.id] })}><Link2 className="size-3.5" /> Asignar</Button></div> : q.estado === "asignado" ? <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => void copiar(q.codigo)}><Copy className="size-3.5" /> Copiar enlace</Button><Button size="sm" variant="outline" onClick={() => actualizar.mutate({ id: q.id, estado: "disponible", vehiculo_id: null })} disabled={actualizar.isPending}><RotateCcw className="size-3.5" /> Liberar</Button></div> : <Button size="sm" variant="outline" onClick={() => actualizar.mutate({ id: q.id, estado: "disponible", vehiculo_id: null })} disabled={actualizar.isPending}><RotateCcw className="size-3.5" /> Reactivar</Button>}
                {q.estado === "disponible" && <Button size="sm" variant="ghost" className="h-7 px-2 text-xs text-muted-foreground" onClick={() => actualizar.mutate({ id: q.id, estado: "desactivado", vehiculo_id: null })} disabled={actualizar.isPending}><ShieldOff className="size-3" /> Desactivar</Button>}
              </div>
            </article>;
          })}</div>
        )}
      </section>
    </div>
  );
}

function Resumen({ titulo, valor }: { titulo: string; valor: number }) {
  return <div className="rounded-xl border bg-card p-3 sm:p-4"><p className="text-xs text-muted-foreground">{titulo}</p><p className="mt-1 text-xl font-bold tabular-nums">{valor}</p></div>;
}
