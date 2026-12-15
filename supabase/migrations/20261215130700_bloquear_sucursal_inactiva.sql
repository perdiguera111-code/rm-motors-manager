CREATE OR REPLACE FUNCTION public.seleccionar_sucursal(_taller_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path=public
AS $$
DECLARE v_empresa_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'No autenticado' USING ERRCODE='42501'; END IF;
  SELECT t.empresa_id INTO v_empresa_id
  FROM public.talleres t
  WHERE t.id=_taller_id AND coalesce(t.activa,true)
    AND (
      EXISTS (SELECT 1 FROM public.empresa_miembros em WHERE em.empresa_id=t.empresa_id AND em.user_id=auth.uid() AND em.rol='propietario')
      OR EXISTS (SELECT 1 FROM public.empresa_sucursal_accesos a WHERE a.empresa_id=t.empresa_id AND a.taller_id=t.id AND a.user_id=auth.uid())
    );
  IF v_empresa_id IS NULL THEN RAISE EXCEPTION 'No tenés permiso para acceder a esa sucursal o está archivada' USING ERRCODE='42501'; END IF;
  UPDATE public.perfiles_usuarios SET taller_activo_id=_taller_id WHERE user_id=auth.uid();
  IF NOT FOUND THEN RAISE EXCEPTION 'No se encontró el perfil del usuario'; END IF;
  RETURN _taller_id;
END;
$$;
