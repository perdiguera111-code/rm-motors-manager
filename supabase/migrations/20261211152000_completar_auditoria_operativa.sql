-- Completa la auditoría para las tablas creadas después de la migración inicial
-- y registra los cambios de sucursal activa desde la sucursal de origen.
CREATE OR REPLACE FUNCTION public.registrar_auditoria_taller()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_fila jsonb;
  v_antes jsonb := '{}'::jsonb;
  v_despues jsonb := '{}'::jsonb;
  v_antes_raw jsonb := '{}'::jsonb;
  v_despues_raw jsonb := '{}'::jsonb;
  v_sucursal_id uuid;
  v_empresa_id uuid;
  v_sucursal_nombre text;
  v_actor_nombre text;
  v_actor uuid := auth.uid();
  v_registro_id uuid;
  v_campos text[];
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_fila := to_jsonb(OLD);
    v_antes_raw := v_fila;
    v_antes := v_fila - ARRAY['dni_cuit','telefono','email','direccion','qr_token','token_hash','fotos','logo_url'];
  ELSE
    v_fila := to_jsonb(NEW);
    v_despues_raw := v_fila;
    v_despues := v_fila - ARRAY['dni_cuit','telefono','email','direccion','qr_token','token_hash','fotos','logo_url'];
    IF TG_OP = 'UPDATE' THEN
      v_antes_raw := to_jsonb(OLD);
      v_antes := v_antes_raw - ARRAY['dni_cuit','telefono','email','direccion','qr_token','token_hash','fotos','logo_url'];
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'talleres' THEN
    v_sucursal_id := nullif(v_fila->>'id', '')::uuid;
  ELSIF TG_TABLE_NAME = 'perfiles_usuarios' THEN
    -- Al cambiar de sucursal, el evento queda atribuido a la sucursal de origen.
    IF TG_OP = 'UPDATE' THEN
      v_sucursal_id := nullif(v_antes_raw->>'taller_activo_id', '')::uuid;
    ELSE
      v_sucursal_id := nullif(v_fila->>'taller_activo_id', '')::uuid;
    END IF;
    v_sucursal_id := coalesce(v_sucursal_id, nullif(v_fila->>'taller_id', '')::uuid);
  ELSIF TG_TABLE_NAME = 'empresa_miembros' THEN
    v_empresa_id := nullif(v_fila->>'empresa_id', '')::uuid;
    SELECT p.taller_activo_id INTO v_sucursal_id
    FROM public.perfiles_usuarios p WHERE p.user_id = v_actor;
  ELSE
    v_sucursal_id := nullif(v_fila->>'taller_id', '')::uuid;
  END IF;

  IF v_sucursal_id IS NULL THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
  END IF;

  v_registro_id := CASE
    WHEN coalesce(v_fila->>'id', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}
  v_empresa_id := coalesce(v_empresa_id, nullif(v_fila->>'empresa_id', '')::uuid);
  SELECT t.nombre, coalesce(v_empresa_id, t.empresa_id)
    INTO v_sucursal_nombre, v_empresa_id
  FROM public.talleres t
  WHERE t.id = v_sucursal_id;
  v_sucursal_nombre := coalesce(v_sucursal_nombre, v_fila->>'nombre', 'Sucursal eliminada');

  SELECT coalesce(
    (SELECT nullif(trim(p.nombre), '') FROM public.perfiles_usuarios p WHERE p.user_id = v_actor),
    (SELECT nullif(trim(u.raw_user_meta_data->>'full_name'), '') FROM auth.users u WHERE u.id = v_actor),
    CASE WHEN v_actor IS NULL THEN 'Sistema' ELSE 'Usuario' END
  ) INTO v_actor_nombre;

  SELECT coalesce(array_agg(k ORDER BY k), ARRAY[]::text[])
    INTO v_campos
  FROM jsonb_object_keys(v_antes_raw || v_despues_raw) AS keys(k)
  WHERE v_antes_raw -> k IS DISTINCT FROM v_despues_raw -> k;

  IF TG_OP = 'INSERT' THEN
    SELECT coalesce(array_agg(k ORDER BY k), ARRAY[]::text[])
      INTO v_campos
    FROM jsonb_object_keys(v_despues_raw) AS keys(k);
  ELSIF TG_OP = 'DELETE' THEN
    SELECT coalesce(array_agg(k ORDER BY k), ARRAY[]::text[])
      INTO v_campos
    FROM jsonb_object_keys(v_antes_raw) AS keys(k);
  END IF;

  INSERT INTO public.auditoria_actividad (
    empresa_id, sucursal_id, sucursal_nombre,
    actor_user_id, actor_nombre, tabla, registro_id, accion,
    campos_modificados, datos_anteriores, datos_nuevos
  ) VALUES (
    v_empresa_id, v_sucursal_id, v_sucursal_nombre,
    v_actor, coalesce(v_actor_nombre, 'Usuario'), TG_TABLE_NAME, v_registro_id, TG_OP,
    v_campos, CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE v_antes END,
    CASE WHEN TG_OP = 'DELETE' THEN NULL ELSE v_despues END
  );

  IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.registrar_auditoria_taller() FROM PUBLIC, anon, authenticated;

DO $$
DECLARE
  v_tabla text;
BEGIN
  FOR v_tabla IN
    SELECT DISTINCT c.table_name
    FROM information_schema.columns c
    WHERE c.table_schema = 'public'
      AND c.column_name = 'taller_id'
      AND c.table_name <> 'auditoria_actividad'
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS auditoria_automatica_taller ON public.%I', v_tabla);
    EXECUTE format(
      'CREATE TRIGGER auditoria_automatica_taller AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.registrar_auditoria_taller()',
      v_tabla
    );
  END LOOP;
END;
$$;

DROP TRIGGER IF EXISTS auditoria_automatica_empresa_miembros ON public.empresa_miembros;
CREATE TRIGGER auditoria_automatica_empresa_miembros
AFTER INSERT OR UPDATE OR DELETE ON public.empresa_miembros
FOR EACH ROW EXECUTE FUNCTION public.registrar_auditoria_taller();

      THEN (v_fila->>'id')::uuid
    WHEN coalesce(v_fila->>'user_id', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}
  v_empresa_id := coalesce(v_empresa_id, nullif(v_fila->>'empresa_id', '')::uuid);
  SELECT t.nombre, coalesce(v_empresa_id, t.empresa_id)
    INTO v_sucursal_nombre, v_empresa_id
  FROM public.talleres t
  WHERE t.id = v_sucursal_id;
  v_sucursal_nombre := coalesce(v_sucursal_nombre, v_fila->>'nombre', 'Sucursal eliminada');

  SELECT coalesce(
    (SELECT nullif(trim(p.nombre), '') FROM public.perfiles_usuarios p WHERE p.user_id = v_actor),
    (SELECT nullif(trim(u.raw_user_meta_data->>'full_name'), '') FROM auth.users u WHERE u.id = v_actor),
    CASE WHEN v_actor IS NULL THEN 'Sistema' ELSE 'Usuario' END
  ) INTO v_actor_nombre;

  SELECT coalesce(array_agg(k ORDER BY k), ARRAY[]::text[])
    INTO v_campos
  FROM jsonb_object_keys(v_antes_raw || v_despues_raw) AS keys(k)
  WHERE v_antes_raw -> k IS DISTINCT FROM v_despues_raw -> k;

  IF TG_OP = 'INSERT' THEN
    SELECT coalesce(array_agg(k ORDER BY k), ARRAY[]::text[])
      INTO v_campos
    FROM jsonb_object_keys(v_despues_raw) AS keys(k);
  ELSIF TG_OP = 'DELETE' THEN
    SELECT coalesce(array_agg(k ORDER BY k), ARRAY[]::text[])
      INTO v_campos
    FROM jsonb_object_keys(v_antes_raw) AS keys(k);
  END IF;

  INSERT INTO public.auditoria_actividad (
    empresa_id, sucursal_id, sucursal_nombre,
    actor_user_id, actor_nombre, tabla, registro_id, accion,
    campos_modificados, datos_anteriores, datos_nuevos
  ) VALUES (
    v_empresa_id, v_sucursal_id, v_sucursal_nombre,
    v_actor, coalesce(v_actor_nombre, 'Usuario'), TG_TABLE_NAME, v_registro_id, TG_OP,
    v_campos, CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE v_antes END,
    CASE WHEN TG_OP = 'DELETE' THEN NULL ELSE v_despues END
  );

  IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.registrar_auditoria_taller() FROM PUBLIC, anon, authenticated;

DO $$
DECLARE
  v_tabla text;
BEGIN
  FOR v_tabla IN
    SELECT DISTINCT c.table_name
    FROM information_schema.columns c
    WHERE c.table_schema = 'public'
      AND c.column_name = 'taller_id'
      AND c.table_name <> 'auditoria_actividad'
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS auditoria_automatica_taller ON public.%I', v_tabla);
    EXECUTE format(
      'CREATE TRIGGER auditoria_automatica_taller AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.registrar_auditoria_taller()',
      v_tabla
    );
  END LOOP;
END;
$$;

DROP TRIGGER IF EXISTS auditoria_automatica_empresa_miembros ON public.empresa_miembros;
CREATE TRIGGER auditoria_automatica_empresa_miembros
AFTER INSERT OR UPDATE OR DELETE ON public.empresa_miembros
FOR EACH ROW EXECUTE FUNCTION public.registrar_auditoria_taller();

      THEN (v_fila->>'user_id')::uuid
    ELSE NULL
  END;
  v_empresa_id := coalesce(v_empresa_id, nullif(v_fila->>'empresa_id', '')::uuid);
  SELECT t.nombre, coalesce(v_empresa_id, t.empresa_id)
    INTO v_sucursal_nombre, v_empresa_id
  FROM public.talleres t
  WHERE t.id = v_sucursal_id;
  v_sucursal_nombre := coalesce(v_sucursal_nombre, v_fila->>'nombre', 'Sucursal eliminada');

  SELECT coalesce(
    (SELECT nullif(trim(p.nombre), '') FROM public.perfiles_usuarios p WHERE p.user_id = v_actor),
    (SELECT nullif(trim(u.raw_user_meta_data->>'full_name'), '') FROM auth.users u WHERE u.id = v_actor),
    CASE WHEN v_actor IS NULL THEN 'Sistema' ELSE 'Usuario' END
  ) INTO v_actor_nombre;

  SELECT coalesce(array_agg(k ORDER BY k), ARRAY[]::text[])
    INTO v_campos
  FROM jsonb_object_keys(v_antes_raw || v_despues_raw) AS keys(k)
  WHERE v_antes_raw -> k IS DISTINCT FROM v_despues_raw -> k;

  IF TG_OP = 'INSERT' THEN
    SELECT coalesce(array_agg(k ORDER BY k), ARRAY[]::text[])
      INTO v_campos
    FROM jsonb_object_keys(v_despues_raw) AS keys(k);
  ELSIF TG_OP = 'DELETE' THEN
    SELECT coalesce(array_agg(k ORDER BY k), ARRAY[]::text[])
      INTO v_campos
    FROM jsonb_object_keys(v_antes_raw) AS keys(k);
  END IF;

  INSERT INTO public.auditoria_actividad (
    empresa_id, sucursal_id, sucursal_nombre,
    actor_user_id, actor_nombre, tabla, registro_id, accion,
    campos_modificados, datos_anteriores, datos_nuevos
  ) VALUES (
    v_empresa_id, v_sucursal_id, v_sucursal_nombre,
    v_actor, coalesce(v_actor_nombre, 'Usuario'), TG_TABLE_NAME, v_registro_id, TG_OP,
    v_campos, CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE v_antes END,
    CASE WHEN TG_OP = 'DELETE' THEN NULL ELSE v_despues END
  );

  IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.registrar_auditoria_taller() FROM PUBLIC, anon, authenticated;

DO $$
DECLARE
  v_tabla text;
BEGIN
  FOR v_tabla IN
    SELECT DISTINCT c.table_name
    FROM information_schema.columns c
    WHERE c.table_schema = 'public'
      AND c.column_name = 'taller_id'
      AND c.table_name <> 'auditoria_actividad'
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS auditoria_automatica_taller ON public.%I', v_tabla);
    EXECUTE format(
      'CREATE TRIGGER auditoria_automatica_taller AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.registrar_auditoria_taller()',
      v_tabla
    );
  END LOOP;
END;
$$;

DROP TRIGGER IF EXISTS auditoria_automatica_empresa_miembros ON public.empresa_miembros;
CREATE TRIGGER auditoria_automatica_empresa_miembros
AFTER INSERT OR UPDATE OR DELETE ON public.empresa_miembros
FOR EACH ROW EXECUTE FUNCTION public.registrar_auditoria_taller();
