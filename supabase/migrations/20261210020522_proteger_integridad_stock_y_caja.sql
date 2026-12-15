CREATE OR REPLACE FUNCTION public.proteger_cantidad_stock_directa()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.cantidad IS DISTINCT FROM OLD.cantidad AND pg_trigger_depth() < 2 THEN
    RAISE EXCEPTION 'La existencia sólo puede modificarse mediante un movimiento de stock'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS stock_productos_proteger_cantidad ON public.stock_productos;
CREATE TRIGGER stock_productos_proteger_cantidad
  BEFORE UPDATE OF cantidad ON public.stock_productos
  FOR EACH ROW EXECUTE FUNCTION public.proteger_cantidad_stock_directa();

CREATE OR REPLACE FUNCTION public.validar_cierre_sesion_caja()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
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
    AND m.medio_pago = 'efectivo';

  NEW.saldo_teorico_cierre := v_teorico;
  NEW.diferencia := (NEW.efectivo_contado - v_teorico)::numeric(14,2);
  NEW.cerrada_en := coalesce(NEW.cerrada_en, now());
  NEW.cerrada_por := coalesce(NEW.cerrada_por, auth.uid());
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS caja_sesiones_validar_cierre ON public.caja_sesiones;
CREATE TRIGGER caja_sesiones_validar_cierre
  BEFORE UPDATE OF estado ON public.caja_sesiones
  FOR EACH ROW EXECUTE FUNCTION public.validar_cierre_sesion_caja();

REVOKE ALL ON FUNCTION public.proteger_cantidad_stock_directa() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.validar_cierre_sesion_caja() FROM PUBLIC, anon, authenticated;
