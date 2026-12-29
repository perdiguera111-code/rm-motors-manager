-- Alinear el trigger de reparaciones con las transiciones permitidas por la interfaz.
-- Evitar que una reparación en estado "reparacion" bloquee el cierre de la OT.
CREATE OR REPLACE FUNCTION public.validar_tenant_trabajo_orden()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  _taller uuid;
BEGIN
  SELECT taller_id INTO _taller
  FROM public.ordenes_trabajo
  WHERE id = NEW.orden_id;

  IF _taller IS NULL OR _taller <> NEW.taller_id THEN
    RAISE EXCEPTION 'La orden no pertenece al taller indicado';
  END IF;

  IF auth.uid() IS NOT NULL AND NEW.taller_id <> public.mi_taller_id() THEN
    RAISE EXCEPTION 'No autorizado para este taller';
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.mecanico_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.perfiles_usuarios p
      WHERE p.user_id = NEW.mecanico_id AND p.taller_id = NEW.taller_id
    ) THEN
      RAISE EXCEPTION 'El mecánico no pertenece a este taller';
    END IF;
  ELSIF NEW.mecanico_id IS DISTINCT FROM OLD.mecanico_id THEN
    IF NEW.mecanico_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.perfiles_usuarios p
      WHERE p.user_id = NEW.mecanico_id AND p.taller_id = NEW.taller_id
    ) THEN
      RAISE EXCEPTION 'El mecánico no pertenece a este taller';
    END IF;
  END IF;

  IF TG_OP = 'UPDATE' AND (
    NEW.taller_id <> OLD.taller_id OR NEW.orden_id <> OLD.orden_id
  ) THEN
    RAISE EXCEPTION 'No se puede mover un trabajo a otra orden o taller';
  END IF;

  IF TG_OP = 'UPDATE'
     AND NEW.estado IS DISTINCT FROM OLD.estado
     AND NOT (
       (OLD.estado = 'recibido' AND NEW.estado IN ('diagnostico','no_realizado')) OR
       (OLD.estado = 'diagnostico' AND NEW.estado IN ('esperando_autorizacion','esperando_repuestos','reparacion','no_realizado')) OR
       (OLD.estado = 'esperando_autorizacion' AND NEW.estado IN ('diagnostico','esperando_repuestos','reparacion','no_realizado')) OR
       (OLD.estado = 'esperando_repuestos' AND NEW.estado IN ('diagnostico','reparacion','no_realizado')) OR
       (OLD.estado = 'reparacion' AND NEW.estado IN ('diagnostico','esperando_autorizacion','esperando_repuestos','pruebas','listo_para_retirar','no_realizado')) OR
       (OLD.estado = 'pruebas' AND NEW.estado IN ('reparacion','listo_para_retirar')) OR
       (OLD.estado = 'listo_para_retirar' AND NEW.estado IN ('reparacion','entregado'))
     ) THEN
    RAISE EXCEPTION 'Transición de estado de reparación no permitida';
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END
$function$;

-- La entrega sólo puede habilitarse con cobros vigentes, nunca con movimientos anulados.
CREATE OR REPLACE FUNCTION public.finalizar_entrega_orden(_orden_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_orden public.ordenes_trabajo%ROWTYPE;
  v_preset public.garantias_presets%ROWTYPE;
  v_recibido numeric(14,2);
  v_fecha date := (now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date;
  v_emitidos integer := 0;
BEGIN
  IF auth.uid() IS NULL OR NOT (
    public.has_role(auth.uid(),public.mi_taller_id(),'dueno'::public.rol_taller)
    OR public.has_role(auth.uid(),public.mi_taller_id(),'mecanico'::public.rol_taller)
  ) THEN
    RAISE EXCEPTION 'No autorizado' USING ERRCODE='42501';
  END IF;

  SELECT * INTO v_orden
  FROM public.ordenes_trabajo
  WHERE id=_orden_id AND taller_id=public.mi_taller_id()
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'La orden no existe en esta sucursal'; END IF;
  IF v_orden.estado NOT IN ('listo_para_retirar','completado') THEN
    RAISE EXCEPTION 'La orden debe estar lista para retirar antes de entregarla';
  END IF;

  SELECT coalesce(sum(monto),0) INTO v_recibido
  FROM public.movimientos_caja
  WHERE taller_id=v_orden.taller_id
    AND orden_id=v_orden.id
    AND tipo='ingreso'
    AND anulado_en IS NULL;
  IF v_orden.total > 0 AND v_recibido <= 0 THEN
    RAISE EXCEPTION 'Registrá primero un cobro en Caja. Si el pago es parcial, el saldo seguirá pendiente.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.trabajos_orden
    WHERE taller_id=v_orden.taller_id AND orden_id=v_orden.id
      AND estado NOT IN ('listo_para_retirar','entregado','no_realizado')
  ) THEN
    RAISE EXCEPTION 'Todavía quedan trabajos sin finalizar';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.trabajos_orden
    WHERE taller_id=v_orden.taller_id AND orden_id=v_orden.id
  ) AND v_orden.total > 0 THEN
    INSERT INTO public.trabajos_orden(taller_id,orden_id,descripcion,descripcion_publica,estado,posicion)
    VALUES(
      v_orden.taller_id,v_orden.id,
      coalesce(nullif(trim(v_orden.descripcion),''),'Trabajo general'),
      coalesce(nullif(trim(v_orden.descripcion),''),'Trabajo general'),
      'listo_para_retirar',0
    );
  END IF;

  SELECT * INTO v_preset
  FROM public.garantias_presets
  WHERE taller_id=v_orden.taller_id AND activo=true AND predeterminado=true
  LIMIT 1;

  IF v_preset.id IS NULL AND EXISTS (
    SELECT 1 FROM public.trabajos_orden
    WHERE taller_id=v_orden.taller_id AND orden_id=v_orden.id
      AND estado IN ('listo_para_retirar','entregado')
  ) THEN
    RAISE EXCEPTION 'Elegí un plazo predeterminado en Garantías antes de entregar órdenes';
  END IF;

  IF v_preset.id IS NOT NULL THEN
    INSERT INTO public.certificados_garantia(
      id,taller_id,trabajo_id,aplica,descripcion_publica,fecha_inicio,fecha_vencimiento,dias,
      condiciones,preset_nombre,emitido_por
    )
    SELECT gen_random_uuid(),t.taller_id,t.id,true,t.descripcion_publica,v_fecha,
      v_fecha + v_preset.dias,v_preset.dias,v_preset.condiciones,v_preset.nombre,auth.uid()
    FROM public.trabajos_orden t
    WHERE t.taller_id=v_orden.taller_id AND t.orden_id=v_orden.id
      AND t.estado IN ('listo_para_retirar','entregado')
    ON CONFLICT (trabajo_id) DO NOTHING;
    GET DIAGNOSTICS v_emitidos = ROW_COUNT;
  END IF;

  UPDATE public.trabajos_orden
  SET estado='entregado'
  WHERE taller_id=v_orden.taller_id AND orden_id=v_orden.id
    AND estado='listo_para_retirar';

  UPDATE public.ordenes_trabajo
  SET estado='entregado',fecha_entrega=coalesce(fecha_entrega,now())
  WHERE id=v_orden.id AND taller_id=v_orden.taller_id;

  RETURN v_emitidos;
END
$function$;
