-- Refuerza la desvinculación de QR: confirma que la ficha del vehículo se limpió
-- y conserva el token revocado en el inventario como registro histórico.
CREATE OR REPLACE FUNCTION public.desasignar_codigo_qr(_vehiculo_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $function$
DECLARE
  v_taller uuid := public.mi_taller_id();
  v_token text;
  v_vehiculos_actualizados integer;
BEGIN
  IF auth.uid() IS NULL OR v_taller IS NULL THEN
    RAISE EXCEPTION 'No hay una sesión o sucursal activa' USING ERRCODE = '42501';
  END IF;

  IF NOT public.has_role(auth.uid(), v_taller, 'dueno'::public.rol_taller) THEN
    RAISE EXCEPTION 'Sólo el dueño puede desvincular códigos QR' USING ERRCODE = '42501';
  END IF;

  SELECT qr_token INTO v_token
  FROM public.vehiculos
  WHERE id = _vehiculo_id AND taller_id = v_taller
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Vehículo no encontrado en la sucursal activa';
  END IF;

  UPDATE public.codigos_qr
  SET estado = 'desactivado', vehiculo_id = NULL
  WHERE taller_id = v_taller
    AND estado = 'asignado'
    AND (vehiculo_id = _vehiculo_id OR (v_token IS NOT NULL AND codigo = v_token));

  UPDATE public.vehiculos
  SET qr_token = NULL
  WHERE id = _vehiculo_id AND taller_id = v_taller;

  GET DIAGNOSTICS v_vehiculos_actualizados = ROW_COUNT;
  IF v_vehiculos_actualizados <> 1 THEN
    RAISE EXCEPTION 'No se pudo limpiar la vinculación QR del vehículo';
  END IF;

  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.desasignar_codigo_qr(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.desasignar_codigo_qr(uuid) TO authenticated;
