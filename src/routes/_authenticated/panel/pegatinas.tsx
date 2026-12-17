import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Printer, Tags, QrCode, Cog, Droplets, Filter, Wrench, CarFront } from "lucide-react";
import { miTallerQuery } from "@/lib/taller";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authenticated/panel/pegatinas")({
  head: () => ({ meta: [{ title: "Pegatinas y tarjetas · R&M Motors" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(miTallerQuery),
  component: PegatinasPage,
});

type TipoPlantilla = "distribucion" | "service" | "aceite" | "otros" | "tarjeta" | "qr";
const TITULOS: Record<TipoPlantilla, string> = {
  distribucion: "Control de distribución",
  service: "Service / mantenimiento",
  aceite: "Cambio de aceite",
  otros: "Mantenimiento realizado",
  tarjeta: "Ficha de mantenimiento del vehículo",
  qr: "Este vehículo tiene historial digital",
};

function PegatinasPage() {
  const { data: taller } = useSuspenseQuery(miTallerQuery);
  const [tipo, setTipo] = useState<TipoPlantilla>("tarjeta");
  const [copias, setCopias] = useState("6");
  const [color, setColor] = useState("#b91c1c");

  const cantidad = Math.min(24, Math.max(1, Number.parseInt(copias, 10) || 1));
  const campos = tipo === "distribucion"
    ? ["Patente: ____________________", "Kit / correa: __________________", "Tensores / bomba: ______________", "Fecha: ____ / ____ / ______", "Kilometraje: ______________ km", "Próximo control: ____________"]
    : tipo === "service"
      ? ["Patente: ____________________", "Aceite / viscosidad: ____________", "Filtro de aceite: ______________", "Filtro de aire: _________________", "Filtro combustible / habitáculo: ______", "Próximo service: ____________"]
      : tipo === "aceite"
        ? ["Patente: ____________________", "Aceite: _____________________", "Cantidad: ____________________", "Filtro: ______________________", "Fecha: ____ / ____ / ______", "Kilometraje: ______________ km", "Próximo cambio: _____________"]
        : tipo === "otros"
          ? ["Patente: ____________________", "Trabajo realizado: ___________", "Fecha: ____ / ____ / ______", "Kilometraje: ______________ km", "Próximo control: ____________"]
          : ["Patente: ____________________", "Marca / modelo: ______________", "Fecha del servicio: ____/____/____", "Kilometraje: ______________ km", "Próximo service: ____________"];
  const Icono = tipo === "distribucion" ? Cog : tipo === "service" ? Filter : tipo === "aceite" ? Droplets : tipo === "otros" ? Wrench : tipo === "qr" ? QrCode : CarFront;

  return <div className="space-y-5">
    <style>{`@page { size: A4; margin: 7mm; } @media print { body * { visibility: hidden !important; } .plantillas-print, .plantillas-print * { visibility: visible !important; } .plantillas-print { display: grid !important; position: absolute; inset: 0; width: 100%; grid-template-columns: repeat(2,minmax(0,1fr)); align-items: start; gap: 4mm; } .no-print { display: none !important; } .plantilla { break-inside: avoid; box-shadow: none !important; width: 100% !important; max-width: none !important; margin: 0 !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; } .plantilla * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; } }`}</style>
    <header className="no-print"><h1 className="font-display text-2xl font-bold">Pegatinas y tarjetas</h1><p className="text-sm text-muted-foreground">Plantillas genéricas para imprimir en cantidad y completar a mano. No se vinculan a un vehículo.</p></header>
    <section className="no-print grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-3">
      <div className="space-y-1"><Label htmlFor="tipo-plantilla">Plantilla</Label><select id="tipo-plantilla" className="h-10 w-full rounded-md border bg-background px-3" value={tipo} onChange={(e) => setTipo(e.target.value as TipoPlantilla)}><option value="tarjeta">Tarjeta de mantenimiento</option><option value="service">Próximo service</option><option value="distribucion">Distribución</option><option value="aceite">Cambio de aceite</option><option value="otros">Otros servicios</option><option value="qr">Porta-QR explicativo</option></select></div>
      <div className="space-y-1"><Label htmlFor="copias-plantilla">Cantidad de copias (1 a 24)</Label><Input id="copias-plantilla" type="number" min="1" max="24" value={copias} onChange={(e) => setCopias(e.target.value)} /></div>
      <div className="space-y-1"><Label htmlFor="color-plantilla">Color del taller</Label><select id="color-plantilla" className="h-10 w-full rounded-md border bg-background px-3" value={color} onChange={(e) => setColor(e.target.value)}><option value="#111827">Negro grafito</option><option value="#b91c1c">Rojo</option><option value="#1d4ed8">Azul</option><option value="#047857">Verde</option><option value="#7c3aed">Violeta</option></select></div>
      <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-muted-foreground">Se imprimen {cantidad} unidades por tanda, distribuidas en una hoja A4 o en varias si hace falta.</p><Button onClick={() => window.print()}><Printer className="size-4" /> Imprimir {cantidad} copias</Button></div>
    </section>
    <section className="plantillas-print grid grid-cols-1 gap-3 sm:grid-cols-2">
      {Array.from({ length: cantidad }, (_, index) => <article key={index} className="plantilla mx-auto w-full max-w-[440px] overflow-hidden rounded-xl border-2 bg-white text-neutral-950 shadow-md" style={{ borderColor: color }}>
        <header className="flex items-center gap-3 bg-[#111827] px-3 py-3 text-white">
          {taller?.logoUrl ? <img src={taller.logoUrl} alt="Logo del taller" className="size-11 shrink-0 rounded-lg bg-white object-contain p-1" /> : <div className="grid size-11 shrink-0 place-items-center rounded-lg bg-red-700"><Tags className="size-6" /></div>}
          <div className="min-w-0 flex-1"><p className="truncate text-sm font-black tracking-wide">R&M MOTORS <span className="text-red-400">TUCUMÁN</span></p><p className="truncate text-[10px] font-semibold text-white/80">{taller?.nombre || "Taller mecánico"}</p><p className="text-[8px] uppercase tracking-[0.18em] text-white/60">Donde la pasión y la confianza se encuentran</p></div>
          <div className="grid size-9 shrink-0 place-items-center rounded-lg border border-white/20 bg-white/5"><Icono className="size-5 text-white" /></div>
        </header>
        <div className="h-1.5" style={{ backgroundColor: color }} />
        <div className="relative space-y-3 p-4" style={{ backgroundImage: "repeating-linear-gradient(135deg, rgba(17,24,39,.025) 0, rgba(17,24,39,.025) 1px, transparent 1px, transparent 8px)" }}>
          <div className="flex items-center gap-2 border-b border-neutral-200 pb-2"><div className="grid size-8 place-items-center rounded-lg text-white" style={{ backgroundColor: color }}><Icono className="size-4" /></div><div><p className="text-[8px] font-bold uppercase tracking-[0.2em] text-neutral-500">Control técnico</p><h2 className="text-sm font-black uppercase tracking-wide">{TITULOS[tipo]}</h2></div></div>
          {tipo === "qr" ? <div className="grid grid-cols-[1fr_1.2fr] items-center gap-3">
            <div className="grid aspect-square place-items-center rounded-lg border-2 border-dashed border-neutral-400 bg-neutral-50 p-2 text-center"><QrCode className="size-10 text-neutral-500" /><span className="text-[9px] font-black uppercase">Pegá aquí el QR del vehículo</span></div>
            <div className="space-y-2 text-[10px] leading-snug"><p className="font-black">ESCANEÁ ESTE QR CON LA CÁMARA DEL CELULAR.</p><p>Consultá la información e historial del vehículo, los trabajos realizados, el estado del servicio y la garantía disponible que el taller haya habilitado.</p><p className="font-semibold">Mantené este porta-QR visible y adherido al vehículo.</p></div>
          </div> : <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-[10px] font-semibold">{campos.map((campo) => <p key={campo} className="border-b border-dashed border-neutral-300 pb-1">{campo}</p>)}{tipo === "tarjeta" && <p className="col-span-2 border-b border-dashed border-neutral-300 pb-1">Observaciones: __________________________________</p>}</div>}
          <footer className="flex items-center justify-between gap-2 border-t border-neutral-300 pt-2 text-[8px] font-bold uppercase tracking-wide text-neutral-600"><span>{taller?.telefono || "Contacto del taller"}</span><span className="text-right" style={{ color }}>R&M · SERVICIO AUTOMOTOR</span></footer>
        </div>
      </article>)}
    </section>
  </div>;
}
