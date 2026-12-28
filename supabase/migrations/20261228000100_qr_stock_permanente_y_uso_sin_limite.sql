-- El QR público de fluidos es permanente y reutilizable.
-- El token se guarda para que el dueño pueda volver a mostrar/imprimir el mismo QR.
-- La tabla no concede lectura directa a anon ni authenticated; el token solo sale
-- por esta función, luego de comprobar permisos de administración del taller.
ALTER TABLE public.stock_qr_accesos
  ADD COLUMN IF NOT EXISTS token_publico text;

COMMENT ON COLUMN public.stock_qr_accesos.token_publico IS
  'Token bearer del QR público. Solo se entrega mediante crear_qr_stock_publico tras validar permisos; la tabla no es accesible directamente por clientes.';

CREATE OR REPLACE FUNCTION public.crear_qr_stock_publico()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_taller uuid := public.mi_taller_id();
  v_empresa uuid;
  v_token text;
  v_existente text;
BEGIN
  IF v_taller IS NULL THEN
    RAISE EXCEPTION 'No hay una sucursal activa';
  END IF;

  SELECT empresa_id INTO v_empresa
  FROM public.talleres
  WHERE id = v_taller
  FOR UPDATE;

  IF NOT (
    public.has_role(auth.uid(), v_taller, 'dueno'::public.rol_taller)
    OR EXISTS (
      SELECT 1 FROM public.empresa_miembros em
      WHERE em.empresa_id = v_empresa
        AND em.user_id = auth.uid()
        AND em.rol = 'propietario'
    )
    OR EXISTS (
      SELECT 1 FROM public.empresa_sucursal_accesos a
      WHERE a.taller_id = v_taller
        AND a.user_id = auth.uid()
        AND a.puede_administrar
    )
  ) THEN
    RAISE EXCEPTION 'No tenés permisos para administrar el QR de esta sucursal';
  END IF;

  -- Si ya existe un QR permanente, devolver siempre el mismo token.
  -- No se revocan ni se rotan los QR anteriores por volver a abrir esta pantalla.
  SELECT q.token_publico INTO v_existente
  FROM public.stock_qr_accesos q
  WHERE q.taller_id = v_taller
    AND q.activo
    AND q.token_publico IS NOT NULL
  ORDER BY q.creado_en DESC
  LIMIT 1;

  IF v_existente IS NOT NULL THEN
    RETURN v_existente;
  END IF;

  v_token := replace(
    pg_catalog.gen_random_uuid()::text ||
    pg_catalog.gen_random_uuid()::text,
    '-', ''
  );

  -- Los QR históricos que solo guardaban el hash siguen válidos.
  -- Se crea un token recuperable para uso permanente sin invalidar esas copias.
  INSERT INTO public.stock_qr_accesos(taller_id, token_hash, token_publico, creado_por)
  VALUES (v_taller, pg_catalog.md5(v_token), v_token, auth.uid());

  RETURN v_token;
END;
$$;

REVOKE ALL ON FUNCTION public.crear_qr_stock_publico() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crear_qr_stock_publico() TO authenticated;

-- El QR no se consume tras una extracción ni tiene un cupo de usos por minuto.
-- Se mantienen las validaciones de sucursal, empleado, envase y litros disponibles.
CREATE OR REPLACE FUNCTION public.registrar_despacho_stock_publico(
  p_token text,
  p_envase_id uuid,
  p_litros numeric,
  p_patente text,
  p_empleado_id uuid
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
  IF p_token IS NULL OR length(p_token) <> 64
     OR p_litros IS NULL OR p_litros <= 0
     OR p_litros > 2000
     OR (v_patente <> '' AND (length(v_patente) < 5 OR length(v_patente) > 10)) THEN
    RAISE EXCEPTION 'Revisá los datos del despacho';
  END IF;

  SELECT q.taller_id, q.id, t.empresa_id
    INTO v_taller, v_qr_id, v_empresa
  FROM public.stock_qr_accesos q
  JOIN public.talleres t ON t.id = q.taller_id
  WHERE q.token_hash = pg_catalog.md5(p_token)
    AND q.activo
    AND t.activa
  FOR UPDATE OF q;

  IF v_taller IS NULL THEN
    RAISE EXCEPTION 'QR inválido o revocado';
  END IF;

  SELECT concat_ws(' ', e.nombre, e.apellido), te.nombre
    INTO v_empleado, v_empleado_sucursal
  FROM public.empleados_taller e
  JOIN public.talleres te ON te.id = e.taller_id AND te.activa
  WHERE e.id = p_empleado_id
    AND e.activo
    AND (
      (v_empresa IS NOT NULL AND te.empresa_id = v_empresa)
      OR (v_empresa IS NULL AND te.id = v_taller)
    );

  IF v_empleado IS NULL THEN
    RAISE EXCEPTION 'El empleado no está activo en esta organización';
  END IF;

  SELECT * INTO v_envase
  FROM public.stock_envases
  WHERE id = p_envase_id
    AND taller_id = v_taller
    AND activo
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'El envase no está disponible en esta sucursal';
  END IF;

  IF v_envase.litros_restantes < p_litros THEN
    RAISE EXCEPTION 'El envase no tiene litros suficientes';
  END IF;

  SELECT * INTO v_producto
  FROM public.stock_productos
  WHERE id = v_envase.producto_id
    AND taller_id = v_taller
  FOR UPDATE;

  IF NOT FOUND OR v_producto.cantidad < p_litros THEN
    RAISE EXCEPTION 'El stock total del producto no alcanza para este despacho';
  END IF;

  IF v_patente <> '' THEN
    SELECT count(*), (array_agg(id))[1]
      INTO v_vehiculos_coincidentes, v_vehiculo
    FROM public.vehiculos
    WHERE taller_id = v_taller
      AND upper(regexp_replace(patente, '[^A-Za-z0-9]', '', 'g')) = v_patente;

    IF v_vehiculos_coincidentes = 1 THEN
      SELECT id INTO v_orden
      FROM public.ordenes_trabajo
      WHERE taller_id = v_taller
        AND vehiculo_id = v_vehiculo
      ORDER BY created_at DESC
      LIMIT 1;
    ELSIF v_vehiculos_coincidentes > 1 THEN
      v_patente_ambigua := true;
    END IF;
  END IF;

  v_antes := v_producto.cantidad;
  v_despues := v_antes - p_litros;

  UPDATE public.stock_envases
  SET litros_restantes = litros_restantes - p_litros,
      updated_at = now()
  WHERE id = v_envase.id
    AND taller_id = v_taller;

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
      CASE WHEN v_patente <> '' THEN ' · ' || v_patente ELSE '' END,
      v_empleado, v_empleado_sucursal)
  FROM public.empresa_sucursal_accesos a
  WHERE a.taller_id = v_taller
  ON CONFLICT (usuario_id, movimiento_id) DO NOTHING;

  INSERT INTO public.avisos_stock_fluidos(taller_id, usuario_id, movimiento_id, titulo, mensaje)
  SELECT v_taller, em.user_id, v_movimiento, 'Extracción de fluido registrada',
    format('%s L de %s%s · %s (%s)', p_litros, v_producto.nombre,
      CASE WHEN v_patente <> '' THEN ' · ' || v_patente ELSE '' END,
      v_empleado, v_empleado_sucursal)
  FROM public.talleres t
  JOIN public.empresa_miembros em
    ON em.empresa_id = t.empresa_id
   AND em.rol = 'propietario'
  WHERE t.id = v_taller
  ON CONFLICT (usuario_id, movimiento_id) DO NOTHING;

  RETURN jsonb_build_object(
    'ok', true,
    'movimiento_id', v_movimiento,
    'litros_restantes', v_envase.litros_restantes - p_litros,
    'orden_vinculada', v_orden IS NOT NULL,
    'patente_ambigua', v_patente_ambigua,
    'patente_informada', v_patente <> '',
    'empleado_sucursal', v_empleado_sucursal,
    'sucursal_despacho', (SELECT nombre FROM public.talleres WHERE id = v_taller)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.registrar_despacho_stock_publico(text,uuid,numeric,text,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.registrar_despacho_stock_publico(text,uuid,numeric,text,uuid) TO anon, authenticated;
