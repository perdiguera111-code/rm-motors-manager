CREATE OR REPLACE FUNCTION public.convertir_presupuesto_a_orden(_presupuesto_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  _taller uuid := public.mi_taller_id();
  _p public.presupuestos%ROWTYPE;
  _orden uuid;
  _numero integer;
  _km integer;
BEGIN
  IF _taller IS NULL THEN RAISE EXCEPTION 'No hay un taller activo'; END IF;
  SELECT * INTO _p FROM public.presupuestos
    WHERE id = _presupuesto_id AND taller_id = _taller FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Presupuesto no encontrado'; END IF;
  IF _p.estado = 'convertido' OR _p.orden_id IS NOT NULL THEN
    RAISE EXCEPTION 'Este presupuesto ya fue convertido';
  END IF;
  IF _p.estado <> 'aprobado' THEN RAISE EXCEPTION 'El presupuesto debe estar aprobado'; END IF;
  IF _p.vehiculo_id IS NULL THEN
    RAISE EXCEPTION 'Antes de convertir, vinculá el presupuesto con un vehículo registrado';
  END IF;
  SELECT km INTO _km FROM public.vehiculos
    WHERE id = _p.vehiculo_id AND taller_id = _taller;
  IF NOT FOUND THEN RAISE EXCEPTION 'El vehículo no pertenece a este taller'; END IF;

  INSERT INTO public.ordenes_trabajo(
    taller_id, cliente_id, vehiculo_id, estado, descripcion, km_ingreso, total
  ) VALUES (
    _taller, _p.cliente_id, _p.vehiculo_id, 'recibido',
    'Generada desde presupuesto #' || _p.numero::text, _km, _p.total
  ) RETURNING id, numero INTO _orden, _numero;

  INSERT INTO public.orden_items(
    taller_id, orden_id, tipo, descripcion, cantidad, precio_unitario,
    costo_unitario, completado, posicion
  )
  SELECT _taller, _orden, i.tipo, i.descripcion, i.cantidad, i.precio_unitario,
    i.costo_unitario, i.completado, i.posicion
  FROM public.presupuesto_items i
  WHERE i.presupuesto_id = _p.id AND i.taller_id = _taller
  ORDER BY i.posicion, i.created_at;

  INSERT INTO public.trabajos_orden(
    taller_id, orden_id, descripcion, descripcion_publica, estado, posicion
  )
  SELECT _taller, _orden, i.descripcion, i.descripcion,
    CASE WHEN i.completado THEN 'listo_para_retirar' ELSE 'recibido' END,
    i.posicion
  FROM public.presupuesto_items i
  WHERE i.presupuesto_id = _p.id
    AND i.taller_id = _taller
    AND i.tipo = 'reparacion'
  ORDER BY i.posicion, i.created_at;

  UPDATE public.presupuestos SET estado = 'convertido', orden_id = _orden,
    convertido_en = now(), updated_at = now()
  WHERE id = _p.id AND taller_id = _taller;
  RETURN _orden;
END;
$function$;

REVOKE ALL ON FUNCTION public.convertir_presupuesto_a_orden(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.convertir_presupuesto_a_orden(uuid) TO authenticated;
