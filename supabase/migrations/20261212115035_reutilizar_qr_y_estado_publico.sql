CREATE OR REPLACE FUNCTION public.asignar_codigo_qr(_codigo_id uuid, _vehiculo_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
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
  UPDATE public.codigos_qr SET estado = 'disponible', vehiculo_id = NULL, asignado_en = NULL
    WHERE taller_id = _taller AND codigo = _token_anterior AND estado = 'asignado'
      AND vehiculo_id = _vehiculo_id;
  UPDATE public.vehiculos SET qr_token = _nuevo_token
    WHERE id = _vehiculo_id AND taller_id = _taller;
  UPDATE public.codigos_qr SET estado = 'asignado', vehiculo_id = _vehiculo_id, asignado_en = now()
    WHERE id = _codigo_id AND taller_id = _taller AND estado = 'disponible';
  IF NOT FOUND THEN RAISE EXCEPTION 'No se pudo completar la asignación QR'; END IF;
  RETURN true;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.desvincular_codigo_qr(_codigo_id uuid)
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
  WHERE id = _codigo_id AND taller_id = _taller AND estado = 'asignado'
  FOR UPDATE;
  IF NOT FOUND OR _vehiculo_id IS NULL THEN RAISE EXCEPTION 'El código QR no está asignado a un vehículo'; END IF;
  UPDATE public.vehiculos SET qr_token = NULL
  WHERE id = _vehiculo_id AND taller_id = _taller AND qr_token = _codigo;
  IF NOT FOUND THEN RAISE EXCEPTION 'La asociación del vehículo no coincide con el código QR'; END IF;
  UPDATE public.codigos_qr SET estado = 'disponible', vehiculo_id = NULL, asignado_en = NULL
  WHERE id = _codigo_id AND taller_id = _taller AND estado = 'asignado';
  IF NOT FOUND THEN RAISE EXCEPTION 'No se pudo liberar el código QR'; END IF;
  RETURN true;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.historial_publico(_token text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT jsonb_build_object(
    'taller', jsonb_build_object('nombre', t.nombre, 'telefono', t.telefono, 'direccion', t.direccion, 'logo_path', t.logo_url),
    'vehiculo', jsonb_build_object('patente', v.patente, 'marca', v.marca, 'modelo', v.modelo, 'anio', v.anio, 'km', v.km),
    'seguimiento', (
      SELECT jsonb_build_object(
        'numero', o.numero,
        'estado', coalesce((
          SELECT CASE
            WHEN o.estado = 'entregado' THEN 'entregado'
            WHEN count(*) = 0 THEN o.estado
            WHEN bool_or(tr.estado = 'esperando_repuestos') THEN 'esperando_repuestos'
            WHEN bool_or(tr.estado = 'esperando_autorizacion') THEN 'esperando_autorizacion'
            WHEN bool_or(tr.estado = 'diagnostico') THEN 'diagnostico'
            WHEN bool_or(tr.estado = 'reparacion') THEN 'reparacion'
            WHEN bool_or(tr.estado = 'pruebas') THEN 'pruebas'
            WHEN bool_and(tr.estado IN ('listo_para_retirar','entregado','no_realizado')) THEN 'listo_para_retirar'
            ELSE o.estado
          END
          FROM public.trabajos_orden tr
          WHERE tr.orden_id = o.id AND tr.taller_id = o.taller_id
        ), o.estado),
        'actualizado_en', greatest(
          coalesce(o.estado_actualizado_en, o.fecha_ingreso),
          coalesce((SELECT max(tr.updated_at) FROM public.trabajos_orden tr WHERE tr.orden_id = o.id AND tr.taller_id = o.taller_id), o.fecha_ingreso)
        ),
        'fecha_estimada_entrega', o.fecha_estimada_entrega,
        'trabajos', coalesce((
          SELECT jsonb_agg(jsonb_build_object('descripcion', tr.descripcion_publica, 'estado', tr.estado) ORDER BY tr.posicion, tr.created_at)
          FROM public.trabajos_orden tr WHERE tr.orden_id = o.id AND tr.taller_id = o.taller_id
        ), '[]'::jsonb)
      )
      FROM public.ordenes_trabajo o
      WHERE o.vehiculo_id = v.id AND o.taller_id = v.taller_id
        AND o.estado <> 'cancelado'
      ORDER BY o.fecha_ingreso DESC LIMIT 1
    ),
    'trabajos', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'numero', o.numero, 'fecha', o.fecha_ingreso, 'fecha_entrega', o.fecha_entrega,
        'estado', o.estado, 'descripcion', NULL, 'km', o.km_ingreso,
        'items', coalesce(
          (SELECT jsonb_agg(tr.descripcion_publica ORDER BY tr.posicion, tr.created_at) FROM public.trabajos_orden tr WHERE tr.orden_id = o.id AND tr.taller_id = o.taller_id),
          (SELECT jsonb_agg(i.descripcion ORDER BY i.created_at) FROM public.orden_items i WHERE i.orden_id = o.id AND i.taller_id = o.taller_id),
          '[]'::jsonb
        )
      ) ORDER BY o.fecha_ingreso DESC)
      FROM public.ordenes_trabajo o WHERE o.vehiculo_id = v.id AND o.taller_id = v.taller_id
    ), '[]'::jsonb),
    'garantias', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', c.id,
        'descripcion', c.descripcion_publica,
        'aplica', c.aplica,
        'fecha_inicio', c.fecha_inicio,
        'fecha_vencimiento', c.fecha_vencimiento,
        'condiciones', c.condiciones,
        'orden_numero', o.numero,
        'trabajo_descripcion', tr.descripcion_publica,
        'estado_proceso', tr.estado,
        'orden_actualizada_en', greatest(
          coalesce(o.estado_actualizado_en, o.fecha_ingreso),
          coalesce(tr.updated_at, o.fecha_ingreso)
        ),
        'estado', CASE
          WHEN NOT c.aplica THEN 'sin_garantia'
          WHEN (now() AT TIME ZONE 'America/Argentina/Tucuman')::date <= c.fecha_vencimiento THEN 'vigente'
          ELSE 'vencida'
        END,
        'evidencias', coalesce((
          SELECT jsonb_agg(jsonb_build_object('fase', e.fase, 'leyenda', e.leyenda, 'storage_path', e.public_storage_path) ORDER BY e.subido_en)
          FROM public.evidencias_reparacion e
          WHERE e.certificado_id = c.id AND e.taller_id = c.taller_id
            AND e.visible_cliente = true AND e.public_storage_path IS NOT NULL
        ), '[]'::jsonb)
      ) ORDER BY c.emitido_en DESC)
      FROM public.certificados_garantia c
      JOIN public.trabajos_orden tr ON tr.id = c.trabajo_id AND tr.taller_id = c.taller_id
      JOIN public.ordenes_trabajo o ON o.id = tr.orden_id AND o.taller_id = tr.taller_id
      WHERE o.vehiculo_id = v.id AND o.taller_id = v.taller_id
    ), '[]'::jsonb)
  )
  FROM public.vehiculos v
  JOIN public.talleres t ON t.id = v.taller_id
  WHERE v.qr_token = _token AND length(_token) >= 16
$function$
;
