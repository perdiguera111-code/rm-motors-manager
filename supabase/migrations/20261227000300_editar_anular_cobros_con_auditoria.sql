-- Permite corregir y anular cobros sin borrar el rastro contable.
-- El trigger de auditoría existente registra los valores anteriores y nuevos.
ALTER TABLE public.movimientos_caja
  ADD COLUMN IF NOT EXISTS anulado_en timestamptz,
  ADD COLUMN IF NOT EXISTS anulado_por uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS anulado_motivo text;

CREATE INDEX IF NOT EXISTS movimientos_caja_orden_activos_idx
  ON public.movimientos_caja(taller_id, orden_id)
  WHERE orden_id IS NOT NULL AND anulado_en IS NULL;

CREATE OR REPLACE FUNCTION public.validar_pago_orden_sin_excedente()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_total numeric(14,2);
  v_pagado numeric(14,2);
BEGIN
  IF NEW.anulado_en IS NOT NULL OR NEW.tipo <> 'ingreso' OR NEW.orden_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT total INTO v_total
  FROM public.ordenes_trabajo
  WHERE id = NEW.orden_id AND taller_id = NEW.taller_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'La orden asociada al cobro no existe en esta sucursal';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.ordenes_trabajo
    WHERE id = NEW.orden_id AND taller_id = NEW.taller_id AND estado = 'cancelado'
  ) THEN
    RAISE EXCEPTION 'No se pueden registrar cobros en una orden cancelada';
  END IF;

  SELECT coalesce(sum(monto), 0) INTO v_pagado
  FROM public.movimientos_caja
  WHERE taller_id = NEW.taller_id
    AND orden_id = NEW.orden_id
    AND tipo = 'ingreso'
    AND anulado_en IS NULL
    AND id <> CASE WHEN TG_OP = 'UPDATE' THEN NEW.id ELSE '00000000-0000-0000-0000-000000000000'::uuid END;

  IF v_pagado + NEW.monto > coalesce(v_total, 0) + 0.009 THEN
    RAISE EXCEPTION 'El cobro supera el saldo pendiente de la orden. Saldo disponible: %',
      greatest(0, coalesce(v_total, 0) - v_pagado);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS movimientos_caja_validar_pago_orden ON public.movimientos_caja;
CREATE TRIGGER movimientos_caja_validar_pago_orden
BEFORE INSERT OR UPDATE OF monto, tipo, orden_id, taller_id, anulado_en
ON public.movimientos_caja
FOR EACH ROW
EXECUTE FUNCTION public.validar_pago_orden_sin_excedente();
