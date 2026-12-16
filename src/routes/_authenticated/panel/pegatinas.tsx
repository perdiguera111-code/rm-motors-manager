import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Printer, Tags, QrCode } from "lucide-react";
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
  const [color, setColor] = useState("#111827");

  const cantidad = Math.min(24, Math.max(1, Number.parseInt(copias, 10) || 1));
  const campos = tipo === "distribucion"
    ? ["Patente: ____________________", "Vehículo: ___________________", "Fecha: ____ / ____ / ______", "Kilometraje: ______________ km", "Próximo control: ____________"]
    : tipo === "aceite"
      ? ["Patente: ____________________", "Aceite: _____________________", "Filtro: ______________________", "Kilometraje: ______________ km", "Próximo cambio: _____________"]
      : tipo === "otros"
        ? ["Patente: ____________________", "Trabajo realizado: ___________", "Fecha: ____ / ____ / ______", "Kilometraje: ______________ km", "Próximo control: ____________"]
        : ["Patente: ____________________", "Marca / modelo: ______________", "Fecha del servicio: ____/____/____", "Kilometraje: ______________ km", "Próximo service: ____________"];

  return <div className="space-y-5">
    <style>{`@page { size: A4; margin: 8mm; } @media print { body * { visibility: hidden !important; } .plantillas-print, .plantillas-print * { visibility: visible !important; } .plantillas-print { display: grid !important; position: absolute; inset: 0; width: 100%; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 5mm; } .no-print { display: none !important; } .plantilla { break-inside: avoid; box-shadow: none !important; } }`}</style>
    <header className="no-print"><h1 className="font-display text-2xl font-bold">Pegatinas y tarjetas</h1><p className="text-sm text-muted-foreground">Plantillas genéricas para imprimir en cantidad y completar a mano. No se vinculan a un vehículo.</p></header>
    <section className="no-print grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-3">
      <div className="space-y-1"><Label htmlFor="tipo-plantilla">Plantilla</Label><select id="tipo-plantilla" className="h-10 w-full rounded-md border bg-background px-3" value={tipo} onChange={(e) => setTipo(e.target.value as TipoPlantilla)}><option value="tarjeta">Tarjeta de mantenimiento</option><option value="service">Próximo service</option><option value="distribucion">Distribución</option><option value="aceite">Cambio de aceite</option><option value="otros">Otros servicios</option><option value="qr">Porta-QR explicativo</option></select></div>
      <div className="space-y-1"><Label htmlFor="copias-plantilla">Cantidad de copias (1 a 24)</Label><Input id="copias-plantilla" type="number" min="1" max="24" value={copias} onChange={(e) => setCopias(e.target.value)} /></div>
      <div className="space-y-1"><Label htmlFor="color-plantilla">Color del taller</Label><select id="color-plantilla" className="h-10 w-full rounded-md border bg-background px-3" value={color} onChange={(e) => setColor(e.target.value)}><option value="#111827">Negro grafito</option><option value="#b91c1c">Rojo</option><option value="#1d4ed8">Azul</option><option value="#047857">Verde</option><option value="#7c3aed">Violeta</option></select></div>
      <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-muted-foreground">Se imprimen {cantidad} unidades por tanda, distribuidas en una hoja A4 o en varias si hace falta.</p><Button onClick={() => window.print()}><Printer className="size-4" /> Imprimir {cantidad} copias</Button></div>
    </section>
    <section className="plantillas-print grid grid-cols-1 gap-3 sm:grid-cols-2">
      {Array.from({ length: cantidad }, (_, index) => <article key={index} className="plantilla mx-auto w-full max-w-[440px] rounded-xl border-2 bg-white p-4 text-neutral-950 shadow-sm" style={{ borderColor: color }}>
        <header className="flex items-center gap-2 border-b pb-2" style={{ borderColor: color }}>
          <div className="grid size-9 shrink-0 place-items-center rounded-lg text-white" style={{ backgroundColor: color }}><Tags className="size-5" /></div>
          <div className="min-w-0"><p className="truncate text-base font-black">{taller?.nombre || "Taller mecánico"}</p><p className="text-[9px] font-semibold uppercase tracking-widest text-neutral-500">Servicio y mantenimiento</p></div>
        </header>
        <h2 className="mt-3 text-center text-sm font-black uppercase" style={{ color }}>{TITULOS[tipo]}</h2>
        {tipo === "qr" ? <div className="mt-3 grid grid-cols-[1fr_1.2fr] items-center gap-3">
          <div className="grid aspect-square place-items-center border-2 border-dashed border-neutral-400 p-2 text-center"><QrCode className="size-9 text-neutral-400" /><span className="text-[9px] font-bold uppercase">Pegá aquí el QR asignado</span></div>
          <div className="space-y-2 text-[10px] leading-snug"><p className="font-black">Escaneá este QR con la cámara de tu celular.</p><p>Consultá el historial de mantenimiento, las reparaciones realizadas, el estado del servicio y la información de garantía disponible.</p><p className="font-semibold">Guardá este porta-QR en un lugar visible del vehículo.</p></div>
        </div> : <div className="mt-3 space-y-2 text-[10px] font-medium">{campos.map((campo) => <p key={campo}>{campo}</p>)}{tipo === "tarjeta" && <p>Observaciones: __________________________________</p>}</div>}
        <footer className="mt-3 border-t pt-2 text-center text-[8px] font-semibold text-neutral-500" style={{ borderColor: color }}>Conservá esta tarjeta para el próximo mantenimiento · {taller?.telefono || "Contacto del taller"}</footer>
      </article>)}
    </section>
  </div>;
}
