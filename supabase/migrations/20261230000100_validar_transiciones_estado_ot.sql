-- Sincroniza la validación de transiciones de estado de OT con la función aplicada en producción.
-- La validación se realiza bajo bloqueo de fila y antes de modificar trabajos u orden.
CREATE OR REPLACE FUNCTION public.cambiar_estado_orden(_orden_id uuid, _nuevo_estado text)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO ''
AS $function$
DECLARE
  v_taller uuid := public.mi_taller_id();
  v_estado_actual text;
  v_certificados integer := 0;
BEGIN
  IF auth.uid() IS NULL OR v_taller IS NULL THEN
    RAISE EXCEPTION 'No hay una sesión o sucursal activa' USING ERRCODE = '42501';
  END IF;

  IF _nuevo_estado NOT IN (
    'recibido','diagnostico','esperando_autorizacion','reparacion',
    'esperando_repuestos','pruebas','listo_para_retirar',
    'completado','entregado','cancelado'
  ) THEN
    RAISE EXCEPTION 'Estado de orden inválido';
  END IF;

  SELECT estado INTO v_estado_actual
  FROM public.ordenes_trabajo
  WHERE id = _orden_id AND taller_id = v_taller
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Orden no encontrada o no pertenece a este taller';
  END IF;

  IF NOT (
    (v_estado_actual = 'pendiente' AND _nuevo_estado IN ('recibido','diagnostico','cancelado')) OR
    (v_estado_actual = 'recibido' AND _nuevo_estado IN ('diagnostico','cancelado')) OR
    (v_estado_actual = 'diagnostico' AND _nuevo_estado IN ('esperando_autorizacion','reparacion','esperando_repuestos','cancelado')) OR
    (v_estado_actual = 'esperando_autorizacion' AND _nuevo_estado IN ('diagnostico','reparacion','esperando_repuestos','cancelado')) OR
    (v_estado_actual = 'esperando_repuestos' AND _nuevo_estado IN ('diagnostico','reparacion','cancelado')) OR
    (v_estado_actual = 'reparacion' AND _nuevo_estado IN ('diagnostico','esperando_autorizacion','esperando_repuestos','pruebas','listo_para_retirar','cancelado')) OR
    (v_estado_actual = 'pruebas' AND _nuevo_estado IN ('reparacion','listo_para_retirar')) OR
    (v_estado_actual = 'listo_para_retirar' AND _nuevo_estado IN ('reparacion','entregado')) OR
    (v_estado_actual = 'completado' AND _nuevo_estado IN ('reparacion','entregado'))
  ) THEN
    RAISE EXCEPTION 'Transición de estado no permitida: % → %', v_estado_actual, _nuevo_estado
      USING ERRCODE = '22023';
  END IF;

  IF _nuevo_estado = 'entregado' THEN
    SELECT public.finalizar_entrega_orden(_orden_id) INTO v_certificados;
    RETURN coalesce(v_certificados, 0);
  END IF;

  PERFORM 1
  FROM public.trabajos_orden
  WHERE orden_id = _orden_id AND taller_id = v_taller
  FOR UPDATE;

  CASE _nuevo_estado
    WHEN 'diagnostico' THEN
      UPDATE public.trabajos_orden SET estado = 'diagnostico'
      WHERE orden_id = _orden_id AND taller_id = v_taller
        AND estado IN ('recibido','esperando_autorizacion','esperando_repuestos','reparacion');
    WHEN 'esperando_autorizacion' THEN
      UPDATE public.trabajos_orden SET estado = 'esperando_autorizacion'
      WHERE orden_id = _orden_id AND taller_id = v_taller
        AND estado IN ('diagnostico','reparacion');
    WHEN 'esperando_repuestos' THEN
      UPDATE public.trabajos_orden SET estado = 'esperando_repuestos'
      WHERE orden_id = _orden_id AND taller_id = v_taller
        AND estado IN ('diagnostico','esperando_autorizacion','reparacion');
    WHEN 'reparacion' THEN
      UPDATE public.trabajos_orden SET estado = 'reparacion'
      WHERE orden_id = _orden_id AND taller_id = v_taller
        AND estado IN ('diagnostico','esperando_autorizacion','esperando_repuestos','pruebas','listo_para_retirar');
    WHEN 'pruebas' THEN
      UPDATE public.trabajos_orden SET estado = 'pruebas'
      WHERE orden_id = _orden_id AND taller_id = v_taller
        AND estado = 'reparacion';
    WHEN 'listo_para_retirar' THEN
      UPDATE public.trabajos_orden SET estado = 'listo_para_retirar'
      WHERE orden_id = _orden_id AND taller_id = v_taller
        AND estado IN ('reparacion','pruebas');
    ELSE
      NULL;
  END CASE;

  IF _nuevo_estado = 'listo_para_retirar' AND EXISTS (
    SELECT 1 FROM public.trabajos_orden
    WHERE orden_id = _orden_id AND taller_id = v_taller
      AND estado NOT IN ('listo_para_retirar','entregado','no_realizado')
  ) THEN
    RAISE EXCEPTION 'No se puede avanzar: hay reparaciones individuales pendientes';
  END IF;

  UPDATE public.ordenes_trabajo
  SET estado = _nuevo_estado
  WHERE id = _orden_id AND taller_id = v_taller;

  RETURN 0;
END;
$function$;

REVOKE ALL ON FUNCTION public.cambiar_estado_orden(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cambiar_estado_orden(uuid,text) TO authenticated;
