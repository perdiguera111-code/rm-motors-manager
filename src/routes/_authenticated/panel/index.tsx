import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { miTallerQuery } from "@/lib/taller";
import { SECCIONES } from "@/lib/secciones";
import { GuiaInicial } from "@/components/GuiaInicial";
import { usePreferencias } from "@/components/PreferenciasProvider";

export const Route = createFileRoute("/_authenticated/panel/")({
  head: () => ({ meta: [{ title: "Inicio · R&M Motors" }] }),
  component: Inicio,
});

function Inicio() {
  const { data: taller } = useSuspenseQuery(miTallerQuery);
  const { traducir } = usePreferencias();
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-muted-foreground">{traducir("¡Hola!")}</p>{taller && <GuiaInicial tallerId={taller.id} nombreTaller={taller.nombre} />}</div>
      <h1 className="font-display text-2xl font-bold sm:text-3xl">{traducir("Bienvenido a")} {taller?.nombre}</h1>
      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-3">
        {SECCIONES.filter((s) => s.to !== "/panel/facturacion" || taller?.rol === "dueno").slice(1).map((s) => (
          <Link key={s.to} to={s.to} className="group rounded-2xl border bg-card p-4 transition hover:border-primary hover:shadow-md sm:p-5">
            <div className="grid size-10 place-items-center rounded-xl bg-accent text-accent-foreground group-hover:bg-primary group-hover:text-primary-foreground">
              <s.icon className="size-5" />
            </div>
            <p className="mt-3 font-semibold">{traducir(s.label)}</p>
            <p className="text-xs text-muted-foreground">
              {s.to === "/panel/facturacion" ? "Consultá tu suscripción y pagos"
                : s.to === "/panel/ia" ? "Asistente técnico y administrativo"
                : s.to === "/panel/garantias" ? "Certificados, fotos y evaluación humana"
                : s.to === "/panel/biblioteca-tecnica" ? "Manuales Toyota por modelo, motor y chasis"
                 : s.to === "/panel/ordenes" ? "Ingresos, reparaciones, seguimiento y entrega"
                : s.to === "/panel/presupuestos" ? "Cotizaciones, IVA, descuentos y aprobación"
                : s.to === "/panel/codigos-qr" ? "Generar, imprimir, importar y asignar QR"
                : s.to === "/panel/clientes" ? "Fichas de clientes, vehículos e historial"
                : s.to === "/panel/configuracion" ? "Datos del taller, cuenta, idioma y colores"
                : s.to === "/panel/turnos" ? "Agenda y organización de visitas"
                : s.to === "/panel/caja" ? "Ingresos, egresos y movimientos"
                : s.to === "/panel/stock" ? "Repuestos y control de existencias"
                : "Administración del taller"}
            </p>
          </Link>
        ))}
      </div>
    </div>
  );
}
