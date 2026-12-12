import { createFileRoute } from "@tanstack/react-router";
import { ExternalLink, MessageCircle, CarFront, Bot, Globe, Wrench } from "lucide-react";

export const Route = createFileRoute("/_authenticated/panel/herramientas-externas")({
  head: () => ({ meta: [{ title: "Herramientas externas · R&M Motors" }] }),
  component: HerramientasExternas,
});

const HERRAMIENTAS = [
  { nombre: "WorkshopData", descripcion: "Información multimarca: fusibles, relés, diagramas, mantenimiento, diagnosis, lubricantes y tiempos de reparación.", url: "https://www.workshopdata.com/touch/site/layout/makesOverview?showAdjustment=true&availableAdjustments=true&showLubricants=true&availableLubricants=true&showRepairManuals=true&availableRepairManuals=true&availableTiming=true&showDrawings=true&availableDrawings=true&showEngineManagement=true&availableEngineManagement=true&showDiagnosis=true&availableDiagnosis=true&showRepairTimes=true&availableRepairTimes=true&showComfortElectronics=true&availableComfortElectronics=true&showFuses=true&availableFuses=true&showMaintenance=true&hasMaintenance=true&hasSmartFix=true&hasSmartCase=true", icono: Wrench, color: "bg-indigo-500/10 text-indigo-600" },
  { nombre: "Fuse-Box.info", descripcion: "Diagramas y ubicación de fusibles y relés por marca, modelo y año.", url: "https://fuse-box.info/", icono: Wrench, color: "bg-yellow-500/10 text-yellow-700" },
  { nombre: "Fuses Diagram", descripcion: "Diagramas de cajas de fusibles y distribución de circuitos para distintos vehículos.", url: "https://fusesdiagram.com/", icono: Wrench, color: "bg-amber-500/10 text-amber-700" },
  { nombre: "Opinautos", descripcion: "Manuales de usuario y taller, diagramas de fusibles y relés, consultas y experiencias de otros usuarios.", url: "https://www.opinautos.com/ar", icono: CarFront, color: "bg-amber-500/10 text-amber-700" },
  { nombre: "Fuses.app", descripcion: "Buscador visual de cajas de fusibles por vehículo, circuito, ubicación y amperaje. Revisá disponibilidad para cada modelo.", url: "https://fuses.app/", icono: Wrench, color: "bg-yellow-500/10 text-yellow-700" },
  { nombre: "Autodata", descripcion: "Servicio profesional multimarca: diagramas eléctricos, fusibles, relés, códigos de falla, procedimientos, torques y tiempos. Requiere suscripción.", url: "https://www.autodata-group.com/global/", icono: Wrench, color: "bg-blue-500/10 text-blue-600" },
  { nombre: "DTC Decode", descripcion: "Consulta y explicación de códigos de diagnóstico OBD-II.", url: "https://dtcdecode.com/", icono: Bot, color: "bg-orange-500/10 text-orange-700" },
  { nombre: "PinoutGuide", descripcion: "Referencias de pinouts y conectores eléctricos y electrónicos de automoción.", url: "https://pinoutguide.com/", icono: Wrench, color: "bg-teal-500/10 text-teal-700" },
  { nombre: "Workshop Manuals", descripcion: "Biblioteca de manuales de reparación y procedimientos técnicos de distintas marcas.", url: "https://workshop-manuals.com/", icono: CarFront, color: "bg-slate-500/10 text-slate-700" },
  { nombre: "Bosch Automotive Catalog", descripcion: "Catálogo de componentes Bosch para identificar piezas y referencias.", url: "https://www.bosch-automotive-catalog.com/", icono: Wrench, color: "bg-blue-500/10 text-blue-700" },
  { nombre: "Bosch ESI[tronic]", descripcion: "Diagnosis, manuales, esquemas eléctricos y mantenimiento multimarca. Algunas funciones requieren equipo Bosch KTS y licencia.", url: "https://am.boschaftermarket.com/ar/es/equipamiento/ecu-diagnostico/software-esitronic/esitronic-contenido-para-mantenimiento-y-reparacion-de-veh%C3%ADculo/", icono: Wrench, color: "bg-sky-500/10 text-sky-700" },
  { nombre: "HaynesPro", descripcion: "Datos técnicos OEM, esquemas eléctricos, procedimientos, pares de apriete y soluciones de averías.", url: "https://www.haynesprooriginal.com/funcionalidades/", icono: CarFront, color: "bg-violet-500/10 text-violet-700" },
  { nombre: "7zap · Catálogo OEM", descripcion: "Catálogos de repuestos originales, despieces, diagramas explotados y números de pieza para muchas marcas.", url: "https://7zap.com/es/catalog/cars/", icono: CarFront, color: "bg-emerald-500/10 text-emerald-700" },
  { nombre: "Portales técnicos oficiales (fabricantes)", descripcion: "Directorio de portales de información de reparación de fabricantes. Algunos requieren registro y suscripción.", url: "https://www.acea.auto/fact/rmi-service-information/", icono: Globe, color: "bg-slate-500/10 text-slate-700" },
  { nombre: "Fiat / Alfa Romeo / Jeep · TechInfo", descripcion: "Portal técnico oficial del grupo Fiat para información de reparación. Puede requerir cuenta y pago.", url: "https://www.technicalinformation.fiat.com/", icono: CarFront, color: "bg-red-500/10 text-red-700" },
  { nombre: "Peugeot / Citroën · Service Box", descripcion: "Portal de información técnica y piezas del grupo Stellantis. Acceso sujeto a registro y disponibilidad regional.", url: "https://public.servicebox-parts.com/", icono: CarFront, color: "bg-blue-500/10 text-blue-700" },
  { nombre: "Volkswagen · erWin", descripcion: "Información oficial de reparación y mantenimiento Volkswagen. Puede requerir suscripción.", url: "https://erwin.volkswagen.de/", icono: CarFront, color: "bg-slate-500/10 text-slate-700" },
  { nombre: "Ford · Service Info", descripcion: "Portal de información técnica oficial Ford. Registro y suscripción según contenido.", url: "https://www.fordserviceinfo.com/", icono: CarFront, color: "bg-blue-500/10 text-blue-700" },
  { nombre: "Honda · MaRIS", descripcion: "Manuales, procedimientos, diagramas eléctricos y boletines técnicos Honda. Servicio de suscripción.", url: "https://www.techinfo.honda-eu.com/en/automobile", icono: CarFront, color: "bg-red-500/10 text-red-700" },
  { nombre: "Renault · New Dialogys", descripcion: "Portal de información técnica Renault. Disponibilidad y acceso según registro y región.", url: "https://newdialogys.renault.com/", icono: CarFront, color: "bg-yellow-500/10 text-yellow-700" },
  { nombre: "ALLDATA", descripcion: "Información OEM de reparación, procedimientos, especificaciones, diagramas y diagnóstico profesional. Servicio por suscripción; cobertura según vehículo y región.", url: "https://www.alldata.com/us/en/home-us", icono: Wrench, color: "bg-blue-500/10 text-blue-700" },
  { nombre: "Identifix · Direct-Hit", descripcion: "Base profesional de diagnóstico con fallas frecuentes, reparaciones confirmadas por técnicos, datos OEM y diagramas. Requiere suscripción.", url: "https://www.identifix.com/", icono: Bot, color: "bg-violet-500/10 text-violet-700" },
  { nombre: "iATN · International Automotive Technicians Network", descripcion: "Comunidad internacional de técnicos: consultas de diagnóstico, casos reales y experiencias de reparación.", url: "https://www.iatn.net/", icono: MessageCircle, color: "bg-teal-500/10 text-teal-700" },
  { nombre: "TecDoc · Catálogo de repuestos", descripcion: "Catálogo multimarca de posventa para identificar piezas y aplicaciones por vehículo y referencia. El acceso depende del distribuidor o plan.", url: "https://www.tecalliance.net/tecdoc-catalogue/", icono: CarFront, color: "bg-emerald-500/10 text-emerald-700" },
  { nombre: "PartSouq · Catálogos OEM", descripcion: "Catálogos de piezas originales por VIN, número de pieza o modelo; incluye marcas como Toyota, Nissan, Mitsubishi, Mazda, Honda y otras.", url: "https://partsouq.com/es", icono: CarFront, color: "bg-cyan-500/10 text-cyan-700" },
  { nombre: "NHTSA · Retiros y recalls", descripcion: "Consulta oficial de campañas de seguridad, retiros, investigaciones y comunicaciones de fabricantes. La base VIN no cubre todos los vehículos internacionales.", url: "https://www.nhtsa.gov/es/recalls", icono: Globe, color: "bg-orange-500/10 text-orange-700" },
  { nombre: "Toyota Manuals", descripcion: "Biblioteca de manuales técnicos Toyota.", url: "https://toyotamanuals.gitlab.io/toyotamanuals/", icono: CarFront, color: "bg-red-500/10 text-red-600" },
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
          Biblioteca de accesos útiles para mecánica, electricidad, diagnosis y repuestos. Los enlaces abren servicios externos; la cobertura y las funciones pueden variar según marca, modelo, año y tipo de cuenta.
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
        <p className="mt-1">Vamos a poder agregar nuevos enlaces y, por etapas, convertir los accesos más usados en funciones integradas a R&M Motors.</p>
      </div>
    </div>
  );
}
