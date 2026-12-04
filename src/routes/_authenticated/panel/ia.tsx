import { createFileRoute } from "@tanstack/react-router";
import { Bot, BrainCircuit, ClipboardCopy, FileText, ScanSearch, Wrench } from "lucide-react";

export const Route = createFileRoute("/_authenticated/panel/ia")({
  head: () => ({ meta: [{ title: "R&M AI · R&M Motors" }] }),
  component: RmAiPage,
});

const HERRAMIENTAS = [
  {
    icon: ScanSearch,
    titulo: "Diagnóstico mecánico",
    descripcion: "Ordenar síntomas, mediciones y pruebas para separar hechos, hipótesis y próximos pasos.",
  },
  {
    icon: Wrench,
    titulo: "Códigos de falla (DTC)",
    descripcion: "Analizar códigos junto con los síntomas y datos reales del vehículo, sin asumir que un código identifica por sí solo la pieza averiada.",
  },
  {
    icon: FileText,
    titulo: "Asistencia para presupuestos",
    descripcion: "Redactar trabajos y explicar reparaciones al cliente sin inventar precios, repuestos ni impuestos.",
  },
];

function RmAiPage() {
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <div className="flex items-center gap-2 text-primary">
          <BrainCircuit className="size-6" />
          <span className="text-sm font-semibold uppercase tracking-wide">Asistente independiente</span>
        </div>
        <h1 className="font-display text-2xl font-bold sm:text-3xl">R&M AI</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Un espacio de inteligencia artificial para asistir al equipo del taller en tareas técnicas y administrativas.
          R&M AI no reemplaza el criterio del mecánico ni ejecuta acciones por su cuenta.
        </p>
      </header>

      <section className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-4">
        <div className="flex items-start gap-3">
          <Bot className="mt-0.5 size-5 shrink-0 text-amber-600" />
          <div className="space-y-1">
            <h2 className="font-semibold">Conexión de IA pendiente</h2>
            <p className="text-sm text-muted-foreground">
              El apartado y las reglas de seguridad ya están preparados, pero todavía falta conectar y probar un proveedor
              de IA desde el servidor. No se simulan respuestas ni se envían datos a servicios externos mientras esa conexión
              no esté configurada.
            </p>
          </div>
        </div>
      </section>

      <section className="grid gap-3 md:grid-cols-2">
        {HERRAMIENTAS.map((herramienta) => (
          <article key={herramienta.titulo} className="rounded-xl border bg-card p-4">
            <div className="mb-3 grid size-10 place-items-center rounded-lg bg-accent text-accent-foreground">
              <herramienta.icon className="size-5" />
            </div>
            <h2 className="font-semibold">{herramienta.titulo}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{herramienta.descripcion}</p>
            <p className="mt-3 text-xs font-medium text-muted-foreground">Disponible al conectar el proveedor de IA</p>
          </article>
        ))}
      </section>

      <section className="rounded-xl border p-4">
        <h2 className="font-semibold">Reglas de funcionamiento</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-muted-foreground">
          <li>Distinguir datos comprobados, hipótesis y pruebas recomendadas.</li>
          <li>No inventar valores de fábrica, torques, pinouts, precios ni disponibilidad de repuestos.</li>
          <li>Solicitar información faltante y advertir riesgos de seguridad.</li>
          <li>No aprobar presupuestos, enviar mensajes, modificar órdenes ni tomar decisiones en nombre del taller.</li>
          <li>Las garantías se administran en su propio módulo y su evaluación corresponde exclusivamente al responsable humano del taller.</li>
        </ul>
      </section>
    </div>
  );
}
