import { createFileRoute } from "@tanstack/react-router";
import { ExternalLink, MessageCircle, CarFront, Bot, Globe, Wrench } from "lucide-react";

export const Route = createFileRoute("/_authenticated/panel/herramientas-externas")({
  head: () => ({ meta: [{ title: "Herramientas externas · R&M Motors" }] }),
  component: HerramientasExternas,
});

const HERRAMIENTAS = [
  { nombre: "Toyota Manuals", descripcion: "Manuales técnicos Toyota.", url: "https://toyotamanuals.gitlab.io/toyotamanuals/", icono: CarFront, color: "bg-red-500/10 text-red-600" },
  { nombre: "WorkshopData", descripcion: "Información técnica multimarca: mantenimiento, reparación, diagramas, diagnosis y tiempos.", url: "https://www.workshopdata.com/touch/site/layout/makesOverview?showAdjustment=true&availableAdjustments=true&showLubricants=true&availableLubricants=true&showRepairManuals=true&availableRepairManuals=true&availableTiming=true&showDrawings=true&availableDrawings=true&showEngineManagement=true&availableEngineManagement=true&availableDiagnosis=true&showDiagnosis=true&showRepairTimes=true&availableRepairTimes=true&showComfortElectronics=true&availableComfortElectronics=true&showFuses=true&availableFuses=true&showMaintenance=true&hasMaintenance=true&hasSmartFix=true&hasSmartCase=true", icono: Wrench, color: "bg-indigo-500/10 text-indigo-600" },
  { nombre: "Bosch ESI[tronic]", descripcion: "Alternativa profesional: diagnosis, manuales, esquemas eléctricos y mantenimiento multimarca. Algunas funciones requieren equipo Bosch KTS y licencia.", url: "https://am.boschaftermarket.com/ar/es/equipamiento/ecu-diagnostico/software-esitronic/esitronic-contenido-para-mantenimiento-y-reparacion-de-veh%C3%ADculo/", icono: Wrench, color: "bg-blue-500/10 text-blue-600" },
  { nombre: "WhatsApp Web", descripcion: "Abrí tus conversaciones desde la computadora.", url: "https://web.whatsapp.com/", icono: MessageCircle, color: "bg-green-500/10 text-green-600" },
  { nombre: "DATACAR", descripcion: "Consultá informes e historial automotor.", url: "https://www.datacar.com.ar/", icono: Globe, color: "bg-cyan-500/10 text-cyan-600" },
  { nombre: "ChatGPT", descripcion: "Asistencia, consultas y apoyo técnico.", url: "https://chatgpt.com/", icono: Bot, color: "bg-muted text-foreground" },
] as const;

function HerramientasExternas() {
  return (
    <div className="mx-auto w-full max-w-5xl space-y-5">
      <header className="space-y-1">
        <p className="text-sm font-medium text-primary">R&M Motors · Recursos</p>
        <h1 className="font-display text-2xl font-bold sm:text-3xl">Herramientas externas</h1>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Accesos directos a sitios y servicios que usamos en el taller. Por ahora se abren por separado; más adelante podremos integrar sus funciones dentro de R&M Motors.
        </p>
      </header>
      <div className="grid gap-3 sm:grid-cols-2">
        {HERRAMIENTAS.map((herramienta) => {
          const Icono = herramienta.icono;
          return (
            <a key={herramienta.nombre} href={herramienta.url} target="_blank" rel="noopener noreferrer"
              className="group flex min-h-28 items-center gap-4 rounded-xl border bg-card p-4 transition hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md sm:p-5">
              <div className={`grid size-12 shrink-0 place-items-center rounded-xl ${herramienta.color}`}>
                <Icono className="size-6" />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="font-semibold">{herramienta.nombre}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{herramienta.descripcion}</p>
              </div>
              <ExternalLink className="size-4 shrink-0 text-muted-foreground transition group-hover:text-primary" />
            </a>
          );
        })}
      </div>
      <div className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
        <p className="font-medium text-foreground">Más herramientas próximamente</p>
        <p className="mt-1">Vamos a poder agregar nuevos enlaces y, por etapas, convertir los accesos más usados en funciones integradas a la plataforma.</p>
      </div>
    </div>
  );
}
