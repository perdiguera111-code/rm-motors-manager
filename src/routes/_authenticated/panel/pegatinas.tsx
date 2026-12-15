import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { Printer, Tags, QrCode } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { supabase } from "@/integrations/supabase/client";
import { miTallerQuery } from "@/lib/taller";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authenticated/panel/pegatinas")({
  head: () => ({ meta: [{ title: "Pegatinas · R&M Motors" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(miTallerQuery),
  component: PegatinasPage,
});

type TipoPegatina = "distribucion" | "service" | "aceite" | "otros" | "qr";
type Vehiculo = { id: string; patente: string; marca: string | null; modelo: string | null; anio: number | null; qr_token: string | null; foto_path: string | null };

const TITULOS: Record<TipoPegatina, string> = {
  distribucion: "Control de distribución",
  service: "Próximo service",
  aceite: "Cambio de aceite",
  otros: "Mantenimiento realizado",
  qr: "Identidad e historial del vehículo",
};

function PegatinasPage() {
  const { data: taller } = useSuspenseQuery(miTallerQuery);
  const [tipo, setTipo] = useState<TipoPegatina>("service");
  const [vehiculoId, setVehiculoId] = useState("");
  const [fecha, setFecha] = useState(new Date().toLocaleDateString("en-CA"));
  const [kilometraje, setKilometraje] = useState("");
  const [proximoKm, setProximoKm] = useState("");
  const [proximaFecha, setProximaFecha] = useState("");
  const [detalle, setDetalle] = useState("");
  const [color, setColor] = useState("#111827");
  const vehiculos = useQuery({
    queryKey: ["pegatinas-vehiculos", taller?.id],
    enabled: !!taller?.id,
    queryFn: async (): Promise<Vehiculo[]> => {
      const { data, error } = await supabase.from("vehiculos").select("id,patente,marca,modelo,anio,qr_token,foto_path").eq("taller_id", taller!.id).order("patente");
      if (error) throw error;
      return (data ?? []) as Vehiculo[];
    },
  });
  const vehiculo = useMemo(() => (vehiculos.data ?? []).find((v) => v.id === vehiculoId) ?? null, [vehiculos.data, vehiculoId]);
  const urlQr = vehiculo?.qr_token ? `${typeof window !== "undefined" ? window.location.origin : ""}/historial/${vehiculo.qr_token}` : "";
  const fotoQr = useQuery({ queryKey: ["pegatinas-foto", vehiculo?.id, vehiculo?.foto_path], enabled: Boolean(vehiculo?.foto_path), queryFn: async () => { const { data, error } = await supabase.storage.from("vehicle-photos").createSignedUrl(vehiculo!.foto_path!, 60 * 60); if (error) throw error; return data.signedUrl; } });

  return <div className="space-y-5">
    <style>{`@page { size: auto; margin: 8mm; } @media print { body * { visibility: hidden !important; } .pegatina-print, .pegatina-print * { visibility: visible !important; } .pegatina-print { display: block !important; position: absolute; inset: 0 auto auto 0; width: 100%; } .no-print { display: none !important; } }`}</style>
    <header className="no-print"><h1 className="font-display text-2xl font-bold">Pegatinas</h1><p className="text-sm text-muted-foreground">Diseñá, personalizá y imprimí recordatorios de mantenimiento con la identidad de tu taller.</p></header>
    <section className="no-print grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-2">
      <div className="space-y-1"><Label htmlFor="tipo-pegatina">Tipo de pegatina</Label><select id="tipo-pegatina" className="h-10 w-full rounded-md border bg-background px-3" value={tipo} onChange={(e) => setTipo(e.target.value as TipoPegatina)}><option value="distribucion">Distribución</option><option value="service">Service / mantenimiento</option><option value="aceite">Cambio de aceite</option><option value="otros">Otros servicios</option><option value="qr">Porta QR del historial</option></select></div>
      <div className="space-y-1"><Label htmlFor="vehiculo-pegatina">Vehículo</Label><select id="vehiculo-pegatina" className="h-10 w-full rounded-md border bg-background px-3" value={vehiculoId} onChange={(e) => setVehiculoId(e.target.value)}><option value="">Elegir vehículo…</option>{(vehiculos.data ?? []).map((v) => <option key={v.id} value={v.id}>{v.patente} · {[v.marca,v.modelo].filter(Boolean).join(" ")}</option>)}</select></div>
      <div className="space-y-1"><Label htmlFor="color-pegatina">Color de identidad</Label><select id="color-pegatina" className="h-10 w-full rounded-md border bg-background px-3" value={color} onChange={(e) => setColor(e.target.value)}><option value="#111827">Negro grafito</option><option value="#b91c1c">Rojo</option><option value="#1d4ed8">Azul</option><option value="#047857">Verde</option><option value="#7c3aed">Violeta</option></select></div>
      {tipo !== "qr" && <>
        <div className="space-y-1"><Label htmlFor="fecha-pegatina">Fecha del trabajo</Label><Input id="fecha-pegatina" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)}/></div>
        <div className="space-y-1"><Label htmlFor="km-pegatina">Kilometraje actual</Label><Input id="km-pegatina" inputMode="numeric" type="number" min="0" value={kilometraje} onChange={(e) => setKilometraje(e.target.value)} placeholder="Ej. 120000"/></div>
        <div className="space-y-1"><Label htmlFor="proximo-km">Próximo kilometraje</Label><Input id="proximo-km" inputMode="numeric" type="number" min="0" value={proximoKm} onChange={(e) => setProximoKm(e.target.value)} placeholder="Ej. 130000"/></div>
        <div className="space-y-1"><Label htmlFor="proxima-fecha">Próxima fecha (opcional)</Label><Input id="proxima-fecha" type="date" value={proximaFecha} onChange={(e) => setProximaFecha(e.target.value)}/></div>
        <div className="space-y-1 sm:col-span-2"><Label htmlFor="detalle-pegatina">Detalle / aceite / repuestos (opcional)</Label><Input id="detalle-pegatina" value={detalle} onChange={(e) => setDetalle(e.target.value)} placeholder="Ej. 10W-40, filtro de aceite…"/></div>
      </>}
      {tipo === "qr" && <p className="text-sm text-muted-foreground sm:col-span-2">Elegí un vehículo que ya tenga un QR asignado. La etiqueta llevará al historial público de ese vehículo.</p>}
    </section>

    <section className="space-y-3">
      <div className="no-print flex flex-wrap items-center justify-between gap-2"><div><h2 className="font-semibold">Vista previa</h2><p className="text-xs text-muted-foreground">Se imprime con el nombre y logo de la sucursal activa.</p></div><Button onClick={() => window.print()} disabled={tipo === "qr" && !vehiculo?.qr_token}><Printer className="size-4"/> Imprimir pegatina</Button></div>
      <div className="pegatina-print mx-auto w-full max-w-[440px] rounded-2xl border-2 bg-white p-5 text-center text-neutral-950 shadow-sm" style={{ borderColor: color }}>
        <div className="flex items-center justify-center gap-3 border-b border-neutral-300 pb-3" style={{ borderColor: color }}>
          {taller?.logoUrl ? <img src={taller.logoUrl} alt={`Logo de ${taller.nombre}`} className="size-12 rounded-lg object-contain"/> : <div className="grid size-12 place-items-center rounded-lg text-white" style={{ backgroundColor: color }}><Tags className="size-6"/></div>}
          <div className="text-left"><p className="font-display text-lg font-black leading-tight">{taller?.nombre}</p><p className="text-xs font-semibold uppercase tracking-widest text-neutral-600">Servicio y mantenimiento</p></div>
        </div>
        <h2 className="mt-4 text-xl font-black uppercase" style={{ color }}>{TITULOS[tipo]}</h2>
        {tipo === "qr" ? <div className="mt-4 space-y-3">
          {vehiculo?.qr_token ? <>{fotoQr.data && <img src={fotoQr.data} alt={`Foto de ${vehiculo.patente}`} className="mx-auto mb-3 max-h-36 w-full rounded-lg object-contain"/>}<QRCodeSVG value={urlQr} size={210} level="M" marginSize={2}/><p className="font-mono text-2xl font-black tracking-widest">{vehiculo.patente}</p><p className="font-semibold">{[vehiculo.marca,vehiculo.modelo,vehiculo.anio].filter(Boolean).join(" ")}</p><p className="text-xs">Escaneá para consultar el historial de servicio y garantías.</p></> : <div className="rounded-xl border border-dashed border-neutral-400 p-8 text-sm text-neutral-500"><QrCode className="mx-auto mb-2 size-8"/>Seleccioná un vehículo con QR asignado.</div>}
        </div> : <div className="mt-4 space-y-3 text-left">
          <p className="text-center font-mono text-xl font-black tracking-widest">{vehiculo?.patente || "PATENTE"}</p>
          <p className="text-center text-sm font-semibold">{[vehiculo?.marca,vehiculo?.modelo].filter(Boolean).join(" ") || "Vehículo"}</p>
          <div className="grid grid-cols-2 gap-3 rounded-lg border border-neutral-300 p-3 text-sm"><div><p className="text-xs text-neutral-500">Fecha</p><b>{fecha || "—"}</b></div><div><p className="text-xs text-neutral-500">Kilometraje</p><b>{kilometraje ? `${Number(kilometraje).toLocaleString("es-AR")} km` : "—"}</b></div><div><p className="text-xs text-neutral-500">Próximo km</p><b>{proximoKm ? `${Number(proximoKm).toLocaleString("es-AR")} km` : "—"}</b></div><div><p className="text-xs text-neutral-500">Próxima fecha</p><b>{proximaFecha || "—"}</b></div></div>
          {detalle && <p className="rounded-lg bg-neutral-100 p-3 text-sm">{detalle}</p>}
          <p className="pt-1 text-center text-xs font-bold uppercase tracking-wider">Conservá esta etiqueta · R&M Motors</p>
        </div>}
      </div>
    </section>
  </div>;
}
