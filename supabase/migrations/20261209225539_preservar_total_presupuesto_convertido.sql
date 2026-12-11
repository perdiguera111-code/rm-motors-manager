CREATE OR REPLACE FUNCTION public.guardar_items_orden(_orden_id uuid, _items jsonb)
 RETURNS numeric
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  _taller uuid := public.mi_taller_id();
  _total numeric(12,2);
BEGIN
  IF _taller IS NULL THEN RAISE EXCEPTION 'No hay un taller activo'; END IF;
  IF _items IS NULL OR jsonb_typeof(_items) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'La lista de conceptos es inválida';
  END IF;
  PERFORM 1 FROM public.ordenes_trabajo
    WHERE id = _orden_id AND taller_id = _taller FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Orden no encontrada o no pertenece a este taller'; END IF;

  IF EXISTS (
    SELECT 1 FROM jsonb_to_recordset(_items) AS x(
      tipo text, descripcion text, cantidad numeric, costo_unitario numeric,
      precio_unitario numeric, completado boolean, posicion integer
    )
    WHERE x.tipo IS NULL OR x.tipo NOT IN ('reparacion','repuesto','material')
       OR nullif(trim(x.descripcion),'') IS NULL
       OR x.cantidad IS NULL OR x.cantidad <= 0
       OR x.costo_unitario IS NULL OR x.costo_unitario < 0
       OR x.precio_unitario IS NULL OR x.precio_unitario < 0
       OR coalesce(x.posicion,0) < 0
  ) THEN RAISE EXCEPTION 'Hay conceptos con datos inválidos'; END IF;

  DELETE FROM public.orden_items WHERE orden_id = _orden_id AND taller_id = _taller;
  INSERT INTO public.orden_items(
    taller_id, orden_id, tipo, descripcion, cantidad,
    costo_unitario, precio_unitario, completado, posicion
  )
  SELECT _taller, _orden_id, x.tipo, trim(x.descripcion), x.cantidad,
         x.costo_unitario, x.precio_unitario, coalesce(x.completado,false),
         coalesce(x.posicion,0)
  FROM jsonb_to_recordset(_items) AS x(
    tipo text, descripcion text, cantidad numeric, costo_unitario numeric,
    precio_unitario numeric, completado boolean, posicion integer
  );

  IF EXISTS (
    SELECT 1 FROM public.presupuestos
    WHERE orden_id = _orden_id AND taller_id = _taller
  ) THEN
    -- Una OT convertida conserva el importe aprobado; los costos internos sí pueden actualizarse.
    SELECT total::numeric(12,2) INTO _total
    FROM public.ordenes_trabajo WHERE id = _orden_id AND taller_id = _taller;
  ELSE
    SELECT coalesce(sum(cantidad * precio_unitario),0)::numeric(12,2)
    INTO _total FROM public.orden_items
    WHERE orden_id = _orden_id AND taller_id = _taller;
    UPDATE public.ordenes_trabajo SET total = _total
    WHERE id = _orden_id AND taller_id = _taller;
  END IF;
  RETURN _total;
END;
$function$;

REVOKE ALL ON FUNCTION public.guardar_items_orden(uuid,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.guardar_items_orden(uuid,jsonb) TO authenticated;
