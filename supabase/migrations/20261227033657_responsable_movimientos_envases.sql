-- Registra quién realiza cada recarga o ajuste de un recipiente de fluidos.
CREATE OR REPLACE FUNCTION public.registrar_movimiento_envase_stock(
  p_envase_id uuid,
  p_operacion text,
  p_litros numeric,
  p_motivo text,
  p_empleado_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_taller uuid := public.mi_taller_id();
  v_envase public.stock_envases%ROWTYPE;
  v_producto public.stock_productos%ROWTYPE;
  v_nuevo_nivel numeric(12,2);
  v_diferencia numeric(12,2);
  v_movimiento uuid;
  v_empleado_nombre text;
BEGIN
  IF auth.uid() IS NULL OR v_taller IS NULL
     OR NOT public.has_role(auth.uid(), v_taller, 'dueno'::public.rol_taller) THEN
    RAISE EXCEPTION 'No autorizado para modificar recipientes';
  END IF;
  IF p_operacion NOT IN ('entrada','ajuste') OR p_litros IS NULL OR p_litros < 0 OR p_litros > 2000 THEN
    RAISE EXCEPTION 'Datos de litros inválidos';
  END IF;
  IF length(trim(coalesce(p_motivo,''))) < 3 THEN
    RAISE EXCEPTION 'Indicá un motivo de al menos 3 caracteres';
  END IF;

  SELECT concat_ws(' ', e.nombre, e.apellido)
    INTO v_empleado_nombre
  FROM public.empleados_taller e
  WHERE e.id = p_empleado_id AND e.taller_id = v_taller AND e.activo;
  IF v_empleado_nombre IS NULL THEN
    RAISE EXCEPTION 'Seleccioná un empleado activo de esta sucursal';
  END IF;

  SELECT * INTO v_envase
  FROM public.stock_envases
  WHERE id = p_envase_id AND taller_id = v_taller AND activo
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'El recipiente no pertenece a esta sucursal o está inactivo'; END IF;

  SELECT * INTO v_producto
  FROM public.stock_productos
  WHERE id = v_envase.producto_id AND taller_id = v_taller
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'No se encontró el producto asociado al recipiente'; END IF;

  IF p_operacion = 'entrada' THEN
    IF p_litros <= 0 THEN RAISE EXCEPTION 'La recarga debe ser mayor a cero'; END IF;
    v_nuevo_nivel := v_envase.litros_restantes + p_litros;
    IF v_nuevo_nivel > v_envase.capacidad_litros THEN
      RAISE EXCEPTION 'La recarga supera la capacidad. Disponible para cargar: % L', greatest(0, v_envase.capacidad_litros - v_envase.litros_restantes);
    END IF;
    v_diferencia := p_litros;
  ELSE
    IF p_litros > v_envase.capacidad_litros THEN
      RAISE EXCEPTION 'El nivel ajustado no puede superar la capacidad del recipiente';
    END IF;
    v_nuevo_nivel := p_litros;
    v_diferencia := v_nuevo_nivel - v_envase.litros_restantes;
    IF v_diferencia = 0 THEN RAISE EXCEPTION 'El nivel ya coincide con ese valor'; END IF;
  END IF;

  INSERT INTO public.stock_movimientos(
    taller_id, producto_id, tipo, cantidad, motivo, usuario_id, envase_id,
    empleado_taller_id, empleado_nombre
  ) VALUES (
    v_taller, v_producto.id,
    CASE WHEN v_diferencia > 0 THEN 'entrada' ELSE 'salida' END,
    abs(v_diferencia), trim(p_motivo), auth.uid(), v_envase.id,
    p_empleado_id, v_empleado_nombre
  ) RETURNING id INTO v_movimiento;

  UPDATE public.stock_envases
  SET litros_restantes = v_nuevo_nivel, updated_at = now()
  WHERE id = v_envase.id AND taller_id = v_taller;

  RETURN jsonb_build_object(
    'ok', true,
    'movimiento_id', v_movimiento,
    'litros_restantes', v_nuevo_nivel,
    'capacidad_litros', v_envase.capacidad_litros,
    'stock_producto', v_producto.cantidad + v_diferencia,
    'empleado', v_empleado_nombre
  );
END;
$$;

REVOKE ALL ON FUNCTION public.registrar_movimiento_envase_stock(uuid,text,numeric,text,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.registrar_movimiento_envase_stock(uuid,text,numeric,text,uuid) TO authenticated;
