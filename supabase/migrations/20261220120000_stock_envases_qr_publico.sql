-- Envases independientes, QR público por sucursal y registro seguro de extracciones.
CREATE TABLE IF NOT EXISTS public.stock_envases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  taller_id uuid NOT NULL REFERENCES public.talleres(id) ON DELETE CASCADE,
  producto_id uuid NOT NULL REFERENCES public.stock_productos(id) ON DELETE RESTRICT,
  tipo_envase text NOT NULL CHECK (tipo_envase IN ('tambor','bidon','otro')),
  capacidad_litros numeric(10,2) NOT NULL CHECK (capacidad_litros > 0 AND capacidad_litros <= 2000),
  litros_restantes numeric(10,2) NOT NULL CHECK (litros_restantes >= 0 AND litros_restantes <= capacidad_litros),
  marca text,
  color text,
  identificador text,
  activo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS stock_envases_taller_activos_idx
  ON public.stock_envases(taller_id, activo, created_at DESC);

ALTER TABLE public.stock_movimientos
  ADD COLUMN IF NOT EXISTS envase_id uuid REFERENCES public.stock_envases(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS patente text,
  ADD COLUMN IF NOT EXISTS empleado_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS empleado_nombre text;

CREATE TABLE IF NOT EXISTS public.stock_qr_accesos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  taller_id uuid NOT NULL REFERENCES public.talleres(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  activo boolean NOT NULL DEFAULT true,
  creado_por uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  creado_en timestamptz NOT NULL DEFAULT now(),
  revocado_en timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS stock_qr_unico_activo_por_taller
  ON public.stock_qr_accesos(taller_id) WHERE activo;
ALTER TABLE public.stock_movimientos
  ADD COLUMN IF NOT EXISTS qr_acceso_id uuid REFERENCES public.stock_qr_accesos(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS stock_movimientos_qr_fecha_idx
  ON public.stock_movimientos(qr_acceso_id, created_at DESC) WHERE qr_acceso_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.avisos_stock_fluidos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  taller_id uuid NOT NULL REFERENCES public.talleres(id) ON DELETE CASCADE,
  usuario_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  movimiento_id uuid NOT NULL REFERENCES public.stock_movimientos(id) ON DELETE CASCADE,
  titulo text NOT NULL,
  mensaje text NOT NULL,
  leido_en timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(usuario_id, movimiento_id)
);
CREATE INDEX IF NOT EXISTS avisos_stock_fluidos_usuario_idx
  ON public.avisos_stock_fluidos(usuario_id, taller_id, created_at DESC);

ALTER TABLE public.stock_envases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_qr_accesos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.avisos_stock_fluidos ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.stock_envases FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.stock_qr_accesos FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.avisos_stock_fluidos FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.stock_envases TO authenticated;
GRANT SELECT ON public.avisos_stock_fluidos TO authenticated;
GRANT UPDATE (leido_en) ON public.avisos_stock_fluidos TO authenticated;
GRANT ALL ON public.stock_envases, public.stock_qr_accesos, public.avisos_stock_fluidos TO service_role;

DROP POLICY IF EXISTS "Sucursal consulta envases de fluidos" ON public.stock_envases;
CREATE POLICY "Sucursal consulta envases de fluidos" ON public.stock_envases
  FOR SELECT TO authenticated USING (taller_id = public.mi_taller_id());
DROP POLICY IF EXISTS "Sucursal elimina envases vacíos" ON public.stock_envases;
CREATE POLICY "Sucursal elimina envases vacíos" ON public.stock_envases
  FOR DELETE TO authenticated
  USING (taller_id = public.mi_taller_id() AND litros_restantes = 0);

DROP POLICY IF EXISTS "Usuario consulta sus avisos de fluidos" ON public.avisos_stock_fluidos;
CREATE POLICY "Usuario consulta sus avisos de fluidos" ON public.avisos_stock_fluidos
  FOR SELECT TO authenticated
  USING (usuario_id = auth.uid() AND taller_id = public.mi_taller_id());
DROP POLICY IF EXISTS "Usuario marca sus avisos de fluidos" ON public.avisos_stock_fluidos;
CREATE POLICY "Usuario marca sus avisos de fluidos" ON public.avisos_stock_fluidos
  FOR UPDATE TO authenticated
  USING (usuario_id = auth.uid() AND taller_id = public.mi_taller_id())
  WITH CHECK (usuario_id = auth.uid() AND taller_id = public.mi_taller_id());

-- Sólo se almacena el hash del token; el secreto original se entrega al generar o renovar el QR.
CREATE OR REPLACE FUNCTION public.crear_qr_stock_publico()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_taller uuid := public.mi_taller_id();
  v_empresa uuid;
  v_token text := replace(pg_catalog.gen_random_uuid()::text || pg_catalog.gen_random_uuid()::text, '-', '');
BEGIN
  IF v_taller IS NULL THEN RAISE EXCEPTION 'No hay una sucursal activa'; END IF;
  SELECT empresa_id INTO v_empresa FROM public.talleres WHERE id = v_taller;
  IF NOT (
    public.has_role(auth.uid(), v_taller, 'dueno'::public.rol_taller)
    OR EXISTS (SELECT 1 FROM public.empresa_miembros em WHERE em.empresa_id = v_empresa AND em.user_id = auth.uid() AND em.rol = 'propietario')
    OR EXISTS (SELECT 1 FROM public.empresa_sucursal_accesos a WHERE a.taller_id = v_taller AND a.user_id = auth.uid() AND a.puede_administrar)
  ) THEN RAISE EXCEPTION 'No tenés permisos para administrar el QR de esta sucursal'; END IF;

  UPDATE public.stock_qr_accesos SET activo = false, revocado_en = now()
  WHERE taller_id = v_taller AND activo;
  INSERT INTO public.stock_qr_accesos(taller_id, token_hash, creado_por)
  VALUES (v_taller, pg_catalog.md5(v_token), auth.uid());
  RETURN v_token;
END;
$$;

CREATE OR REPLACE FUNCTION public.estado_qr_stock_publico()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.stock_qr_accesos q
    JOIN public.talleres t ON t.id = q.taller_id
    WHERE q.taller_id = public.mi_taller_id() AND q.activo
      AND (
        public.has_role(auth.uid(), q.taller_id, 'dueno'::public.rol_taller)
        OR EXISTS (SELECT 1 FROM public.empresa_miembros em WHERE em.empresa_id = t.empresa_id AND em.user_id = auth.uid() AND em.rol = 'propietario')
        OR EXISTS (SELECT 1 FROM public.empresa_sucursal_accesos a WHERE a.taller_id = q.taller_id AND a.user_id = auth.uid() AND a.puede_administrar)
      )
  )
$$;

CREATE OR REPLACE FUNCTION public.revocar_qr_stock_publico()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_taller uuid := public.mi_taller_id();
  v_empresa uuid;
BEGIN
  SELECT empresa_id INTO v_empresa FROM public.talleres WHERE id = v_taller;
  IF v_taller IS NULL OR NOT (
    public.has_role(auth.uid(), v_taller, 'dueno'::public.rol_taller)
    OR EXISTS (SELECT 1 FROM public.empresa_miembros em WHERE em.empresa_id = v_empresa AND em.user_id = auth.uid() AND em.rol = 'propietario')
    OR EXISTS (SELECT 1 FROM public.empresa_sucursal_accesos a WHERE a.taller_id = v_taller AND a.user_id = auth.uid() AND a.puede_administrar)
  ) THEN RAISE EXCEPTION 'No tenés permisos para revocar el QR de esta sucursal'; END IF;
  UPDATE public.stock_qr_accesos SET activo = false, revocado_en = now()
  WHERE taller_id = v_taller AND activo;
  RETURN FOUND;
END;
$$;

CREATE OR REPLACE FUNCTION public.crear_envase_stock(
  p_producto_id uuid, p_tipo_envase text, p_capacidad_litros numeric, p_litros_iniciales numeric,
  p_marca text DEFAULT NULL, p_color text DEFAULT NULL, p_identificador text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_taller uuid := public.mi_taller_id();
  v_envase uuid;
  v_anterior numeric;
BEGIN
  IF v_taller IS NULL OR p_tipo_envase NOT IN ('tambor','bidon','otro')
     OR p_capacidad_litros <= 0 OR p_capacidad_litros > 2000
     OR p_litros_iniciales < 0 OR p_litros_iniciales > p_capacidad_litros THEN
    RAISE EXCEPTION 'Datos del envase inválidos';
  END IF;
  SELECT cantidad INTO v_anterior FROM public.stock_productos
  WHERE id = p_producto_id AND taller_id = v_taller FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'El producto no pertenece a esta sucursal'; END IF;

  INSERT INTO public.stock_envases(taller_id, producto_id, tipo_envase, capacidad_litros, litros_restantes, marca, color, identificador)
  VALUES (v_taller, p_producto_id, p_tipo_envase, p_capacidad_litros, p_litros_iniciales,
    nullif(trim(p_marca),''), nullif(trim(p_color),''), nullif(trim(p_identificador),'')) RETURNING id INTO v_envase;

  IF p_litros_iniciales > 0 THEN
    UPDATE public.stock_productos SET cantidad = cantidad + p_litros_iniciales
    WHERE id = p_producto_id AND taller_id = v_taller;
    INSERT INTO public.stock_movimientos(taller_id, producto_id, tipo, cantidad, cantidad_anterior, cantidad_resultante, motivo, usuario_id, envase_id)
    VALUES (v_taller, p_producto_id, 'entrada', p_litros_iniciales, v_anterior, v_anterior + p_litros_iniciales, 'Carga inicial de envase', auth.uid(), v_envase);
  END IF;
  RETURN v_envase;
END;
$$;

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

  SELECT coalesce(jsonb_agg(jsonb_build_object('id', empleados.user_id, 'nombre', empleados.nombre) ORDER BY empleados.nombre), '[]'::jsonb)
  INTO v_empleados
  FROM (
    SELECT DISTINCT u.user_id, coalesce(nullif(u.nombre_visible,''), nullif(u.nombre_perfil,''), 'Empleado del taller') AS nombre
    FROM (
      SELECT a.user_id, mp.nombre_visible, pu.nombre AS nombre_perfil
      FROM public.empresa_sucursal_accesos a
      JOIN public.perfiles_usuarios pu ON pu.user_id = a.user_id
      LEFT JOIN public.mecanicos_perfiles mp ON mp.user_id = a.user_id AND mp.taller_id = v_taller
      WHERE a.taller_id = v_taller
      UNION ALL
      SELECT mp.user_id, mp.nombre_visible, pu.nombre
      FROM public.mecanicos_perfiles mp
      LEFT JOIN public.perfiles_usuarios pu ON pu.user_id = mp.user_id
      WHERE mp.taller_id = v_taller
    ) u
  ) empleados;

  RETURN jsonb_build_object('taller', v_nombre, 'envases', v_envases, 'empleados', coalesce(v_empleados, '[]'::jsonb));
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
  v_qr_id uuid;
  v_despachos_minuto integer;
  v_envase public.stock_envases%ROWTYPE;
  v_producto public.stock_productos%ROWTYPE;
  v_empleado text;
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
     OR p_litros > 2000 OR length(v_patente) < 5 OR length(v_patente) > 10 THEN
    RAISE EXCEPTION 'Revisá los datos del despacho';
  END IF;

  SELECT q.taller_id, q.id INTO v_taller, v_qr_id
  FROM public.stock_qr_accesos q
  WHERE q.token_hash = pg_catalog.md5(p_token) AND q.activo
  FOR UPDATE;
  IF v_taller IS NULL THEN RAISE EXCEPTION 'QR inválido o revocado'; END IF;

  SELECT count(*) INTO v_despachos_minuto FROM public.stock_movimientos
  WHERE qr_acceso_id = v_qr_id AND created_at > now() - interval '1 minute';
  IF v_despachos_minuto >= 10 THEN RAISE EXCEPTION 'Se alcanzó el límite temporal de registros. Esperá un minuto e intentá nuevamente.'; END IF;

  SELECT coalesce(nullif(mp.nombre_visible,''), nullif(pu.nombre,''), 'Empleado del taller')
  INTO v_empleado
  FROM public.empresa_sucursal_accesos a
  JOIN public.perfiles_usuarios pu ON pu.user_id = a.user_id
  LEFT JOIN public.mecanicos_perfiles mp ON mp.user_id = a.user_id AND mp.taller_id = v_taller
  WHERE a.taller_id = v_taller AND a.user_id = p_empleado_id
  UNION
  SELECT mp.nombre_visible FROM public.mecanicos_perfiles mp
  WHERE mp.taller_id = v_taller AND mp.user_id = p_empleado_id
  LIMIT 1;
  IF v_empleado IS NULL THEN RAISE EXCEPTION 'El empleado no pertenece a esta sucursal'; END IF;

  SELECT * INTO v_envase FROM public.stock_envases
  WHERE id = p_envase_id AND taller_id = v_taller AND activo FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'El envase no está disponible en esta sucursal'; END IF;
  IF v_envase.litros_restantes < p_litros THEN RAISE EXCEPTION 'El envase no tiene litros suficientes'; END IF;

  SELECT * INTO v_producto FROM public.stock_productos
  WHERE id = v_envase.producto_id AND taller_id = v_taller FOR UPDATE;
  IF NOT FOUND OR v_producto.cantidad < p_litros THEN RAISE EXCEPTION 'El stock total del producto no alcanza para este despacho'; END IF;

  SELECT count(*), (array_agg(id))[1] INTO v_vehiculos_coincidentes, v_vehiculo
  FROM public.vehiculos
  WHERE taller_id = v_taller AND upper(regexp_replace(patente, '[^A-Za-z0-9]', '', 'g')) = v_patente;
  IF v_vehiculos_coincidentes = 1 THEN
    SELECT id INTO v_orden FROM public.ordenes_trabajo
    WHERE taller_id = v_taller AND vehiculo_id = v_vehiculo ORDER BY created_at DESC LIMIT 1;
  ELSIF v_vehiculos_coincidentes > 1 THEN
    v_patente_ambigua := true;
  END IF;

  v_antes := v_producto.cantidad;
  v_despues := v_antes - p_litros;
  UPDATE public.stock_envases SET litros_restantes = litros_restantes - p_litros, updated_at = now()
  WHERE id = v_envase.id AND taller_id = v_taller;
  UPDATE public.stock_productos SET cantidad = v_despues WHERE id = v_producto.id AND taller_id = v_taller;

  INSERT INTO public.stock_movimientos(
    taller_id, producto_id, tipo, cantidad, cantidad_anterior, cantidad_resultante, motivo,
    orden_id, usuario_id, envase_id, patente, empleado_user_id, empleado_nombre, qr_acceso_id
  ) VALUES (
    v_taller, v_producto.id, 'salida', p_litros, v_antes, v_despues,
    'Despacho por QR público · ' || v_patente, v_orden, NULL, v_envase.id, v_patente, p_empleado_id, v_empleado, v_qr_id
  ) RETURNING id INTO v_movimiento;

  INSERT INTO public.avisos_stock_fluidos(taller_id, usuario_id, movimiento_id, titulo, mensaje)
  SELECT v_taller, a.user_id, v_movimiento, 'Extracción de fluido registrada',
    format('%s L de %s · %s · %s', p_litros, v_producto.nombre, v_patente, v_empleado)
  FROM public.empresa_sucursal_accesos a WHERE a.taller_id = v_taller
  ON CONFLICT (usuario_id, movimiento_id) DO NOTHING;

  INSERT INTO public.avisos_stock_fluidos(taller_id, usuario_id, movimiento_id, titulo, mensaje)
  SELECT v_taller, em.user_id, v_movimiento, 'Extracción de fluido registrada',
    format('%s L de %s · %s · %s', p_litros, v_producto.nombre, v_patente, v_empleado)
  FROM public.talleres t
  JOIN public.empresa_miembros em ON em.empresa_id = t.empresa_id AND em.rol = 'propietario'
  WHERE t.id = v_taller
  ON CONFLICT (usuario_id, movimiento_id) DO NOTHING;

  RETURN jsonb_build_object('ok', true, 'movimiento_id', v_movimiento,
    'litros_restantes', v_envase.litros_restantes - p_litros,
    'orden_vinculada', v_orden IS NOT NULL, 'patente_ambigua', v_patente_ambigua);
END;
$$;

REVOKE ALL ON FUNCTION public.crear_qr_stock_publico() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.estado_qr_stock_publico() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.revocar_qr_stock_publico() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.crear_envase_stock(uuid,text,numeric,numeric,text,text,text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.obtener_datos_qr_stock(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.registrar_despacho_stock_publico(text,uuid,numeric,text,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.crear_qr_stock_publico() TO authenticated;
GRANT EXECUTE ON FUNCTION public.estado_qr_stock_publico() TO authenticated;
GRANT EXECUTE ON FUNCTION public.revocar_qr_stock_publico() TO authenticated;
GRANT EXECUTE ON FUNCTION public.crear_envase_stock(uuid,text,numeric,numeric,text,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.obtener_datos_qr_stock(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.registrar_despacho_stock_publico(text,uuid,numeric,text,uuid) TO anon, authenticated;
