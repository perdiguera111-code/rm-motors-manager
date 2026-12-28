import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Printer, Tags } from "lucide-react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { miTallerQuery } from "@/lib/taller";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authenticated/panel/pegatinas")({
  head: () => ({ meta: [{ title: "Pegatinas · R&M Motors" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(miTallerQuery),
  component: PegatinasPage,
});

type TipoPegatina = "aceite" | "distribucion" | "service";
const TITULOS: Record<TipoPegatina, string> = {
  aceite: "Cambio de aceite y filtros",
  distribucion: "Control de distribución",
  service: "Próximo service / mantenimiento",
};

function Campos({ tipo }: { tipo: TipoPegatina }) {
  return <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-left text-[10px] leading-tight">
    <div className="border-b border-neutral-500 pb-1"><span className="font-bold">PATENTE:</span><span className="ml-1">________________</span></div>
    <div className="border-b border-neutral-500 pb-1"><span className="font-bold">FECHA:</span><span className="ml-1">______________</span></div>
    <div className="border-b border-neutral-500 pb-1"><span className="font-bold">KM ACTUAL:</span><span className="ml-1">____________</span></div>
    <div className="border-b border-neutral-500 pb-1"><span className="font-bold">PRÓXIMO KM:</span><span className="ml-1">___________</span></div>
    <div className="col-span-2 border-b border-neutral-500 pb-1"><span className="font-bold">PRÓXIMO SERVICIO / FECHA:</span><span className="ml-1">____________________________</span></div>
    {tipo === "aceite" && <div className="col-span-2 grid grid-cols-2 gap-2 rounded border border-neutral-300 p-2">
      {["Aceite","Filtro de aceite","Filtro de aire","Filtro de combustible"].map((x) => <div key={x}>□ {x}</div>)}
      <div className="col-span-2">ACEITE / VISCOSIDAD: ______________________________</div>
    </div>}
    {tipo === "distribucion" && <div className="col-span-2 grid grid-cols-2 gap-2 rounded border border-neutral-300 p-2">
      {["Correa de distribución","Tensor / rodillos","Bomba de agua","Correa de accesorios"].map((x) => <div key={x}>□ {x}</div>)}
    </div>}
    {tipo === "service" && <div className="col-span-2 border-b border-neutral-500 pb-1"><span className="font-bold">TRABAJO REALIZADO:</span><span className="ml-1">________________________</span></div>}
    <div className="col-span-2 border-b border-neutral-500 pb-1"><span className="font-bold">OBSERVACIONES:</span><span className="ml-1">_______________________________</span></div>
  </div>;
}

function PegatinasPage() {
  const { data: taller } = useSuspenseQuery(miTallerQuery);
  const [tipo, setTipo] = useState<TipoPegatina>("aceite");
  const [cantidad, setCantidad] = useState("12");
  const [color, setColor] = useState("#b91c1c");
  const copias = Math.min(120, Math.max(1, Number(cantidad) || 1));
  const etiquetas = useMemo(() => Array.from({ length: copias }, (_, i) => i), [copias]);
  const paginas = Math.ceil(copias / 6);

  return <div className="space-y-5">
    <style>{`
      .pegatina-sheet { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:7mm; align-content:start; }
      .pegatina-card { break-inside:avoid; min-height:78mm; border:1.5px solid var(--pegatina-color); border-radius:9px; padding:5mm; color:#171717; background:#fff; }
      @page { size:A4; margin:9mm; }
      @media print {
        body * { visibility:hidden !important; }
        .pegatinas-print,.pegatinas-print * { visibility:visible !important; }
        .pegatinas-print { position:absolute; inset:0; width:100%; }
        .pegatina-sheet { gap:5mm; }
        .pegatina-card { min-height:78mm; box-shadow:none !important; }
        .no-print { display:none !important; }
      }
    `}</style>
    <header className="no-print"><h1 className="font-display text-2xl font-bold">Pegatinas</h1><p className="text-sm text-muted-foreground">Imprimí tandas de etiquetas vacías para completar a mano. No hace falta cargar datos de vehículos.</p></header>
    <section className="no-print grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-3">
      <div className="space-y-1"><Label htmlFor="tipo-pegatina">Modelo de pegatina</Label><select id="tipo-pegatina" className="h-10 w-full rounded-md border bg-background px-3" value={tipo} onChange={(e) => setTipo(e.target.value as TipoPegatina)}><option value="aceite">Cambio de aceite y filtros</option><option value="distribucion">Distribución</option><option value="service">Service / mantenimiento</option></select></div>
      <div className="space-y-1"><Label htmlFor="cantidad-pegatinas">Cantidad de copias</Label><input id="cantidad-pegatinas" type="number" min="1" max="120" value={cantidad} onChange={(e) => setCantidad(e.target.value)} className="h-10 w-full rounded-md border bg-background px-3"/></div>
      <div className="space-y-1"><Label htmlFor="color-pegatina">Color de la plantilla</Label><select id="color-pegatina" className="h-10 w-full rounded-md border bg-background px-3" value={color} onChange={(e) => setColor(e.target.value)}><option value="#b91c1c">Rojo</option><option value="#111827">Grafito</option><option value="#1d4ed8">Azul</option><option value="#047857">Verde</option></select></div>
      <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-3"><p className="text-xs text-muted-foreground">Se imprimirán {copias} etiquetas vacías en hojas A4. El nombre, logo y teléfono salen de Configuración del taller.</p><Button onClick={() => window.print()}><Printer className="size-4"/> Imprimir {copias} pegatillas</Button></div>
    </section>
    <section className="pegatinas-print mx-auto max-w-4xl space-y-5" style={{ ["--pegatina-color" as string]: color }}>
      {Array.from({ length: paginas }, (_, page) => <div key={page} className="pegatina-sheet" style={{ breakAfter: page < paginas - 1 ? "page" : "auto" }}>
        {etiquetas.slice(page * 6, page * 6 + 6).map((i) => <article key={i} className="pegatina-card shadow-sm">
          <div className="flex items-center gap-2 border-b pb-2" style={{ borderColor: color }}>
            {taller?.logoUrl ? <img src={taller.logoUrl} alt="Logo del taller" className="size-11 shrink-0 object-contain"/> : <div className="grid size-11 shrink-0 place-items-center rounded-md text-white" style={{ backgroundColor: color }}><Tags className="size-6"/></div>}
            <div className="min-w-0 flex-1"><p className="truncate text-sm font-black uppercase leading-tight">{taller?.nombre || "Nombre del taller"}</p><p className="text-[9px] font-semibold uppercase tracking-wider" style={{ color }}>Servicio y mantenimiento</p></div>
          </div>
          <h2 className="mt-2 text-center text-sm font-black uppercase" style={{ color }}>{TITULOS[tipo]}</h2>
          <Campos tipo={tipo}/>
          <p className="mt-3 border-t pt-2 text-center text-[10px] font-bold" style={{ borderColor: color }}>{taller?.telefono ? `TEL. / WHATSAPP: ${taller.telefono}` : "TEL. / WHATSAPP: __________________"}</p>
        </article>)}
      </div>)}
    </section>
  </div>;
}
