-- Evitar que los reemplazos internos de renglones de OT y presupuestos
-- sean interceptados por la papelera recuperable.
CREATE OR REPLACE FUNCTION public.enviar_a_papelera_registro()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_datos jsonb := to_jsonb(OLD);
  v_sucursal_id uuid;
  v_empresa_id uuid;
  v_sucursal_nombre text;
  v_actor uuid := auth.uid();
  v_actor_nombre text;
  v_registro_id uuid;
BEGIN
  IF (TG_TABLE_NAME = 'presupuesto_items'
      AND current_setting('app.omitir_papelera_presupuesto_items', true) = 'on')
     OR (TG_TABLE_NAME = 'orden_items'
      AND current_setting('app.omitir_papelera_orden_items', true) = 'on') THEN
    RETURN OLD;
  END IF;

  IF NOT (v_datos ? 'id') OR NOT (v_datos ? 'taller_id') THEN
    RAISE EXCEPTION 'Este registro no admite eliminación recuperable';
  END IF;

  v_sucursal_id := nullif(v_datos->>'taller_id', '')::uuid;
  v_registro_id := nullif(v_datos->>'id', '')::uuid;

  SELECT t.empresa_id, t.nombre INTO v_empresa_id, v_sucursal_nombre
  FROM public.talleres t WHERE t.id = v_sucursal_id;

  IF v_empresa_id IS NULL OR v_registro_id IS NULL THEN
    RAISE EXCEPTION 'No se pudo identificar la sucursal o el registro';
  END IF;

  IF TG_TABLE_NAME = 'codigos_qr' THEN
    UPDATE public.vehiculos
    SET qr_token = NULL
    WHERE taller_id = v_sucursal_id
      AND (id = nullif(v_datos->>'vehiculo_id', '')::uuid OR qr_token = v_datos->>'codigo');
  ELSIF TG_TABLE_NAME = 'revisiones_mecanico' THEN
    UPDATE public.revisiones_mecanico
    SET estado = 'revocada', revocada_en = now()
    WHERE id = v_registro_id AND taller_id = v_sucursal_id AND estado = 'pendiente';
  END IF;

  SELECT coalesce(
    (SELECT nullif(trim(p.nombre), '') FROM public.perfiles_usuarios p WHERE p.user_id = v_actor),
    (SELECT nullif(trim(u.raw_user_meta_data->>'full_name'), '') FROM auth.users u WHERE u.id = v_actor),
    CASE WHEN v_actor IS NULL THEN 'Sistema' ELSE 'Usuario' END
  ) INTO v_actor_nombre;

  INSERT INTO public.papelera_registros (
    empresa_id, sucursal_id, sucursal_nombre, tabla, registro_id,
    datos_originales, eliminado_por, eliminado_por_nombre
  ) VALUES (
    v_empresa_id, v_sucursal_id, v_sucursal_nombre, TG_TABLE_NAME, v_registro_id,
    jsonb_strip_nulls(jsonb_build_object(
      'nombre', v_datos->'nombre','patente', v_datos->'patente','numero', v_datos->'numero',
      'titulo', v_datos->'titulo','descripcion', v_datos->'descripcion',
      'marca', v_datos->'marca','modelo', v_datos->'modelo'
    )), v_actor, coalesce(v_actor_nombre, 'Usuario')
  ) ON CONFLICT (tabla, registro_id) DO NOTHING;

  INSERT INTO public.auditoria_actividad (
    empresa_id, sucursal_id, sucursal_nombre, actor_user_id, actor_nombre,
    tabla, registro_id, accion, campos_modificados, datos_anteriores, datos_nuevos
  ) VALUES (
    v_empresa_id, v_sucursal_id, v_sucursal_nombre, v_actor,
    coalesce(v_actor_nombre, 'Usuario'), TG_TABLE_NAME, v_registro_id,
    'DELETE', ARRAY['papelera'],
    v_datos - ARRAY['dni_cuit','telefono','email','direccion','qr_token','token_hash','fotos','logo_url'],
    NULL
  );

  RETURN NULL;
END;
$function$;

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
      precio_unitario numeric, completado boolean, posicion integer, producto_id uuid
    )
    WHERE x.tipo IS NULL OR x.tipo NOT IN ('reparacion','repuesto','material')
       OR nullif(trim(x.descripcion),'') IS NULL
       OR x.cantidad IS NULL OR x.cantidad <= 0
       OR x.costo_unitario IS NULL OR x.costo_unitario < 0
       OR x.precio_unitario IS NULL OR x.precio_unitario < 0
       OR coalesce(x.posicion,0) < 0
  ) THEN RAISE EXCEPTION 'Hay conceptos con datos inválidos'; END IF;

  PERFORM set_config('app.omitir_papelera_orden_items','on',true);
  DELETE FROM public.orden_items WHERE orden_id = _orden_id AND taller_id = _taller;
  PERFORM set_config('app.omitir_papelera_orden_items','off',true);

  INSERT INTO public.orden_items(
    taller_id, orden_id, tipo, descripcion, cantidad,
    costo_unitario, precio_unitario, completado, posicion, producto_id
  )
  SELECT _taller, _orden_id, x.tipo, trim(x.descripcion), x.cantidad,
         x.costo_unitario, x.precio_unitario, coalesce(x.completado,false),
         coalesce(x.posicion,0), x.producto_id
  FROM jsonb_to_recordset(_items) AS x(
    tipo text, descripcion text, cantidad numeric, costo_unitario numeric,
    precio_unitario numeric, completado boolean, posicion integer, producto_id uuid
  );

  IF EXISTS (
    SELECT 1 FROM public.presupuestos
    WHERE orden_id = _orden_id AND taller_id = _taller
  ) THEN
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

CREATE OR REPLACE FUNCTION public.guardar_presupuesto(_presupuesto_id uuid, _datos jsonb, _items jsonb)
RETURNS uuid
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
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

    PERFORM set_config('app.omitir_papelera_presupuesto_items','on',true);
    DELETE FROM public.presupuesto_items
    WHERE presupuesto_id = _id AND taller_id = _taller;
    PERFORM set_config('app.omitir_papelera_presupuesto_items','off',true);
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

  IF _orden IS NOT NULL THEN
    UPDATE public.ordenes_trabajo
    SET cliente_id = nullif(_datos->>'cliente_id','')::uuid,
        vehiculo_id = nullif(_datos->>'vehiculo_id','')::uuid,
        total = coalesce((_datos->>'total')::numeric,0)
    WHERE id = _orden AND taller_id = _taller;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'La orden vinculada no existe o no pertenece al taller';
    END IF;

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

    PERFORM set_config('app.omitir_papelera_orden_items','on',true);
    DELETE FROM public.orden_items
    WHERE orden_id = _orden
      AND taller_id = _taller
      AND posicion >= jsonb_array_length(_items)
      AND completado = false
      AND producto_id IS NULL;
    PERFORM set_config('app.omitir_papelera_orden_items','off',true);
  END IF;

  RETURN _id;
END;
$function$;
