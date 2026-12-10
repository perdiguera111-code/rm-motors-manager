CREATE TABLE IF NOT EXISTS public.caja_sesiones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  taller_id uuid NOT NULL DEFAULT public.mi_taller_id() REFERENCES public.talleres(id) ON DELETE CASCADE,
  estado text NOT NULL DEFAULT 'abierta' CHECK (estado IN ('abierta', 'cerrada')),
  saldo_inicial numeric(14,2) NOT NULL DEFAULT 0 CHECK (saldo_inicial >= 0),
  saldo_teorico_cierre numeric(14,2),
  efectivo_contado numeric(14,2) CHECK (efectivo_contado IS NULL OR efectivo_contado >= 0),
  diferencia numeric(14,2),
  observaciones_apertura text,
  observaciones_cierre text,
  abierta_por uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  cerrada_por uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  abierta_en timestamptz NOT NULL DEFAULT now(),
  cerrada_en timestamptz,
  CONSTRAINT caja_sesion_cierre_coherente CHECK (
    (estado = 'abierta' AND cerrada_en IS NULL AND efectivo_contado IS NULL)
    OR
    (estado = 'cerrada' AND cerrada_en IS NOT NULL AND efectivo_contado IS NOT NULL)
  )
);

ALTER TABLE public.movimientos_caja
  ADD COLUMN IF NOT EXISTS sesion_id uuid REFERENCES public.caja_sesiones(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS caja_una_sesion_abierta_por_taller
  ON public.caja_sesiones(taller_id) WHERE estado = 'abierta';
CREATE INDEX IF NOT EXISTS caja_sesiones_taller_fecha_idx
  ON public.caja_sesiones(taller_id, abierta_en DESC);
CREATE INDEX IF NOT EXISTS movimientos_caja_sesion_idx
  ON public.movimientos_caja(sesion_id) WHERE sesion_id IS NOT NULL;

ALTER TABLE public.caja_sesiones ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON public.caja_sesiones TO authenticated;
GRANT ALL ON public.caja_sesiones TO service_role;

DROP POLICY IF EXISTS "Taller ve sus sesiones de caja" ON public.caja_sesiones;
CREATE POLICY "Taller ve sus sesiones de caja"
  ON public.caja_sesiones FOR SELECT TO authenticated
  USING (taller_id = public.mi_taller_id());
DROP POLICY IF EXISTS "Taller abre sesiones de caja" ON public.caja_sesiones;
CREATE POLICY "Taller abre sesiones de caja"
  ON public.caja_sesiones FOR INSERT TO authenticated
  WITH CHECK (taller_id = public.mi_taller_id() AND estado = 'abierta');
DROP POLICY IF EXISTS "Taller cierra sus sesiones de caja" ON public.caja_sesiones;
CREATE POLICY "Taller cierra sus sesiones de caja"
  ON public.caja_sesiones FOR UPDATE TO authenticated
  USING (taller_id = public.mi_taller_id() AND estado = 'abierta')
  WITH CHECK (taller_id = public.mi_taller_id());

CREATE OR REPLACE FUNCTION public.validar_sesion_movimiento_caja()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.sesion_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.caja_sesiones s
    WHERE s.id = NEW.sesion_id
      AND s.taller_id = NEW.taller_id
      AND s.estado = 'abierta'
  ) THEN
    RAISE EXCEPTION 'La sesión de caja no está abierta o no pertenece a este taller'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS movimientos_caja_validar_sesion ON public.movimientos_caja;
CREATE TRIGGER movimientos_caja_validar_sesion
  BEFORE INSERT OR UPDATE OF sesion_id, taller_id
  ON public.movimientos_caja
  FOR EACH ROW EXECUTE FUNCTION public.validar_sesion_movimiento_caja();

CREATE OR REPLACE FUNCTION public.cerrar_sesion_caja(
  _sesion_id uuid,
  _efectivo_contado numeric,
  _observaciones text DEFAULT NULL
)
RETURNS public.caja_sesiones
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_sesion public.caja_sesiones;
  v_teorico numeric(14,2);
BEGIN
  IF _efectivo_contado IS NULL OR _efectivo_contado < 0 THEN
    RAISE EXCEPTION 'El efectivo contado debe ser mayor o igual a cero';
  END IF;

  SELECT * INTO v_sesion
  FROM public.caja_sesiones
  WHERE id = _sesion_id
    AND taller_id = public.mi_taller_id()
    AND estado = 'abierta'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'La sesión no existe, no pertenece al taller o ya está cerrada';
  END IF;

  SELECT (
    v_sesion.saldo_inicial
    + coalesce(sum(CASE WHEN m.tipo = 'ingreso' THEN m.monto ELSE -m.monto END), 0)
  )::numeric(14,2)
  INTO v_teorico
  FROM public.movimientos_caja m
  WHERE m.sesion_id = v_sesion.id
    AND m.medio_pago = 'efectivo';

  UPDATE public.caja_sesiones
  SET estado = 'cerrada',
      saldo_teorico_cierre = v_teorico,
      efectivo_contado = _efectivo_contado,
      diferencia = (_efectivo_contado - v_teorico)::numeric(14,2),
      observaciones_cierre = nullif(trim(_observaciones), ''),
      cerrada_por = auth.uid(),
      cerrada_en = now()
  WHERE id = v_sesion.id
  RETURNING * INTO v_sesion;

  RETURN v_sesion;
END;
$$;

REVOKE ALL ON FUNCTION public.validar_sesion_movimiento_caja() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.cerrar_sesion_caja(uuid,numeric,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cerrar_sesion_caja(uuid,numeric,text) TO authenticated;
