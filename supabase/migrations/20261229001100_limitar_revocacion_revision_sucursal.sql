-- La revocación de una revisión sólo corresponde al dueño de la sucursal activa.
-- Evita que ser dueño en otra sucursal habilite esta operación aquí.
CREATE OR REPLACE FUNCTION public.revocar_revision_mecanico(_revision_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  _actualizado integer;
  _taller_id uuid := public.mi_taller_id();
BEGIN
  IF auth.uid() IS NULL OR _taller_id IS NULL
     OR NOT public.has_role(auth.uid(), _taller_id, 'dueno'::public.rol_taller) THEN
    RAISE EXCEPTION 'No autorizado para revocar revisiones en esta sucursal'
      USING ERRCODE = '42501';
  END IF;

  UPDATE public.revisiones_mecanico
  SET estado = 'revocada', revocada_en = now()
  WHERE id = _revision_id
    AND taller_id = _taller_id
    AND estado = 'pendiente';

  GET DIAGNOSTICS _actualizado = ROW_COUNT;
  RETURN _actualizado = 1;
END;
$function$;

REVOKE ALL ON FUNCTION public.revocar_revision_mecanico(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.revocar_revision_mecanico(uuid) TO authenticated;
