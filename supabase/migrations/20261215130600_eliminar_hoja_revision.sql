CREATE OR REPLACE FUNCTION public.eliminar_revision_mecanico(_revision_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), public.mi_taller_id(), 'dueno'::public.rol_taller) THEN
    RAISE EXCEPTION 'No autorizado' USING ERRCODE='42501';
  END IF;
  PERFORM 1 FROM public.revisiones_mecanico
    WHERE id=_revision_id AND taller_id=public.mi_taller_id()
      AND estado IN ('revocada','vencida')
    FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  -- El trigger de papelera conserva una copia recuperable y evita el borrado físico.
  DELETE FROM public.revisiones_mecanico
    WHERE id=_revision_id AND taller_id=public.mi_taller_id()
      AND estado IN ('revocada','vencida');
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.eliminar_revision_mecanico(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.eliminar_revision_mecanico(uuid) TO authenticated;
