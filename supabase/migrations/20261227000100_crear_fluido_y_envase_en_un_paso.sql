-- Crea el artículo de fluido y su primer envase en una única transacción.
-- Si falla la creación del recipiente, también se revierte el producto nuevo.
CREATE OR REPLACE FUNCTION public.crear_fluido_y_envase(
  p_nombre text,
  p_tipo_envase text,
  p_capacidad_litros numeric,
  p_litros_iniciales numeric,
  p_marca text DEFAULT NULL,
  p_color text DEFAULT NULL,
  p_identificador text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_taller uuid := public.mi_taller_id();
  v_producto uuid;
  v_envase uuid;
BEGIN
  IF auth.uid() IS NULL OR v_taller IS NULL
     OR NOT public.has_role(auth.uid(), v_taller, 'dueno'::public.rol_taller) THEN
    RAISE EXCEPTION 'No autorizado para crear fluidos';
  END IF;

  IF p_nombre IS NULL OR length(trim(p_nombre)) < 2 OR length(trim(p_nombre)) > 120 THEN
    RAISE EXCEPTION 'Ingresá un nombre de fluido válido';
  END IF;

  INSERT INTO public.stock_productos(
    taller_id, nombre, cantidad, stock_minimo, precio_costo, precio_venta
  ) VALUES (
    v_taller, trim(p_nombre), 0, 0, 0, 0
  ) RETURNING id INTO v_producto;

  v_envase := public.crear_envase_stock(
    v_producto, p_tipo_envase, p_capacidad_litros, p_litros_iniciales,
    p_marca, p_color, p_identificador
  );

  RETURN v_envase;
END;
$$;

REVOKE ALL ON FUNCTION public.crear_fluido_y_envase(text,text,numeric,numeric,text,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crear_fluido_y_envase(text,text,numeric,numeric,text,text,text) TO authenticated;
