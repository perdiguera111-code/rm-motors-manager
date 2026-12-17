-- La orden se entrega desde «Listo para retirar». Las reparaciones pasan a «Entregado»
-- dentro de la misma transacción que valida el cobro y genera las garantías.
CREATE OR REPLACE FUNCTION public.finalizar_entrega_orden(_orden_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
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
  WHERE taller_id=v_orden.taller_id AND orden_id=v_orden.id AND tipo='ingreso';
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
END;
$$;

REVOKE ALL ON FUNCTION public.finalizar_entrega_orden(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.finalizar_entrega_orden(uuid) TO authenticated;

COMMENT ON FUNCTION public.finalizar_entrega_orden(uuid) IS
  'Valida el cobro y que los trabajos estén listos, emite las garantías y cambia orden y reparaciones a entregado atómicamente.';
