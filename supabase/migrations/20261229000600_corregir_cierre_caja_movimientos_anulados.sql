-- El cierre de caja debe usar el mismo conjunto de movimientos vigentes que la interfaz.
CREATE OR REPLACE FUNCTION public.cerrar_sesion_caja(_sesion_id uuid, _efectivo_contado numeric, _observaciones text DEFAULT NULL::text)
RETURNS public.caja_sesiones
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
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
    AND m.medio_pago = 'efectivo'
    AND m.anulado_en IS NULL;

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
$function$;

CREATE OR REPLACE FUNCTION public.validar_cierre_sesion_caja()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
DECLARE
  v_teorico numeric(14,2);
BEGIN
  IF OLD.estado <> 'abierta' OR NEW.estado <> 'cerrada' THEN
    RAISE EXCEPTION 'Una sesión de caja abierta sólo puede cerrarse una vez'
      USING ERRCODE = '23514';
  END IF;
  IF NEW.efectivo_contado IS NULL OR NEW.efectivo_contado < 0 THEN
    RAISE EXCEPTION 'El efectivo contado debe ser mayor o igual a cero'
      USING ERRCODE = '23514';
  END IF;

  SELECT (
    OLD.saldo_inicial
    + coalesce(sum(CASE WHEN m.tipo = 'ingreso' THEN m.monto ELSE -m.monto END), 0)
  )::numeric(14,2)
  INTO v_teorico
  FROM public.movimientos_caja m
  WHERE m.sesion_id = OLD.id
    AND m.medio_pago = 'efectivo'
    AND m.anulado_en IS NULL;

  NEW.saldo_teorico_cierre := v_teorico;
  NEW.diferencia := (NEW.efectivo_contado - v_teorico)::numeric(14,2);
  NEW.cerrada_en := coalesce(NEW.cerrada_en, now());
  NEW.cerrada_por := coalesce(NEW.cerrada_por, auth.uid());
  RETURN NEW;
END;
$function$;
