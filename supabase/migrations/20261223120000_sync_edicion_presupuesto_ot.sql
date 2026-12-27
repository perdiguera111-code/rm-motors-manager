-- Permite editar presupuestos convertidos y sincroniza su OT vinculada en la misma transacción.
-- El estado, el historial y los trabajos/avances de la orden no se modifican.
CREATE OR REPLACE FUNCTION public.guardar_presupuesto(
  _presupuesto_id uuid,
  _datos jsonb,
  _items jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  _id uuid;
  _taller uuid := public.mi_taller_id();
  _orden uuid;
BEGIN
  IF _taller IS NULL THEN RAISE EXCEPTION 'No hay un taller activo'; END IF;
  IF jsonb_typeof(_datos) <> 'object' OR jsonb_typeof(_items) <> 'array' THEN
    RAISE EXCEPTION 'Datos de presupuesto inválidos';
  END IF;
  IF jsonb_array_length(_items) = 0 THEN
    RAISE EXCEPTION 'El presupuesto debe tener al menos un renglón';
  END IF;

  IF _presupuesto_id IS NULL THEN
    INSERT INTO public.presupuestos(
      taller_id, cliente_id, cliente_nombre, cliente_telefono, vehiculo_id, patente, marca, modelo, anio,
      observaciones, iva_activo, iva_porcentaje, descuento_manual_activo, descuento_manual_porcentaje,
      iva_sobre, subtotal, descuento_manual, bonificacion_automatica, iva_importe, total
    ) VALUES (
      _taller, nullif(_datos->>'cliente_id','')::uuid, nullif(_datos->>'cliente_nombre',''),
      nullif(_datos->>'cliente_telefono',''), nullif(_datos->>'vehiculo_id','')::uuid,
      nullif(_datos->>'patente',''), nullif(_datos->>'marca',''), nullif(_datos->>'modelo',''),
      nullif(_datos->>'anio','')::integer, nullif(_datos->>'observaciones',''),
      coalesce((_datos->>'iva_activo')::boolean,false), coalesce((_datos->>'iva_porcentaje')::numeric,21),
      coalesce((_datos->>'descuento_manual_activo')::boolean,false),
      coalesce((_datos->>'descuento_manual_porcentaje')::numeric,0),
      coalesce(_datos->>'iva_sobre','neto_con_descuentos'),
      coalesce((_datos->>'subtotal')::numeric,0), coalesce((_datos->>'descuento_manual')::numeric,0),
      coalesce((_datos->>'bonificacion_automatica')::numeric,0), coalesce((_datos->>'iva_importe')::numeric,0),
      coalesce((_datos->>'total')::numeric,0)
    ) RETURNING id INTO _id;
  ELSE
    SELECT id, orden_id INTO _id, _orden
    FROM public.presupuestos
    WHERE id = _presupuesto_id AND taller_id = _taller
    FOR UPDATE;
    IF _id IS NULL THEN RAISE EXCEPTION 'Presupuesto no encontrado'; END IF;

    IF EXISTS (
      SELECT 1 FROM public.presupuestos
      WHERE id = _id AND estado = 'convertido' AND orden_id IS NULL
    ) THEN
      RAISE EXCEPTION 'El presupuesto figura convertido pero no tiene una orden vinculada';
    END IF;

    UPDATE public.presupuestos SET
      cliente_id = nullif(_datos->>'cliente_id','')::uuid,
      cliente_nombre = nullif(_datos->>'cliente_nombre',''),
      cliente_telefono = nullif(_datos->>'cliente_telefono',''),
      vehiculo_id = nullif(_datos->>'vehiculo_id','')::uuid,
      patente = nullif(_datos->>'patente',''),
      marca = nullif(_datos->>'marca',''),
      modelo = nullif(_datos->>'modelo',''),
      anio = nullif(_datos->>'anio','')::integer,
      observaciones = nullif(_datos->>'observaciones',''),
      iva_activo = coalesce((_datos->>'iva_activo')::boolean,false),
      iva_porcentaje = coalesce((_datos->>'iva_porcentaje')::numeric,21),
      descuento_manual_activo = coalesce((_datos->>'descuento_manual_activo')::boolean,false),
      descuento_manual_porcentaje = coalesce((_datos->>'descuento_manual_porcentaje')::numeric,0),
      iva_sobre = coalesce(_datos->>'iva_sobre','neto_con_descuentos'),
      subtotal = coalesce((_datos->>'subtotal')::numeric,0),
      descuento_manual = coalesce((_datos->>'descuento_manual')::numeric,0),
      bonificacion_automatica = coalesce((_datos->>'bonificacion_automatica')::numeric,0),
      iva_importe = coalesce((_datos->>'iva_importe')::numeric,0),
      total = coalesce((_datos->>'total')::numeric,0),
      updated_at = now()
    WHERE id = _id AND taller_id = _taller;

    DELETE FROM public.presupuesto_items
    WHERE presupuesto_id = _id AND taller_id = _taller;
  END IF;

  INSERT INTO public.presupuesto_items(
    taller_id, presupuesto_id, tipo, descripcion, cantidad, costo_unitario, precio_unitario, completado, posicion
  )
  SELECT _taller, _id, x.tipo, trim(x.descripcion), x.cantidad, x.costo_unitario,
    x.precio_unitario, coalesce(x.completado,false), coalesce(x.posicion,0)
  FROM jsonb_to_recordset(_items) AS x(
    tipo text, descripcion text, cantidad numeric, costo_unitario numeric,
    precio_unitario numeric, completado boolean, posicion integer
  );

  -- Si el presupuesto ya tenía OT, sincronizar encabezado e importes sin cambiar
  -- el estado de la orden ni sus fechas/historial.
  IF _orden IS NOT NULL THEN
    UPDATE public.ordenes_trabajo
    SET cliente_id = nullif(_datos->>'cliente_id','')::uuid,
        vehiculo_id = nullif(_datos->>'vehiculo_id','')::uuid,
        total = coalesce((_datos->>'total')::numeric,0)
    WHERE id = _orden AND taller_id = _taller;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'La orden vinculada no existe o no pertenece al taller';
    END IF;

    -- Actualiza por posición manteniendo el indicador completado y el vínculo
    -- de inventario (producto_id) de cada renglón existente.
    UPDATE public.orden_items oi
    SET tipo = x.tipo,
        descripcion = trim(x.descripcion),
        cantidad = x.cantidad,
        costo_unitario = x.costo_unitario,
        precio_unitario = x.precio_unitario
    FROM jsonb_to_recordset(_items) AS x(
      tipo text, descripcion text, cantidad numeric, costo_unitario numeric,
      precio_unitario numeric, completado boolean, posicion integer
    )
    WHERE oi.orden_id = _orden
      AND oi.taller_id = _taller
      AND oi.posicion = x.posicion;

    INSERT INTO public.orden_items(
      taller_id, orden_id, tipo, descripcion, cantidad, precio_unitario,
      costo_unitario, completado, posicion
    )
    SELECT _taller, _orden, x.tipo, trim(x.descripcion), x.cantidad,
      x.precio_unitario, x.costo_unitario, coalesce(x.completado,false), x.posicion
    FROM jsonb_to_recordset(_items) AS x(
      tipo text, descripcion text, cantidad numeric, costo_unitario numeric,
      precio_unitario numeric, completado boolean, posicion integer
    )
    WHERE NOT EXISTS (
      SELECT 1 FROM public.orden_items oi
      WHERE oi.orden_id = _orden AND oi.taller_id = _taller AND oi.posicion = x.posicion
    );

    -- Quita renglones sobrantes sólo si no están completados ni ligados a stock.
    DELETE FROM public.orden_items
    WHERE orden_id = _orden
      AND taller_id = _taller
      AND posicion >= jsonb_array_length(_items)
      AND completado = false
      AND producto_id IS NULL;
  END IF;

  RETURN _id;
END;
$$;

REVOKE ALL ON FUNCTION public.guardar_presupuesto(uuid,jsonb,jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.guardar_presupuesto(uuid,jsonb,jsonb) TO authenticated;
