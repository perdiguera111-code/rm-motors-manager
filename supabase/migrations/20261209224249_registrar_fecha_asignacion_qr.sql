CREATE OR REPLACE FUNCTION public.asignar_codigo_qr(_codigo_id uuid, _vehiculo_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
  _taller uuid := public.mi_taller_id();
  _nuevo_token text;
  _token_anterior text;
BEGIN
  IF _taller IS NULL THEN RAISE EXCEPTION 'No hay un taller activo'; END IF;
  SELECT qr_token INTO _token_anterior FROM public.vehiculos
    WHERE id = _vehiculo_id AND taller_id = _taller FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Vehículo no encontrado'; END IF;
  SELECT codigo INTO _nuevo_token FROM public.codigos_qr
    WHERE id = _codigo_id AND taller_id = _taller AND estado = 'disponible' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'El código QR ya no está disponible'; END IF;
  UPDATE public.codigos_qr SET estado = 'desactivado', vehiculo_id = NULL
    WHERE taller_id = _taller AND codigo = _token_anterior AND estado = 'asignado'
      AND vehiculo_id = _vehiculo_id;
  UPDATE public.vehiculos SET qr_token = _nuevo_token
    WHERE id = _vehiculo_id AND taller_id = _taller;
  UPDATE public.codigos_qr SET estado = 'asignado', vehiculo_id = _vehiculo_id, asignado_en = now()
    WHERE id = _codigo_id AND taller_id = _taller AND estado = 'disponible';
  IF NOT FOUND THEN RAISE EXCEPTION 'No se pudo completar la asignación QR'; END IF;
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.asignar_codigo_qr(uuid,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.asignar_codigo_qr(uuid,uuid) TO authenticated;
