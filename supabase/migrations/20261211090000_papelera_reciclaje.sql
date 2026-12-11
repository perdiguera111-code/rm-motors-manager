-- Papelera de reciclaje reversible para registros operativos.
-- Los registros permanecen en sus tablas para preservar FK, historiales y adjuntos.
-- Un DELETE normal los oculta mediante RLS y crea una entrada recuperable; nunca los destruye.

CREATE TABLE IF NOT EXISTS public.papelera_registros (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE RESTRICT,
  sucursal_id uuid NOT NULL REFERENCES public.talleres(id) ON DELETE RESTRICT,
  sucursal_nombre text NOT NULL,
  tabla text NOT NULL,
  registro_id uuid NOT NULL,
  datos_originales jsonb NOT NULL,
  eliminado_por uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  eliminado_por_nombre text NOT NULL,
  eliminado_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tabla, registro_id)
);

CREATE INDEX IF NOT EXISTS papelera_empresa_fecha_idx
  ON public.papelera_registros(empresa_id, eliminado_en DESC);
CREATE INDEX IF NOT EXISTS papelera_sucursal_fecha_idx
  ON public.papelera_registros(sucursal_id, eliminado_en DESC);

ALTER TABLE public.papelera_registros ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.papelera_registros FROM anon, authenticated;
GRANT SELECT ON public.papelera_registros TO authenticated;
GRANT ALL ON public.papelera_registros TO service_role;

CREATE POLICY "Dueños consultan papelera de sus sucursales"
  ON public.papelera_registros FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), sucursal_id, 'dueno'::public.rol_taller)
    OR public.es_propietario_empresa(empresa_id)
  );

CREATE OR REPLACE FUNCTION public.enviar_a_papelera_registro()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_datos jsonb := to_jsonb(OLD);
  v_sucursal_id uuid;
  v_empresa_id uuid;
  v_sucursal_nombre text;
  v_actor uuid := auth.uid();
  v_actor_nombre text;
  v_registro_id uuid;
BEGIN
  IF NOT (v_datos ? 'id') OR NOT (v_datos ? 'taller_id') THEN
    RAISE EXCEPTION 'Este registro no admite eliminación recuperable';
  END IF;

  v_sucursal_id := nullif(v_datos->>'taller_id', '')::uuid;
  v_registro_id := nullif(v_datos->>'id', '')::uuid;

  SELECT t.empresa_id, t.nombre
    INTO v_empresa_id, v_sucursal_nombre
  FROM public.talleres t
  WHERE t.id = v_sucursal_id;

  IF v_empresa_id IS NULL OR v_registro_id IS NULL THEN
    RAISE EXCEPTION 'No se pudo identificar la sucursal o el registro';
  END IF;

  SELECT coalesce(
    (SELECT nullif(trim(p.nombre), '') FROM public.perfiles_usuarios p WHERE p.user_id = v_actor),
    (SELECT nullif(trim(u.raw_user_meta_data->>'full_name'), '') FROM auth.users u WHERE u.id = v_actor),
    CASE WHEN v_actor IS NULL THEN 'Sistema' ELSE 'Usuario' END
  ) INTO v_actor_nombre;

  INSERT INTO public.papelera_registros (
    empresa_id, sucursal_id, sucursal_nombre, tabla, registro_id,
    datos_originales, eliminado_por, eliminado_por_nombre
  ) VALUES (
    v_empresa_id, v_sucursal_id, v_sucursal_nombre, TG_TABLE_NAME, v_registro_id,
    jsonb_strip_nulls(jsonb_build_object(
      'nombre', v_datos->'nombre',
      'patente', v_datos->'patente',
      'numero', v_datos->'numero',
      'titulo', v_datos->'titulo',
      'descripcion', v_datos->'descripcion',
      'marca', v_datos->'marca',
      'modelo', v_datos->'modelo'
    )), v_actor, coalesce(v_actor_nombre, 'Usuario')
  )
  ON CONFLICT (tabla, registro_id) DO NOTHING;

  -- La auditoría conserva el evento, pero excluye valores personales y credenciales.
  INSERT INTO public.auditoria_actividad (
    empresa_id, sucursal_id, sucursal_nombre, actor_user_id, actor_nombre,
    tabla, registro_id, accion, campos_modificados, datos_anteriores, datos_nuevos
  ) VALUES (
    v_empresa_id, v_sucursal_id, v_sucursal_nombre, v_actor,
    coalesce(v_actor_nombre, 'Usuario'), TG_TABLE_NAME, v_registro_id,
    'DELETE', ARRAY['papelera'],
    v_datos - ARRAY['dni_cuit','telefono','email','direccion','qr_token','token_hash','fotos','logo_url'],
    NULL
  );

  -- No se ejecuta el DELETE físico. La política restrictiva oculta la fila.
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.enviar_a_papelera_registro() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.registro_en_papelera(_tabla text, _registro_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.papelera_registros p
    WHERE p.tabla = _tabla
      AND p.registro_id = _registro_id
      AND (
        public.has_role(auth.uid(), p.sucursal_id, 'dueno'::public.rol_taller)
        OR public.has_role(auth.uid(), p.sucursal_id, 'mecanico'::public.rol_taller)
        OR public.es_propietario_empresa(p.empresa_id)
      )
  )
$$;

REVOKE ALL ON FUNCTION public.registro_en_papelera(text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.registro_en_papelera(text, uuid) TO authenticated;

-- Sólo tablas operativas recuperables. Caja, movimientos financieros, stock_movimientos,
-- auditoría, usuarios, sucursales y tablas de facturación quedan fuera de la papelera.
DO $$
DECLARE
  v_tabla text;
  v_permitidas text[] := ARRAY[
    'clientes', 'vehiculos', 'ordenes_trabajo', 'trabajos_orden',
    'orden_items', 'presupuestos', 'presupuesto_items',
    'revisiones_mecanico', 'diagnosticos', 'recordatorios',
    'codigos_qr', 'certificados_garantia', 'evidencias_reparacion',
    'garantias_presets', 'reclamos_garantia', 'turnos',
    'historial_estados_orden', 'historial_estados_trabajo',
    'historial_reclamos_garantia', 'stock_productos'
  ];
BEGIN
  FOREACH v_tabla IN ARRAY v_permitidas LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = v_tabla AND column_name = 'taller_id'
    ) AND EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = v_tabla AND column_name = 'id'
        AND udt_name = 'uuid'
    ) THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', v_tabla);
      EXECUTE format('DROP TRIGGER IF EXISTS papelera_antes_delete ON public.%I', v_tabla);
      EXECUTE format(
        'CREATE TRIGGER papelera_antes_delete BEFORE DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.enviar_a_papelera_registro()',
        v_tabla
      );
      EXECUTE format('DROP POLICY IF EXISTS ocultar_registros_en_papelera ON public.%I', v_tabla);
      EXECUTE format(
        'CREATE POLICY ocultar_registros_en_papelera ON public.%I AS RESTRICTIVE FOR SELECT TO authenticated USING (NOT public.registro_en_papelera(%L, %I.id))',
        v_tabla, v_tabla, v_tabla
      );
    END IF;
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.restaurar_papelera_registro(_papelera_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item public.papelera_registros%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'No autenticado' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_item
  FROM public.papelera_registros
  WHERE id = _papelera_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  IF NOT (
    public.has_role(auth.uid(), v_item.sucursal_id, 'dueno'::public.rol_taller)
    OR public.es_propietario_empresa(v_item.empresa_id)
  ) THEN
    RAISE EXCEPTION 'No tenés permiso para restaurar elementos de esta sucursal'
      USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.papelera_registros WHERE id = _papelera_id;

  INSERT INTO public.auditoria_actividad (
    empresa_id, sucursal_id, sucursal_nombre, actor_user_id, actor_nombre,
    tabla, registro_id, accion, campos_modificados, datos_anteriores, datos_nuevos
  ) VALUES (
    v_item.empresa_id, v_item.sucursal_id, v_item.sucursal_nombre,
    auth.uid(),
    coalesce(
      (SELECT nullif(trim(p.nombre), '') FROM public.perfiles_usuarios p WHERE p.user_id = auth.uid()),
      (SELECT nullif(trim(u.raw_user_meta_data->>'full_name'), '') FROM auth.users u WHERE u.id = auth.uid()),
      'Usuario'
    ),
    v_item.tabla, v_item.registro_id, 'UPDATE', ARRAY['restaurado'],
    jsonb_build_object('en_papelera', true, 'eliminado_en', v_item.eliminado_en),
    jsonb_build_object('en_papelera', false, 'restaurado_en', now())
  );

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.restaurar_papelera_registro(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.restaurar_papelera_registro(uuid) TO authenticated;

COMMENT ON TABLE public.papelera_registros IS
  'Papelera reversible: las filas originales se conservan intactas y se ocultan mediante RLS. No hay borrado automático ni vaciado definitivo.';
