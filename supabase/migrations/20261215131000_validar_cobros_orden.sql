CREATE OR REPLACE FUNCTION public.validar_pago_orden_sin_excedente()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path=public
AS $$
DECLARE
  v_total numeric(14,2);
  v_pagado numeric(14,2);
BEGIN
  IF NEW.tipo <> 'ingreso' OR NEW.orden_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT total INTO v_total
  FROM public.ordenes_trabajo
  WHERE id=NEW.orden_id AND taller_id=NEW.taller_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'La orden asociada al cobro no existe en esta sucursal';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.ordenes_trabajo
    WHERE id=NEW.orden_id AND taller_id=NEW.taller_id AND estado='cancelado'
  ) THEN
    RAISE EXCEPTION 'No se pueden registrar cobros en una orden cancelada';
  END IF;

  IF TG_OP='UPDATE' THEN
    SELECT coalesce(sum(monto),0) INTO v_pagado
    FROM public.movimientos_caja
    WHERE taller_id=NEW.taller_id AND orden_id=NEW.orden_id AND tipo='ingreso' AND id<>NEW.id;
  ELSE
    SELECT coalesce(sum(monto),0) INTO v_pagado
    FROM public.movimientos_caja
    WHERE taller_id=NEW.taller_id AND orden_id=NEW.orden_id AND tipo='ingreso';
  END IF;

  IF v_pagado + NEW.monto > coalesce(v_total,0) + 0.009 THEN
    RAISE EXCEPTION 'El cobro supera el saldo pendiente de la orden. Saldo disponible: %', greatest(0,coalesce(v_total,0)-v_pagado);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS movimientos_caja_validar_pago_orden ON public.movimientos_caja;
CREATE TRIGGER movimientos_caja_validar_pago_orden
BEFORE INSERT OR UPDATE OF monto,tipo,orden_id,taller_id
ON public.movimientos_caja
FOR EACH ROW
EXECUTE FUNCTION public.validar_pago_orden_sin_excedente();
