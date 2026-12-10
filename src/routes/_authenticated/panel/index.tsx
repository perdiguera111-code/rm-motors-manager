import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Settings2, Eye, EyeOff, ArrowUp, ArrowDown, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { miTallerQuery } from "@/lib/taller";
import { SECCIONES } from "@/lib/secciones";
import { usePreferencias } from "@/components/PreferenciasProvider";

export const Route = createFileRoute("/_authenticated/panel/")({
  head: () => ({ meta: [{ title: "Inicio · R&M Motors" }] }),
  component: Inicio,
});

const TARJETAS_INICIO = [
  { to: "/panel/ordenes", titulo: "Órdenes de Trabajo", descripcion: "Creá órdenes, registrá reparaciones y seguí su progreso" },
  { to: "/panel/diagnostico", titulo: "Diagnóstico automotor", descripcion: "Registrá DTC, mediciones, pruebas y conclusiones por vehículo" },
  { to: "/panel/herramientas-mecanico", titulo: "Herramientas del mecánico", descripcion: "Checklist de entrega, mediciones, horas y calculadoras técnicas" },
  { to: "/panel/recordatorios", titulo: "Recordatorios", descripcion: "Programá mantenimientos, seguimientos y avisos del taller" },
  { to: "/panel/garantias", titulo: "Garantías y Evidencias", descripcion: "Certificados, fotos y evaluación humana" },
  { to: "/panel/ia", titulo: "R&M AI", descripcion: "Asistente técnico y administrativo" },
  { to: "/panel/herramientas-externas", titulo: "Herramientas externas", descripcion: "Accesos directos a manuales, Toyota, WhatsApp, DATACAR y ChatGPT" },
  { to: "/panel/clientes", titulo: "Clientes y Autos", descripcion: "Próximamente" },
  { to: "/panel/turnos", titulo: "Turnos", descripcion: "Próximamente" },
  { to: "/panel/caja", titulo: "Caja", descripcion: "Próximamente" },
  { to: "/panel/stock", titulo: "Stock", descripcion: "Próximamente" },
  { to: "/panel/configuracion", titulo: "Configuración del Taller", descripcion: "Datos del taller, seguridad, idioma y apariencia" },
  { to: "/panel/facturacion", titulo: "Mi plan y pagos", descripcion: "Consultá tu suscripción y pagos" },
] as const;

function Inicio() {
  const { data: taller } = useSuspenseQuery(miTallerQuery);
  const { traducir } = usePreferencias();
  const secciones = SECCIONES.filter((s) => s.to !== "/panel/facturacion" || taller?.rol === "dueno");
  const iconos = new Map(secciones.map((s) => [s.to, s.icon]));

  return (
    <div className="mx-auto w-full max-w-6xl">
      <p className="text-sm text-muted-foreground">{traducir("¡Hola!")}</p>
      <h1 className="font-display text-2xl font-bold tracking-tight text-foreground sm:text-[28px]">
        {traducir("Bienvenido a")} {taller?.nombre || "rym motors"}
      </h1>
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:gap-5">
        {TARJETAS_INICIO.filter((tarjeta) => tarjeta.to !== "/panel/facturacion" || taller?.rol === "dueno").map((tarjeta) => {
          const Icono = iconos.get(tarjeta.to);
          return (
            <Link key={tarjeta.to} to={tarjeta.to}
              className="group flex min-h-36 flex-col rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-sm transition hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md sm:p-5">
              <div className="grid size-11 place-items-center rounded-xl bg-accent text-primary transition group-hover:bg-primary group-hover:text-primary-foreground">
                {Icono && <Icono className="size-5" />}
              </div>
              <p className="mt-3 font-semibold text-card-foreground">{traducir(tarjeta.titulo)}</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">{traducir(tarjeta.descripcion)}</p>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
