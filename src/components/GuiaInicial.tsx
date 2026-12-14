import { useEffect, useState } from "react";
import { BookOpen, Check, ChevronLeft, ChevronRight, CircleHelp } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { usePreferencias } from "@/components/PreferenciasProvider";
import { guiaCompletadaParaTaller, metadataConGuiaCompletada } from "@/lib/guia-inicial";

type GuiaInicialProps = {
  tallerId: string;
  nombreTaller: string;
};

const PASOS = [
  {
    titulo: "Te damos la bienvenida",
    descripcion: "Esta es tu plataforma de gestión. Desde el menú podés recorrer las herramientas del taller. La guía es breve y podés volver a abrirla cuando quieras desde el botón «Guía».",
    detalle: "Primero configurá los datos de tu taller y después cargá clientes y vehículos para empezar a trabajar.",
  },
  {
    titulo: "Órdenes de trabajo",
    descripcion: "Registrá cada ingreso al taller, el vehículo, el motivo de visita, los trabajos a realizar, los repuestos y el avance de la reparación.",
    detalle: "Mantené los estados actualizados para que el equipo sepa qué está pendiente, en reparación o listo para entregar.",
  },
  {
    titulo: "Clientes y vehículos",
    descripcion: "Creá la ficha de cada cliente y asociá sus vehículos. La patente ayuda a identificar el vehículo y consultar su historial dentro del taller.",
    detalle: "Revisá los datos antes de guardar para evitar duplicados y errores en el historial.",
  },
  {
    titulo: "Garantías y evidencias",
    descripcion: "Consultá certificados, trabajos cubiertos, fotografías y solicitudes que llegan desde el QR. Guardá evidencia clara de lo que se hizo en cada reparación.",
    detalle: "La evaluación de cada reclamo la hacés vos: decidís si se acepta o se rechaza y registrás el motivo. La IA no interviene en garantías.",
  },
  {
    titulo: "Asistente del taller",
    descripcion: "Consulta los datos registrados y te recuerda turnos, órdenes abiertas, cobros pendientes, garantías y niveles de stock.",
    detalle: "Sus avisos se basan en reglas y datos reales del taller. Las sugerencias son orientativas: no modifica órdenes ni contacta clientes sin tu confirmación.",
  },
  {
    titulo: "Turnos y agenda",
    descripcion: "Organizá las próximas visitas, asigná horarios y evitá superponer trabajos para el mismo vehículo o mecánico.",
    detalle: "Confirmá los turnos con el cliente y actualizá su estado si necesita reprogramar o cancelar.",
  },
  {
    titulo: "Caja y stock",
    descripcion: "En Caja registrá cobros, pagos parciales y egresos. En Stock controlá repuestos, entradas, salidas y niveles de reposición.",
    detalle: "Cargá los movimientos en el momento para que los saldos y existencias sean confiables.",
  },
  {
    titulo: "Configuración y plan",
    descripcion: "En Configuración administrás los datos y el equipo del taller. El dueño también puede consultar el plan y los pagos.",
    detalle: "Todos los talleres tienen el mismo conjunto de funciones: se puede elegir pago mensual o licencia de por vida.",
  },
];

export function GuiaInicial({ tallerId, nombreTaller }: GuiaInicialProps) {
  const { traducir } = usePreferencias();
  const [abierta, setAbierta] = useState(false);
  const [paso, setPaso] = useState(0);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let vigente = true;
    void supabase.auth.getUser().then(({ data, error: authError }) => {
      if (!vigente || authError || !data.user) return;
      if (!guiaCompletadaParaTaller(data.user.user_metadata, tallerId)) {
        setAbierta(true);
      }
    }).catch(() => {
      // Si no se puede consultar la sesión, el botón manual sigue disponible.
    });
    return () => { vigente = false; };
  }, [tallerId]);

  async function finalizar() {
    setGuardando(true);
    setError("");
    try {
      const { data, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!data.user) throw new Error("Tu sesión no está disponible. Volvé a ingresar e intentá nuevamente.");
      const metadata = metadataConGuiaCompletada(data.user.user_metadata, tallerId);
      const { error: updateError } = await supabase.auth.updateUser({ data: metadata });
      if (updateError) throw updateError;
      setAbierta(false);
      setPaso(0);
    } catch {
      setError("No pudimos guardar que ya viste la guía. Revisá tu conexión e intentá otra vez.");
    } finally {
      setGuardando(false);
    }
  }

  function abrirGuia() {
    setPaso(0);
    setError("");
    setAbierta(true);
  }

  const actual = PASOS[paso] ?? PASOS[0]!;

  return (
    <>
      <button
        type="button"
        onClick={abrirGuia}
        className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold transition hover:bg-accent sm:px-3"
        aria-label={traducir("Abrir guía de uso")}
      >
        <CircleHelp className="size-4" />
        <span>{traducir("Guía")}</span>
      </button>

      {abierta && (
        <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="guia-inicial-titulo"
            className="w-full max-w-xl rounded-t-2xl border bg-card p-5 text-card-foreground shadow-2xl sm:rounded-2xl sm:p-7"
          >
            <div className="mb-5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-primary">
                <BookOpen className="size-5" />
                <span className="text-sm font-semibold">{traducir("Primeros pasos")} · {nombreTaller}</span>
              </div>
              <span className="text-xs tabular-nums text-muted-foreground">{paso + 1} de {PASOS.length}</span>
            </div>

            <div className="mb-6 h-1.5 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${((paso + 1) / PASOS.length) * 100}%` }} />
            </div>

            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {paso === 0 ? traducir("Bienvenida") : `${traducir("Módulo")} ${paso}`}
            </p>
            <h2 id="guia-inicial-titulo" className="font-display text-2xl font-bold">{traducir(actual.titulo)}</h2>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">{traducir(actual.descripcion)}</p>
            <div className="mt-4 rounded-xl bg-muted/70 p-4 text-sm leading-6">
              {traducir(actual.detalle)}
            </div>

            {error && <p role="alert" className="mt-4 text-sm text-destructive">{error}</p>}

            <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => void finalizar()}
                disabled={guardando}
                className="rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted disabled:opacity-50"
              >
                {traducir("Omitir guía")}
              </button>
              <div className="flex items-center gap-2">
                {paso > 0 && (
                  <button
                    type="button"
                    onClick={() => setPaso((actualPaso) => Math.max(0, actualPaso - 1))}
                    disabled={guardando}
                    className="inline-flex items-center gap-1 rounded-lg border px-3 py-2 text-sm font-semibold hover:bg-accent disabled:opacity-50"
                  >
                    <ChevronLeft className="size-4" /> {traducir("Atrás")}
                  </button>
                )}
                {paso < PASOS.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setPaso((actualPaso) => Math.min(PASOS.length - 1, actualPaso + 1))}
                    disabled={guardando}
                    className="inline-flex items-center gap-1 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                  >
                    {traducir("Siguiente")} <ChevronRight className="size-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void finalizar()}
                    disabled={guardando}
                    className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                  >
                    <Check className="size-4" /> {guardando ? traducir("Guardando…") : traducir("Finalizar")}
                  </button>
                )}
              </div>
            </div>
            <p className="mt-4 text-center text-xs text-muted-foreground">
              {traducir("Esta guía aparece una sola vez por usuario y taller. Podés volver a verla desde «Guía».")}
            </p>
          </section>
        </div>
      )}
    </>
  );
}
