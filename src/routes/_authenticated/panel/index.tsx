import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { miTallerQuery } from "@/lib/taller";
import { SECCIONES } from "@/lib/secciones";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/panel/")({
  head: () => ({ meta: [{ title: "Inicio · R&M Motors" }] }),
  component: Inicio,
});

const GUIA_KEY = "rm-motors-guia-inicial-v1";
const DESCRIPCIONES: Record<string, string> = {
  "/panel/ordenes": "Presupuestos, reparaciones y seguimiento de trabajos.",
  "/panel/garantias": "Certificados, evidencias y reclamos de garantía.",
  "/panel/clientes": "Fichas de clientes, vehículos y códigos QR.",
  "/panel/turnos": "Agenda de ingresos y visitas al taller.",
  "/panel/caja": "Ingresos, egresos y saldo de caja.",
  "/panel/stock": "Repuestos, cantidades y precios.",
  "/panel/configuracion": "Datos, identidad y ajustes del taller.",
};

function Inicio() {
  const { data: taller } = useSuspenseQuery(miTallerQuery);
  const [guiaAbierta, setGuiaAbierta] = useState(false);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(GUIA_KEY) !== "vista") setGuiaAbierta(true);
    } catch {
      setGuiaAbierta(false);
    }
  }, []);

  function cerrarGuia() {
    try { window.localStorage.setItem(GUIA_KEY, "vista"); } catch { /* El panel sigue funcionando sin almacenamiento local. */ }
    setGuiaAbierta(false);
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-muted-foreground">¡Hola!</p>
        <h1 className="font-display text-2xl font-bold sm:text-3xl">Bienvenido a {taller?.nombre}</h1>
        <p className="mt-1 text-sm text-muted-foreground">Elegí una sección para empezar a trabajar.</p>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {SECCIONES.slice(1).map((s) => (
          <Link key={s.to} to={s.to} className="group rounded-2xl border bg-card p-4 transition hover:border-primary hover:shadow-md sm:p-5">
            <div className="grid size-10 place-items-center rounded-xl bg-accent text-accent-foreground group-hover:bg-primary group-hover:text-primary-foreground">
              <s.icon className="size-5" />
            </div>
            <p className="mt-3 font-semibold">{s.label}</p>
            <p className="mt-1 text-xs text-muted-foreground">{DESCRIPCIONES[s.to] ?? "Administrá esta sección del taller."}</p>
          </Link>
        ))}
      </div>
      <Dialog open={guiaAbierta} onOpenChange={(open) => { if (!open) cerrarGuia(); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display text-xl">¡Bienvenido a R&M Motors!</DialogTitle>
            <DialogDescription>Una guía rápida para empezar a usar el sistema. Se muestra una sola vez en este dispositivo.</DialogDescription>
          </DialogHeader>
          <ol className="space-y-4 py-2 text-sm">
            <li><strong>1. Configurá tu taller.</strong><p className="text-muted-foreground">Completá los datos y el logo para identificar tus documentos y el portal para clientes.</p></li>
            <li><strong>2. Cargá clientes y vehículos.</strong><p className="text-muted-foreground">Registrá sus datos y mantené el historial de cada vehículo en una sola ficha.</p></li>
            <li><strong>3. Creá órdenes y presupuestos.</strong><p className="text-muted-foreground">Detallá los trabajos, repuestos, importes y el avance de cada reparación.</p></li>
            <li><strong>4. Usá Caja, Stock y Turnos.</strong><p className="text-muted-foreground">Registrá movimientos, controlá existencias y organizá la agenda diaria.</p></li>
            <li><strong>5. Revisá garantías y QR.</strong><p className="text-muted-foreground">Compartí el seguimiento autorizado con el cliente y gestioná las garantías emitidas.</p></li>
          </ol>
          <Button className="w-full" onClick={cerrarGuia}>Comenzar a usar R&M Motors</Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
