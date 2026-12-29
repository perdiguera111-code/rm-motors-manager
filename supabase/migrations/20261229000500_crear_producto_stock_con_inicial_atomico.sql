-- Crear el producto y su stock inicial dentro de una sola transacción.
CREATE OR REPLACE FUNCTION public.crear_producto_stock_con_inicial(
  _codigo text,
  _nombre text,
  _stock_minimo numeric,
  _precio_costo numeric,
  _precio_venta numeric,
  _cantidad_inicial numeric
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO ''
AS $function$
DECLARE
  v_taller uuid := public.mi_taller_id();
  v_producto uuid;
BEGIN
  IF auth.uid() IS NULL OR v_taller IS NULL
     OR NOT public.has_role(auth.uid(), v_taller, 'dueno'::public.rol_taller) THEN
    RAISE EXCEPTION 'Sólo el dueño del taller puede crear productos'
      USING ERRCODE = '42501';
  END IF;

  IF _nombre IS NULL OR length(btrim(_nombre)) < 2 OR length(btrim(_nombre)) > 120
     OR _stock_minimo IS NULL OR _stock_minimo < 0
     OR _precio_costo IS NULL OR _precio_costo < 0
     OR _precio_venta IS NULL OR _precio_venta < 0
     OR _cantidad_inicial IS NULL OR _cantidad_inicial < 0 THEN
    RAISE EXCEPTION 'Revisá el nombre, stock mínimo, precios y cantidad inicial';
  END IF;

  INSERT INTO public.stock_productos(
    taller_id, codigo, nombre, cantidad, stock_minimo, precio_costo, precio_venta
  ) VALUES (
    v_taller, nullif(btrim(coalesce(_codigo, '')), ''), btrim(_nombre),
    0, _stock_minimo, _precio_costo, _precio_venta
  )
  RETURNING id INTO v_producto;

  IF _cantidad_inicial > 0 THEN
    INSERT INTO public.stock_movimientos(
      taller_id, producto_id, tipo, cantidad, motivo
    ) VALUES (
      v_taller, v_producto, 'ajuste', _cantidad_inicial, 'Stock inicial del producto'
    );
  END IF;

  RETURN v_producto;
END
$function$;

REVOKE ALL ON FUNCTION public.crear_producto_stock_con_inicial(text,text,numeric,numeric,numeric,numeric) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.crear_producto_stock_con_inicial(text,text,numeric,numeric,numeric,numeric) TO authenticated;
