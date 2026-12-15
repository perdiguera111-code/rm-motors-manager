-- Solicitudes de ayuda de pago y control del beneficio de pago dividido.
-- Migración aditiva: conserva pagos, suscripciones y datos existentes.

ALTER TABLE public.suscripciones_taller
  ADD COLUMN IF NOT EXISTS pago_dividido_habilitado boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS pago_dividido_bloqueado boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS oportunidades_regularizacion_usadas integer NOT NULL DEFAULT 0
    CHECK (oportunidades_regularizacion_usadas BETWEEN 0 AND 3),
  ADD COLUMN IF NOT EXISTS saldo_pendiente_centavos bigint NOT NULL DEFAULT 0
    CHECK (saldo_pendiente_centavos >= 0),
  ADD COLUMN IF NOT EXISTS ultimo_incumplimiento_en timestamptz,
  ADD COLUMN IF NOT EXISTS beneficio_restituido_en timestamptz,
  ADD COLUMN IF NOT EXISTS beneficio_restituido_por uuid REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS public.solicitudes_ayuda_pago (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  taller_id uuid NOT NULL REFERENCES public.talleres(id) ON DELETE RESTRICT,
  solicitante_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  motivo text NOT NULL CHECK (char_length(trim(motivo)) BETWEEN 20 AND 1500),
  importe_disponible_centavos bigint CHECK (importe_disponible_centavos IS NULL OR importe_disponible_centavos >= 0),
  fecha_compromiso date,
  estado text NOT NULL DEFAULT 'pendiente'
    CHECK (estado IN ('pendiente','aprobada','rechazada','cerrada')),
  respuesta_admin text CHECK (respuesta_admin IS NULL OR char_length(respuesta_admin) <= 1500),
  revisado_por uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  revisado_en timestamptz,
  creado_en timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS solicitudes_ayuda_pago_estado_fecha_idx
  ON public.solicitudes_ayuda_pago(estado, creado_en DESC);
CREATE INDEX IF NOT EXISTS solicitudes_ayuda_pago_taller_fecha_idx
  ON public.solicitudes_ayuda_pago(taller_id, creado_en DESC);

ALTER TABLE public.solicitudes_ayuda_pago ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.solicitudes_ayuda_pago FROM anon, authenticated;
GRANT ALL ON public.solicitudes_ayuda_pago TO service_role;

COMMENT ON TABLE public.solicitudes_ayuda_pago IS
  'Solicitudes privadas de asistencia de pago. No condonan deuda ni suspenden vencimientos por sí mismas.';
COMMENT ON COLUMN public.suscripciones_taller.oportunidades_regularizacion_usadas IS
  'Hasta tres oportunidades de regularización; al agotarlas se bloquea el beneficio de pago dividido.';
