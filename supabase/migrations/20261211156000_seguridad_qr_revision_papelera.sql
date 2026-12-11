-- Mantiene las garantías emitidas inmutables, revoca enlaces de revisión
-- y desvincula un QR del vehículo cuando se envía el código a la papelera.
DROP TRIGGER IF EXISTS papelera_antes_delete ON public.certificados_garantia;
DROP POLICY IF EXISTS ocultar_registros_en_papelera ON public.certificados_garantia;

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

  IF TG_TABLE_NAME = 'codigos_qr' THEN
    -- El QR queda desactivado y deja de servir para abrir el historial del vehículo.
    UPDATE public.vehiculos
    SET qr_token = NULL
    WHERE taller_id = v_sucursal_id
      AND (
        id = nullif(v_datos->>'vehiculo_id', '')::uuid
        OR qr_token = v_datos->>'codigo'
      );

    UPDATE public.codigos_qr
    SET estado = 'desactivado', vehiculo_id = NULL
    WHERE id = v_registro_id AND taller_id = v_sucursal_id;
  ELSIF TG_TABLE_NAME = 'revisiones_mecanico' THEN
    -- Un enlace pendiente enviado a la papelera se revoca inmediatamente.
    UPDATE public.revisiones_mecanico
    SET estado = 'revocada', revocada_en = now()
    WHERE id = v_registro_id AND taller_id = v_sucursal_id AND estado = 'pendiente';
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

  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.enviar_a_papelera_registro() FROM PUBLIC, anon, authenticated;
