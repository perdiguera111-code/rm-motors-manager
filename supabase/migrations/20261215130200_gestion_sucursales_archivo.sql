-- Gestión de sucursales: desactivar, archivar y eliminar sólo cuando no existan referencias.
ALTER TABLE public.talleres
  ADD COLUMN IF NOT EXISTS activa boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS archivado_en timestamptz;

CREATE OR REPLACE FUNCTION public.mis_sucursales()
RETURNS TABLE (taller_id uuid, nombre text, direccion text, telefono text, rol text, es_activa boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT t.id, t.nombre, t.direccion, t.telefono,
    CASE WHEN em.rol = 'propietario' THEN 'dueno'
      ELSE coalesce((SELECT ur.role::text FROM public.user_roles ur
        WHERE ur.user_id = auth.uid() AND ur.taller_id = t.id
        ORDER BY CASE ur.role WHEN 'dueno' THEN 0 ELSE 1 END LIMIT 1), 'mecanico') END,
    t.id = p.taller_activo_id
  FROM public.perfiles_usuarios p
  JOIN public.talleres actual ON actual.id = p.taller_activo_id
  JOIN public.empresa_miembros em ON em.empresa_id = actual.empresa_id AND em.user_id = auth.uid()
  JOIN public.talleres t ON t.empresa_id = actual.empresa_id
  LEFT JOIN public.empresa_sucursal_accesos a
    ON a.empresa_id = t.empresa_id AND a.taller_id = t.id AND a.user_id = auth.uid()
  WHERE p.user_id = auth.uid() AND coalesce(t.activa, true)
    AND (em.rol = 'propietario' OR a.user_id = auth.uid())
  ORDER BY t.nombre, t.id
$$;

CREATE OR REPLACE FUNCTION public.listar_sucursales_empresa()
RETURNS TABLE (taller_id uuid, nombre text, direccion text, telefono text, activa boolean, archivado_en timestamptz, es_actual boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_empresa uuid;
BEGIN
  SELECT t.empresa_id INTO v_empresa
  FROM public.perfiles_usuarios p
  JOIN public.talleres t ON t.id = p.taller_activo_id
  JOIN public.empresa_miembros em ON em.empresa_id = t.empresa_id
  WHERE p.user_id = auth.uid() AND em.user_id = auth.uid() AND em.rol = 'propietario'
  LIMIT 1;
  IF v_empresa IS NULL THEN RAISE EXCEPTION 'Sólo el propietario puede administrar sucursales' USING ERRCODE='42501'; END IF;
  RETURN QUERY SELECT t.id,t.nombre,t.direccion,t.telefono,coalesce(t.activa,true),t.archivado_en,
    t.id=(SELECT p.taller_activo_id FROM public.perfiles_usuarios p WHERE p.user_id=auth.uid())
  FROM public.talleres t WHERE t.empresa_id=v_empresa ORDER BY coalesce(t.activa,true) DESC,t.nombre,t.id;
END;
$$;

CREATE OR REPLACE FUNCTION public.desactivar_sucursal(_taller_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.talleres t JOIN public.empresa_miembros em ON em.empresa_id=t.empresa_id
    WHERE t.id=_taller_id AND em.user_id=auth.uid() AND em.rol='propietario'
  ) THEN RAISE EXCEPTION 'No tenés permiso para administrar esta sucursal' USING ERRCODE='42501'; END IF;
  IF EXISTS (SELECT 1 FROM public.perfiles_usuarios WHERE user_id=auth.uid() AND taller_activo_id=_taller_id)
  THEN RAISE EXCEPTION 'Primero cambiá a otra sucursal para desactivar esta'; END IF;
  UPDATE public.talleres SET activa=false,archivado_en=NULL WHERE id=_taller_id;
  RETURN FOUND;
END;
$$;

CREATE OR REPLACE FUNCTION public.archivar_sucursal(_taller_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.talleres t JOIN public.empresa_miembros em ON em.empresa_id=t.empresa_id
    WHERE t.id=_taller_id AND em.user_id=auth.uid() AND em.rol='propietario'
  ) THEN RAISE EXCEPTION 'No tenés permiso para administrar esta sucursal' USING ERRCODE='42501'; END IF;
  IF EXISTS (SELECT 1 FROM public.perfiles_usuarios WHERE user_id=auth.uid() AND taller_activo_id=_taller_id)
  THEN RAISE EXCEPTION 'Primero cambiá a otra sucursal para archivar esta'; END IF;
  UPDATE public.talleres SET activa=false,archivado_en=now() WHERE id=_taller_id;
  RETURN FOUND;
END;
$$;

CREATE OR REPLACE FUNCTION public.reactivar_sucursal(_taller_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.talleres t JOIN public.empresa_miembros em ON em.empresa_id=t.empresa_id
    WHERE t.id=_taller_id AND em.user_id=auth.uid() AND em.rol='propietario'
  ) THEN RAISE EXCEPTION 'No tenés permiso para administrar esta sucursal' USING ERRCODE='42501'; END IF;
  UPDATE public.talleres SET activa=true,archivado_en=NULL WHERE id=_taller_id;
  RETURN FOUND;
END;
$$;

CREATE OR REPLACE FUNCTION public.eliminar_sucursal_definitivamente(_taller_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public
AS $$
DECLARE
  v_child record;
  v_existe boolean;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.talleres t JOIN public.empresa_miembros em ON em.empresa_id=t.empresa_id
    WHERE t.id=_taller_id AND em.user_id=auth.uid() AND em.rol='propietario'
  ) THEN RAISE EXCEPTION 'No tenés permiso para administrar esta sucursal' USING ERRCODE='42501'; END IF;
  IF EXISTS (SELECT 1 FROM public.perfiles_usuarios WHERE taller_activo_id=_taller_id)
  THEN RAISE EXCEPTION 'Hay usuarios que todavía tienen esta sucursal seleccionada'; END IF;
  IF EXISTS (SELECT 1 FROM public.talleres WHERE id=_taller_id AND coalesce(activa,true))
  THEN RAISE EXCEPTION 'Desactivá o archivá la sucursal antes de eliminarla definitivamente'; END IF;

  -- Revisar todas las claves foráneas hacia talleres. No se borra ningún dato histórico.
  FOR v_child IN
    SELECT c.conrelid::regclass AS tabla_hija, a.attname AS columna
    FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=c.conkey[1]
    WHERE c.contype='f' AND c.confrelid='public.talleres'::regclass
      AND c.conrelid NOT IN ('public.empresa_sucursal_accesos'::regclass,'public.user_roles'::regclass)
  LOOP
    EXECUTE format('SELECT EXISTS (SELECT 1 FROM %s WHERE %I = $1)',v_child.tabla_hija,v_child.columna)
      INTO v_existe USING _taller_id;
    IF v_existe THEN
      RAISE EXCEPTION 'No se puede eliminar definitivamente: hay datos históricos vinculados en %',v_child.tabla_hija;
    END IF;
  END LOOP;

  DELETE FROM public.empresa_sucursal_accesos WHERE taller_id=_taller_id;
  DELETE FROM public.user_roles WHERE taller_id=_taller_id;
  DELETE FROM public.talleres WHERE id=_taller_id;
  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.listar_sucursales_empresa() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.listar_sucursales_empresa() TO authenticated;
REVOKE ALL ON FUNCTION public.desactivar_sucursal(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.desactivar_sucursal(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.archivar_sucursal(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.archivar_sucursal(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.reactivar_sucursal(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.reactivar_sucursal(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.eliminar_sucursal_definitivamente(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.eliminar_sucursal_definitivamente(uuid) TO authenticated;
