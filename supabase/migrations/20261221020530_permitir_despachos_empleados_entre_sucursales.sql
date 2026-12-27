-- Permite que el QR de una sucursal liste empleados activos de cualquier
-- sucursal activa de la misma organización, sin mover el stock de origen.
CREATE OR REPLACE FUNCTION public.obtener_datos_qr_stock(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_taller uuid;
  v_empresa uuid;
  v_nombre text;
  v_envases jsonb;
  v_empleados jsonb;
BEGIN
  IF p_token IS NULL OR length(p_token) <> 64 THEN
    RAISE EXCEPTION 'QR inválido o vencido';
  END IF;

  SELECT q.taller_id, t.empresa_id, t.nombre
    INTO v_taller, v_empresa, v_nombre
  FROM public.stock_qr_accesos q
  JOIN public.talleres t ON t.id = q.taller_id
  WHERE q.token_hash = pg_catalog.md5(p_token)
    AND q.activo AND t.activa
  LIMIT 1;

  IF v_taller IS NULL THEN
    RAISE EXCEPTION 'QR inválido o revocado';
  END IF;

  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id', e.id, 'producto', p.nombre, 'tipo', e.tipo_envase,
    'capacidad', e.capacidad_litros, 'restante', e.litros_restantes,
    'marca', e.marca, 'color', e.color, 'identificador', e.identificador
  ) ORDER BY p.nombre, e.created_at), '[]'::jsonb)
  INTO v_envases
  FROM public.stock_envases e
  JOIN public.stock_productos p
    ON p.id = e.producto_id AND p.taller_id = e.taller_id
  WHERE e.taller_id = v_taller AND e.activo AND e.litros_restantes > 0;

  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id', e.id,
    'nombre', concat_ws(' ', e.nombre, e.apellido),
    'sucursal', te.nombre,
    'sucursal_id', te.id
  ) ORDER BY te.nombre, e.nombre, e.apellido), '[]'::jsonb)
  INTO v_empleados
  FROM public.empleados_taller e
  JOIN public.talleres te ON te.id = e.taller_id AND te.activa
  WHERE e.activo
    AND (
      (v_empresa IS NOT NULL AND te.empresa_id = v_empresa)
      OR (v_empresa IS NULL AND te.id = v_taller)
    );

  RETURN jsonb_build_object(
    'taller', v_nombre,
    'envases', coalesce(v_envases, '[]'::jsonb),
    'empleados', coalesce(v_empleados, '[]'::jsonb)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.registrar_despacho_stock_publico(
  p_token text, p_envase_id uuid, p_litros numeric, p_patente text, p_empleado_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_taller uuid;
  v_empresa uuid;
  v_qr_id uuid;
  v_despachos_minuto integer;
  v_envase public.stock_envases%ROWTYPE;
  v_producto public.stock_productos%ROWTYPE;
  v_empleado text;
  v_empleado_sucursal text;
  v_patente text := upper(regexp_replace(coalesce(p_patente,''), '[^A-Za-z0-9]', '', 'g'));
  v_vehiculo uuid;
  v_vehiculos_coincidentes integer := 0;
  v_patente_ambigua boolean := false;
  v_orden uuid;
  v_movimiento uuid;
  v_antes numeric;
  v_despues numeric;
BEGIN
  IF p_token IS NULL OR length(p_token) <> 64 OR p_litros IS NULL OR p_litros <= 0
     OR p_litros > 2000 OR (v_patente <> '' AND (length(v_patente) < 5 OR length(v_patente) > 10)) THEN
    RAISE EXCEPTION 'Revisá los datos del despacho';
  END IF;

  SELECT q.taller_id, q.id, t.empresa_id
    INTO v_taller, v_qr_id, v_empresa
  FROM public.stock_qr_accesos q
  JOIN public.talleres t ON t.id = q.taller_id
  WHERE q.token_hash = pg_catalog.md5(p_token) AND q.activo AND t.activa
  FOR UPDATE OF q;

  IF v_taller IS NULL THEN RAISE EXCEPTION 'QR inválido o revocado'; END IF;

  SELECT count(*) INTO v_despachos_minuto FROM public.stock_movimientos
  WHERE qr_acceso_id = v_qr_id AND created_at > now() - interval '1 minute';
  IF v_despachos_minuto >= 10 THEN
    RAISE EXCEPTION 'Se alcanzó el límite temporal de registros. Esperá un minuto e intentá nuevamente.';
  END IF;

  SELECT concat_ws(' ', e.nombre, e.apellido), te.nombre
    INTO v_empleado, v_empleado_sucursal
  FROM public.empleados_taller e
  JOIN public.talleres te ON te.id = e.taller_id AND te.activa
  WHERE e.id = p_empleado_id AND e.activo
    AND (
      (v_empresa IS NOT NULL AND te.empresa_id = v_empresa)
      OR (v_empresa IS NULL AND te.id = v_taller)
    );
  IF v_empleado IS NULL THEN
    RAISE EXCEPTION 'El empleado no está activo en esta organización';
  END IF;

  SELECT * INTO v_envase FROM public.stock_envases
  WHERE id = p_envase_id AND taller_id = v_taller AND activo FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'El envase no está disponible en esta sucursal'; END IF;
  IF v_envase.litros_restantes < p_litros THEN RAISE EXCEPTION 'El envase no tiene litros suficientes'; END IF;

  SELECT * INTO v_producto FROM public.stock_productos
  WHERE id = v_envase.producto_id AND taller_id = v_taller FOR UPDATE;
  IF NOT FOUND OR v_producto.cantidad < p_litros THEN
    RAISE EXCEPTION 'El stock total del producto no alcanza para este despacho';
  END IF;

  IF v_patente <> '' THEN
    SELECT count(*), (array_agg(id))[1] INTO v_vehiculos_coincidentes, v_vehiculo
    FROM public.vehiculos
    WHERE taller_id = v_taller
      AND upper(regexp_replace(patente, '[^A-Za-z0-9]', '', 'g')) = v_patente;

    IF v_vehiculos_coincidentes = 1 THEN
      SELECT id INTO v_orden FROM public.ordenes_trabajo
      WHERE taller_id = v_taller AND vehiculo_id = v_vehiculo
      ORDER BY created_at DESC LIMIT 1;
    ELSIF v_vehiculos_coincidentes > 1 THEN
      v_patente_ambigua := true;
    END IF;
  END IF;

  v_antes := v_producto.cantidad;
  v_despues := v_antes - p_litros;
  UPDATE public.stock_envases
  SET litros_restantes = litros_restantes - p_litros, updated_at = now()
  WHERE id = v_envase.id AND taller_id = v_taller;

  INSERT INTO public.stock_movimientos(
    taller_id, producto_id, tipo, cantidad, cantidad_anterior, cantidad_resultante,
    motivo, orden_id, usuario_id, envase_id, patente, empleado_user_id,
    empleado_taller_id, empleado_nombre, qr_acceso_id
  ) VALUES (
    v_taller, v_producto.id, 'salida', p_litros, v_antes, v_despues,
    'Despacho por QR público' || CASE WHEN v_patente <> '' THEN ' · ' || v_patente ELSE '' END,
    v_orden, NULL, v_envase.id, nullif(v_patente, ''), NULL,
    p_empleado_id, v_empleado || ' · ' || v_empleado_sucursal, v_qr_id
  ) RETURNING id INTO v_movimiento;

  INSERT INTO public.avisos_stock_fluidos(taller_id, usuario_id, movimiento_id, titulo, mensaje)
  SELECT v_taller, a.user_id, v_movimiento, 'Extracción de fluido registrada',
    format('%s L de %s%s · %s (%s)', p_litros, v_producto.nombre,
      CASE WHEN v_patente <> '' THEN ' · ' || v_patente ELSE '' END, v_empleado, v_empleado_sucursal)
  FROM public.empresa_sucursal_accesos a
  WHERE a.taller_id = v_taller
  ON CONFLICT (usuario_id, movimiento_id) DO NOTHING;

  INSERT INTO public.avisos_stock_fluidos(taller_id, usuario_id, movimiento_id, titulo, mensaje)
  SELECT v_taller, em.user_id, v_movimiento, 'Extracción de fluido registrada',
    format('%s L de %s%s · %s (%s)', p_litros, v_producto.nombre,
      CASE WHEN v_patente <> '' THEN ' · ' || v_patente ELSE '' END, v_empleado, v_empleado_sucursal)
  FROM public.talleres t
  JOIN public.empresa_miembros em
    ON em.empresa_id = t.empresa_id AND em.rol = 'propietario'
  WHERE t.id = v_taller
  ON CONFLICT (usuario_id, movimiento_id) DO NOTHING;

  RETURN jsonb_build_object(
    'ok', true, 'movimiento_id', v_movimiento,
    'litros_restantes', v_envase.litros_restantes - p_litros,
    'orden_vinculada', v_orden IS NOT NULL,
    'patente_ambigua', v_patente_ambigua,
    'patente_informada', v_patente <> '',
    'empleado_sucursal', v_empleado_sucursal,
    'sucursal_despacho', (SELECT nombre FROM public.talleres WHERE id = v_taller)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.obtener_datos_qr_stock(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.obtener_datos_qr_stock(text) TO anon, authenticated;
REVOKE ALL ON FUNCTION public.registrar_despacho_stock_publico(text,uuid,numeric,text,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.registrar_despacho_stock_publico(text,uuid,numeric,text,uuid) TO anon, authenticated;