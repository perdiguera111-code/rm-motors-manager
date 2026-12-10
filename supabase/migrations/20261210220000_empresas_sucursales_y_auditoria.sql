-- Empresas con varias sucursales y auditoría inmutable de operaciones.
-- Aditiva: cada taller existente se convierte en una empresa con una sucursal inicial.
-- No modifica datos remotos; esta migración sólo se incorpora al repositorio.

CREATE TABLE IF NOT EXISTS public.empresas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre text NOT NULL CHECK (length(trim(nombre)) BETWEEN 2 AND 140),
  creado_por uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  creado_en timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.talleres
  ADD COLUMN IF NOT EXISTS empresa_id uuid REFERENCES public.empresas(id) ON DELETE RESTRICT;

-- Una empresa inicial por cada taller existente; no se agrupan ni mezclan datos previos.
WITH mapa AS MATERIALIZED (
  SELECT id AS taller_id, gen_random_uuid() AS empresa_id, nombre, creado_por
  FROM public.talleres
  WHERE empresa_id IS NULL
), insertadas AS (
  INSERT INTO public.empresas (id, nombre, creado_por)
  SELECT empresa_id, nombre, creado_por FROM mapa
  RETURNING id
)
UPDATE public.talleres t
SET empresa_id = m.empresa_id
FROM mapa m
JOIN insertadas i ON i.id = m.empresa_id
WHERE t.id = m.taller_id;

ALTER TABLE public.talleres
  ALTER COLUMN empresa_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS talleres_empresa_idx
  ON public.talleres(empresa_id, nombre);

CREATE TABLE IF NOT EXISTS public.empresa_miembros (
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  rol text NOT NULL CHECK (rol IN ('propietario','encargado','empleado')),
  creado_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (empresa_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.empresa_sucursal_accesos (
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  taller_id uuid NOT NULL REFERENCES public.talleres(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  puede_administrar boolean NOT NULL DEFAULT false,
  creado_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (taller_id, user_id),
  FOREIGN KEY (empresa_id, user_id)
    REFERENCES public.empresa_miembros(empresa_id, user_id) ON DELETE CASCADE
);

-- Cada usuario conserva su perfil original; sólo cambia la sucursal activa.
ALTER TABLE public.perfiles_usuarios
  ADD COLUMN IF NOT EXISTS taller_activo_id uuid REFERENCES public.talleres(id) ON DELETE RESTRICT;

UPDATE public.perfiles_usuarios
SET taller_activo_id = taller_id
WHERE taller_activo_id IS NULL;

ALTER TABLE public.perfiles_usuarios
  ALTER COLUMN taller_activo_id SET NOT NULL;

-- Alta inicial de miembros y permisos: cada usuario conserva acceso a su taller actual.
INSERT INTO public.empresa_miembros (empresa_id, user_id, rol)
SELECT t.empresa_id, ur.user_id,
       CASE WHEN bool_or(ur.role = 'dueno') THEN 'propietario' ELSE 'empleado' END
FROM public.user_roles ur
JOIN public.talleres t ON t.id = ur.taller_id
GROUP BY t.empresa_id, ur.user_id
ON CONFLICT (empresa_id, user_id) DO UPDATE
SET rol = CASE
  WHEN public.empresa_miembros.rol = 'propietario' OR EXCLUDED.rol = 'propietario'
    THEN 'propietario'
  ELSE public.empresa_miembros.rol
END;

INSERT INTO public.empresa_sucursal_accesos (empresa_id, taller_id, user_id, puede_administrar)
SELECT t.empresa_id, t.id, ur.user_id, bool_or(ur.role = 'dueno')
FROM public.user_roles ur
JOIN public.talleres t ON t.id = ur.taller_id
GROUP BY t.empresa_id, t.id, ur.user_id
ON CONFLICT (taller_id, user_id) DO NOTHING;

CREATE INDEX IF NOT EXISTS empresa_miembros_usuario_idx
  ON public.empresa_miembros(user_id, empresa_id);
CREATE INDEX IF NOT EXISTS empresa_accesos_usuario_idx
  ON public.empresa_sucursal_accesos(user_id, empresa_id, taller_id);

ALTER TABLE public.empresas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.empresa_miembros ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.empresa_sucursal_accesos ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.empresas, public.empresa_miembros, public.empresa_sucursal_accesos
  FROM anon, authenticated;
GRANT SELECT ON public.empresas, public.empresa_miembros, public.empresa_sucursal_accesos
  TO authenticated;
GRANT ALL ON public.empresas, public.empresa_miembros, public.empresa_sucursal_accesos
  TO service_role;

CREATE OR REPLACE FUNCTION public.es_miembro_empresa(_empresa_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.empresa_miembros em
    WHERE em.empresa_id = _empresa_id AND em.user_id = auth.uid()
  )
$$;

CREATE OR REPLACE FUNCTION public.es_propietario_empresa(_empresa_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.empresa_miembros em
    WHERE em.empresa_id = _empresa_id
      AND em.user_id = auth.uid()
      AND em.rol = 'propietario'
  )
$$;

REVOKE ALL ON FUNCTION public.es_miembro_empresa(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.es_propietario_empresa(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.es_miembro_empresa(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.es_propietario_empresa(uuid) TO authenticated;

CREATE POLICY "Miembros ven su empresa"
  ON public.empresas FOR SELECT TO authenticated
  USING (public.es_miembro_empresa(id));

CREATE POLICY "Miembros ven integrantes de su empresa"
  ON public.empresa_miembros FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.es_propietario_empresa(empresa_id)
  );

CREATE POLICY "Miembros ven sucursales autorizadas"
  ON public.empresa_sucursal_accesos FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.es_propietario_empresa(empresa_id)
  );

-- Sólo devuelve una sucursal si el usuario es propietario de la empresa
-- o tiene una asignación explícita a esa sucursal.
-- El perfil propio sigue visible al cambiar de sucursal; el taller original no se reescribe.
DROP POLICY IF EXISTS "Ver perfiles del taller" ON public.perfiles_usuarios;
CREATE POLICY "Ver perfiles del taller"
  ON public.perfiles_usuarios FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR taller_id = public.mi_taller_id());

DROP POLICY IF EXISTS "Editar mi perfil" ON public.perfiles_usuarios;
CREATE POLICY "Editar mi perfil"
  ON public.perfiles_usuarios FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.validar_sucursal_activa_perfil()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.taller_id IS DISTINCT FROM OLD.taller_id THEN
    RAISE EXCEPTION 'El taller de origen del perfil no se puede modificar';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.talleres t
    WHERE t.id = NEW.taller_activo_id
      AND (
        EXISTS (
          SELECT 1 FROM public.empresa_miembros em
          WHERE em.empresa_id = t.empresa_id
            AND em.user_id = NEW.user_id
            AND em.rol = 'propietario'
        )
        OR EXISTS (
          SELECT 1 FROM public.empresa_sucursal_accesos a
          WHERE a.empresa_id = t.empresa_id
            AND a.taller_id = t.id
            AND a.user_id = NEW.user_id
        )
      )
  ) THEN
    RAISE EXCEPTION 'El usuario no tiene acceso a la sucursal seleccionada'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS perfiles_usuarios_validar_sucursal_activa ON public.perfiles_usuarios;
CREATE TRIGGER perfiles_usuarios_validar_sucursal_activa
  BEFORE UPDATE OF taller_id, taller_activo_id ON public.perfiles_usuarios
  FOR EACH ROW EXECUTE FUNCTION public.validar_sucursal_activa_perfil();
REVOKE ALL ON FUNCTION public.validar_sucursal_activa_perfil() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.mi_taller_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.taller_activo_id
  FROM public.perfiles_usuarios p
  JOIN public.talleres t ON t.id = p.taller_activo_id
  WHERE p.user_id = auth.uid()
    AND (
      EXISTS (
        SELECT 1 FROM public.empresa_miembros em
        WHERE em.empresa_id = t.empresa_id
          AND em.user_id = auth.uid()
          AND em.rol = 'propietario'
      )
      OR EXISTS (
        SELECT 1 FROM public.empresa_sucursal_accesos a
        WHERE a.empresa_id = t.empresa_id
          AND a.taller_id = t.id
          AND a.user_id = auth.uid()
      )
    )
  LIMIT 1
$$;

CREATE OR REPLACE FUNCTION public.mis_sucursales()
RETURNS TABLE (
  taller_id uuid,
  nombre text,
  direccion text,
  telefono text,
  rol text,
  es_activa boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT t.id, t.nombre, t.direccion, t.telefono,
         CASE WHEN em.rol = 'propietario' THEN 'dueno'
              ELSE coalesce((
                SELECT ur.role::text FROM public.user_roles ur
                WHERE ur.user_id = auth.uid() AND ur.taller_id = t.id
                ORDER BY CASE ur.role WHEN 'dueno' THEN 0 ELSE 1 END
                LIMIT 1
              ), 'mecanico') END,
         t.id = p.taller_activo_id
  FROM public.perfiles_usuarios p
  JOIN public.talleres actual ON actual.id = p.taller_activo_id
  JOIN public.empresa_miembros em
    ON em.empresa_id = actual.empresa_id AND em.user_id = auth.uid()
  JOIN public.talleres t ON t.empresa_id = actual.empresa_id
  LEFT JOIN public.empresa_sucursal_accesos a
    ON a.empresa_id = t.empresa_id AND a.taller_id = t.id AND a.user_id = auth.uid()
  WHERE p.user_id = auth.uid()
    AND (
      em.rol = 'propietario'
      OR a.user_id = auth.uid()
    )
  ORDER BY t.nombre, t.id
$$;

CREATE OR REPLACE FUNCTION public.seleccionar_sucursal(_taller_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_empresa_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'No autenticado' USING ERRCODE = '42501';
  END IF;

  SELECT t.empresa_id INTO v_empresa_id
  FROM public.talleres t
  WHERE t.id = _taller_id
    AND (
      EXISTS (
        SELECT 1 FROM public.empresa_miembros em
        WHERE em.empresa_id = t.empresa_id
          AND em.user_id = auth.uid()
          AND em.rol = 'propietario'
      )
      OR EXISTS (
        SELECT 1 FROM public.empresa_sucursal_accesos a
        WHERE a.empresa_id = t.empresa_id
          AND a.taller_id = t.id
          AND a.user_id = auth.uid()
      )
    );

  IF v_empresa_id IS NULL THEN
    RAISE EXCEPTION 'No tenés permiso para acceder a esa sucursal' USING ERRCODE = '42501';
  END IF;

  UPDATE public.perfiles_usuarios
  SET taller_activo_id = _taller_id
  WHERE user_id = auth.uid();

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No se encontró el perfil del usuario';
  END IF;

  RETURN _taller_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.crear_sucursal(
  _nombre text,
  _direccion text DEFAULT NULL,
  _telefono text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_empresa_id uuid;
  v_taller_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'No autenticado' USING ERRCODE = '42501';
  END IF;
  IF coalesce(length(trim(_nombre)), 0) NOT BETWEEN 2 AND 140 THEN
    RAISE EXCEPTION 'El nombre de la sucursal debe tener entre 2 y 140 caracteres';
  END IF;

  SELECT t.empresa_id INTO v_empresa_id
  FROM public.perfiles_usuarios p
  JOIN public.talleres t ON t.id = p.taller_activo_id
  JOIN public.empresa_miembros em ON em.empresa_id = t.empresa_id
  WHERE p.user_id = auth.uid() AND em.user_id = auth.uid()
    AND em.rol = 'propietario'
  LIMIT 1;

  IF v_empresa_id IS NULL THEN
    RAISE EXCEPTION 'Sólo el propietario de la empresa puede crear sucursales' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.talleres (nombre, telefono, direccion, logo_url, creado_por, empresa_id)
  VALUES (trim(_nombre), nullif(trim(_telefono), ''), nullif(trim(_direccion), ''), NULL, auth.uid(), v_empresa_id)
  RETURNING id INTO v_taller_id;

  -- Todos los propietarios de la empresa administran todas sus sucursales.
  INSERT INTO public.user_roles (user_id, taller_id, role)
  SELECT em.user_id, v_taller_id, 'dueno'::public.rol_taller
  FROM public.empresa_miembros em
  WHERE em.empresa_id = v_empresa_id AND em.rol = 'propietario'
  ON CONFLICT (user_id, taller_id, role) DO NOTHING;

  INSERT INTO public.empresa_sucursal_accesos (empresa_id, taller_id, user_id, puede_administrar)
  SELECT v_empresa_id, v_taller_id, em.user_id, true
  FROM public.empresa_miembros em
  WHERE em.empresa_id = v_empresa_id AND em.rol = 'propietario'
  ON CONFLICT (taller_id, user_id) DO NOTHING;

  UPDATE public.perfiles_usuarios
  SET taller_activo_id = v_taller_id
  WHERE user_id = auth.uid();

  RETURN v_taller_id;
END;
$$;

REVOKE ALL ON FUNCTION public.seleccionar_sucursal(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.seleccionar_sucursal(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.crear_sucursal(text,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crear_sucursal(text,text,text) TO authenticated;
REVOKE ALL ON FUNCTION public.mis_sucursales() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mis_sucursales() TO authenticated;

COMMENT ON TABLE public.empresas IS
  'Cuenta empresarial que agrupa sucursales. Cada taller conserva su propio taller_id y sus datos.';
COMMENT ON TABLE public.empresa_sucursal_accesos IS
  'Permisos explícitos por usuario y sucursal. Los propietarios tienen acceso global a todas las sucursales de su empresa.';

-- Registro de auditoría: no se permite insertar, modificar ni borrar desde clientes.
CREATE TABLE IF NOT EXISTS public.auditoria_actividad (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  empresa_id uuid,
  sucursal_id uuid,
  sucursal_nombre text NOT NULL,
  actor_user_id uuid,
  actor_nombre text NOT NULL,
  tabla text NOT NULL,
  registro_id uuid,
  accion text NOT NULL CHECK (accion IN ('INSERT','UPDATE','DELETE')),
  campos_modificados text[] NOT NULL DEFAULT '{}',
  datos_anteriores jsonb,
  datos_nuevos jsonb,
  ocurrido_en timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS auditoria_empresa_fecha_idx
  ON public.auditoria_actividad(empresa_id, ocurrido_en DESC);
CREATE INDEX IF NOT EXISTS auditoria_sucursal_fecha_idx
  ON public.auditoria_actividad(sucursal_id, ocurrido_en DESC);
CREATE INDEX IF NOT EXISTS auditoria_actor_fecha_idx
  ON public.auditoria_actividad(actor_user_id, ocurrido_en DESC);

ALTER TABLE public.auditoria_actividad ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.auditoria_actividad FROM anon, authenticated;
GRANT SELECT ON public.auditoria_actividad TO authenticated;
GRANT ALL ON public.auditoria_actividad TO service_role;

CREATE POLICY "Dueños consultan auditoría de sus sucursales"
  ON public.auditoria_actividad FOR SELECT TO authenticated
  USING (
    sucursal_id IS NOT NULL
    AND (
      public.has_role(auth.uid(), sucursal_id, 'dueno'::public.rol_taller)
      OR public.es_propietario_empresa(empresa_id)
    )
  );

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
    v_antes := v_fila - ARRAY['dni_cuit','telefono','email','direccion','qr_token','token_hash','fotos','logo_url'];
  ELSE
    v_fila := to_jsonb(NEW);
    v_despues := v_fila - ARRAY['dni_cuit','telefono','email','direccion','qr_token','token_hash','fotos','logo_url'];
    IF TG_OP = 'UPDATE' THEN
      v_antes := to_jsonb(OLD) - ARRAY['dni_cuit','telefono','email','direccion','qr_token','token_hash','fotos','logo_url'];
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'talleres' THEN
    v_sucursal_id := nullif(v_fila->>'id', '')::uuid;
  ELSE
    v_sucursal_id := nullif(v_fila->>'taller_id', '')::uuid;
  END IF;
  IF v_sucursal_id IS NULL THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
  END IF;

  v_registro_id := CASE
    WHEN coalesce(v_fila->>'id', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      THEN (v_fila->>'id')::uuid
    ELSE NULL
  END;
  v_empresa_id := nullif(v_fila->>'empresa_id', '')::uuid;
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
  FROM jsonb_object_keys(v_antes || v_despues) AS keys(k)
  WHERE v_antes -> k IS DISTINCT FROM v_despues -> k;

  IF TG_OP = 'INSERT' THEN
    SELECT coalesce(array_agg(k ORDER BY k), ARRAY[]::text[])
      INTO v_campos
    FROM jsonb_object_keys(v_despues) AS keys(k);
  ELSIF TG_OP = 'DELETE' THEN
    SELECT coalesce(array_agg(k ORDER BY k), ARRAY[]::text[])
      INTO v_campos
    FROM jsonb_object_keys(v_antes) AS keys(k);
  END IF;

  INSERT INTO public.auditoria_actividad (
    empresa_id, sucursal_id, sucursal_nombre,
    actor_user_id, actor_nombre, tabla, registro_id, accion,
    campos_modificados, datos_anteriores, datos_nuevos
  ) VALUES (
    v_empresa_id, v_sucursal_id, v_sucursal_nombre,
    v_actor, v_actor_nombre, TG_TABLE_NAME, v_registro_id, TG_OP,
    v_campos, CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE v_antes END,
    CASE WHEN TG_OP = 'DELETE' THEN NULL ELSE v_despues END
  );

  IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.registrar_auditoria_taller() FROM PUBLIC, anon, authenticated;

-- Cualquier modificación de una tabla operativa con taller_id queda registrada
-- automáticamente. No se audita la propia tabla de auditoría.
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

DROP TRIGGER IF EXISTS auditoria_automatica_taller ON public.talleres;
CREATE TRIGGER auditoria_automatica_taller
AFTER INSERT OR UPDATE OR DELETE ON public.talleres
FOR EACH ROW EXECUTE FUNCTION public.registrar_auditoria_taller();

COMMENT ON TABLE public.auditoria_actividad IS
  'Historial de auditoría append-only de operaciones de sucursales. Los valores personales y tokens sensibles se omiten de las instantáneas.';


-- Alta de nuevos clientes: una empresa y su primera sucursal se crean juntas.
-- Mantiene la firma RPC existente para no romper el formulario de registro.
CREATE OR REPLACE FUNCTION public.crear_taller(
  _nombre text,
  _telefono text,
  _direccion text,
  _logo_url text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _empresa_id uuid;
  _taller_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'No autenticado';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.perfiles_usuarios WHERE user_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'El usuario ya tiene una empresa o sucursal asignada';
  END IF;
  IF coalesce(trim(_nombre), '') = '' THEN
    RAISE EXCEPTION 'El nombre es obligatorio';
  END IF;

  INSERT INTO public.empresas (nombre, creado_por)
  VALUES (trim(_nombre), auth.uid())
  RETURNING id INTO _empresa_id;

  INSERT INTO public.talleres (nombre, telefono, direccion, logo_url, creado_por, empresa_id)
  VALUES (trim(_nombre), _telefono, _direccion, _logo_url, auth.uid(), _empresa_id)
  RETURNING id INTO _taller_id;

  INSERT INTO public.perfiles_usuarios (user_id, taller_id, taller_activo_id)
  VALUES (auth.uid(), _taller_id, _taller_id);

  INSERT INTO public.user_roles (user_id, taller_id, role)
  VALUES (auth.uid(), _taller_id, 'dueno');

  INSERT INTO public.empresa_miembros (empresa_id, user_id, rol)
  VALUES (_empresa_id, auth.uid(), 'propietario');

  INSERT INTO public.empresa_sucursal_accesos (empresa_id, taller_id, user_id, puede_administrar)
  VALUES (_empresa_id, _taller_id, auth.uid(), true);

  RETURN _taller_id;
END;
$$;

REVOKE ALL ON FUNCTION public.crear_taller(text,text,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crear_taller(text,text,text,text) TO authenticated;

      THEN (v_fila->>'id')::uuid
    ELSE NULL
  END;
  v_empresa_id := nullif(v_fila->>'empresa_id', '')::uuid;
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
  FROM jsonb_object_keys(v_antes || v_despues) AS keys(k)
  WHERE v_antes -> k IS DISTINCT FROM v_despues -> k;

  IF TG_OP = 'INSERT' THEN
    SELECT coalesce(array_agg(k ORDER BY k), ARRAY[]::text[])
      INTO v_campos
    FROM jsonb_object_keys(v_despues) AS keys(k);
  ELSIF TG_OP = 'DELETE' THEN
    SELECT coalesce(array_agg(k ORDER BY k), ARRAY[]::text[])
      INTO v_campos
    FROM jsonb_object_keys(v_antes) AS keys(k);
  END IF;

  INSERT INTO public.auditoria_actividad (
    empresa_id, sucursal_id, sucursal_nombre,
    actor_user_id, actor_nombre, tabla, registro_id, accion,
    campos_modificados, datos_anteriores, datos_nuevos
  ) VALUES (
    v_empresa_id, v_sucursal_id, v_sucursal_nombre,
    v_actor, v_actor_nombre, TG_TABLE_NAME, v_registro_id, TG_OP,
    v_campos, CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE v_antes END,
    CASE WHEN TG_OP = 'DELETE' THEN NULL ELSE v_despues END
  );

  IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.registrar_auditoria_taller() FROM PUBLIC, anon, authenticated;

-- Cualquier modificación de una tabla operativa con taller_id queda registrada
-- automáticamente. No se audita la propia tabla de auditoría.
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

DROP TRIGGER IF EXISTS auditoria_automatica_taller ON public.talleres;
CREATE TRIGGER auditoria_automatica_taller
AFTER INSERT OR UPDATE OR DELETE ON public.talleres
FOR EACH ROW EXECUTE FUNCTION public.registrar_auditoria_taller();

COMMENT ON TABLE public.auditoria_actividad IS
  'Historial de auditoría append-only de operaciones de sucursales. Los valores personales y tokens sensibles se omiten de las instantáneas.';


-- Alta de nuevos clientes: una empresa y su primera sucursal se crean juntas.
-- Mantiene la firma RPC existente para no romper el formulario de registro.
CREATE OR REPLACE FUNCTION public.crear_taller(
  _nombre text,
  _telefono text,
  _direccion text,
  _logo_url text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _empresa_id uuid;
  _taller_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'No autenticado';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.perfiles_usuarios WHERE user_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'El usuario ya tiene una empresa o sucursal asignada';
  END IF;
  IF coalesce(trim(_nombre), '') = '' THEN
    RAISE EXCEPTION 'El nombre es obligatorio';
  END IF;

  INSERT INTO public.empresas (nombre, creado_por)
  VALUES (trim(_nombre), auth.uid())
  RETURNING id INTO _empresa_id;

  INSERT INTO public.talleres (nombre, telefono, direccion, logo_url, creado_por, empresa_id)
  VALUES (trim(_nombre), _telefono, _direccion, _logo_url, auth.uid(), _empresa_id)
  RETURNING id INTO _taller_id;

  INSERT INTO public.perfiles_usuarios (user_id, taller_id, taller_activo_id)
  VALUES (auth.uid(), _taller_id, _taller_id);

  INSERT INTO public.user_roles (user_id, taller_id, role)
  VALUES (auth.uid(), _taller_id, 'dueno');

  INSERT INTO public.empresa_miembros (empresa_id, user_id, rol)
  VALUES (_empresa_id, auth.uid(), 'propietario');

  INSERT INTO public.empresa_sucursal_accesos (empresa_id, taller_id, user_id, puede_administrar)
  VALUES (_empresa_id, _taller_id, auth.uid(), true);

  RETURN _taller_id;
END;
$$;

REVOKE ALL ON FUNCTION public.crear_taller(text,text,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crear_taller(text,text,text,text) TO authenticated;
