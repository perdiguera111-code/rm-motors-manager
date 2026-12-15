CREATE OR REPLACE FUNCTION public.desactivar_sucursal(_taller_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.talleres t JOIN public.empresa_miembros em ON em.empresa_id=t.empresa_id
    WHERE t.id=_taller_id AND em.user_id=auth.uid() AND em.rol='propietario'
  ) THEN RAISE EXCEPTION 'No tenés permiso para administrar esta sucursal' USING ERRCODE='42501'; END IF;
  IF EXISTS (SELECT 1 FROM public.perfiles_usuarios WHERE taller_activo_id=_taller_id)
  THEN RAISE EXCEPTION 'Hay usuarios que todavía tienen esta sucursal seleccionada. Primero deben cambiar a otra sucursal.'; END IF;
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
  IF EXISTS (SELECT 1 FROM public.perfiles_usuarios WHERE taller_activo_id=_taller_id)
  THEN RAISE EXCEPTION 'Hay usuarios que todavía tienen esta sucursal seleccionada. Primero deben cambiar a otra sucursal.'; END IF;
  UPDATE public.talleres SET activa=false,archivado_en=now() WHERE id=_taller_id;
  RETURN FOUND;
END;
$$;
