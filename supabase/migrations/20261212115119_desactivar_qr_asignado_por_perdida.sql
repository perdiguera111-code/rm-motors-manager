CREATE OR REPLACE FUNCTION public.desactivar_codigo_qr(_codigo_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  _taller uuid := public.mi_taller_id();
  _codigo text;
  _vehiculo_id uuid;
BEGIN
  IF _taller IS NULL THEN RAISE EXCEPTION 'No hay un taller activo'; END IF;

  SELECT codigo, vehiculo_id INTO _codigo, _vehiculo_id
  FROM public.codigos_qr
  WHERE id = _codigo_id
    AND taller_id = _taller
    AND estado IN ('asignado', 'disponible')
  FOR UPDATE;

  IF NOT FOUND THEN RAISE EXCEPTION 'El código QR no está disponible para desactivar'; END IF;

  IF _vehiculo_id IS NOT NULL THEN
    UPDATE public.vehiculos
       SET qr_token = NULL
     WHERE id = _vehiculo_id
       AND taller_id = _taller
       AND qr_token = _codigo;
    IF NOT FOUND THEN RAISE EXCEPTION 'La asociación del vehículo no coincide con el código QR'; END IF;
  END IF;

  UPDATE public.codigos_qr
     SET estado = 'desactivado',
         vehiculo_id = NULL,
         asignado_en = NULL
   WHERE id = _codigo_id
     AND taller_id = _taller;

  IF NOT FOUND THEN RAISE EXCEPTION 'No se pudo desactivar el código QR'; END IF;
  RETURN true;
END;
$function$
;

REVOKE ALL ON FUNCTION public.desactivar_codigo_qr(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.desactivar_codigo_qr(uuid) TO authenticated;
