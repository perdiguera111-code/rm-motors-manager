-- Usa la lista de empleados internos de la sucursal, tengan o no usuario de plataforma.
CREATE OR REPLACE FUNCTION public.obtener_datos_qr_stock(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_taller uuid;
  v_nombre text;
  v_envases jsonb;
  v_empleados jsonb;
BEGIN
  IF p_token IS NULL OR length(p_token) <> 64 THEN RAISE EXCEPTION 'QR inválido o vencido'; END IF;
  SELECT q.taller_id, t.nombre INTO v_taller, v_nombre
  FROM public.stock_qr_accesos q JOIN public.talleres t ON t.id = q.taller_id
  WHERE q.token_hash = pg_catalog.md5(p_token) AND q.activo LIMIT 1;
  IF v_taller IS NULL THEN RAISE EXCEPTION 'QR inválido o revocado'; END IF;

  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id', e.id, 'producto', p.nombre, 'tipo', e.tipo_envase, 'capacidad', e.capacidad_litros,
    'restante', e.litros_restantes, 'marca', e.marca, 'color', e.color, 'identificador', e.identificador
  ) ORDER BY p.nombre, e.created_at), '[]'::jsonb)
  INTO v_envases
  FROM public.stock_envases e
  JOIN public.stock_productos p ON p.id = e.producto_id AND p.taller_id = e.taller_id
  WHERE e.taller_id = v_taller AND e.activo AND e.litros_restantes > 0;

  SELECT coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'nombre', concat_ws(' ', e.nombre, e.apellido)) ORDER BY e.nombre, e.apellido), '[]'::jsonb)
  INTO v_empleados
  FROM public.empleados_taller e
  WHERE e.taller_id = v_taller AND e.activo;

  RETURN jsonb_build_object('taller', v_nombre, 'envases', v_envases, 'empleados', coalesce(v_empleados, '[]'::jsonb));
END;
$$;

REVOKE ALL ON FUNCTION public.obtener_datos_qr_stock(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.obtener_datos_qr_stock(text) TO anon, authenticated;
