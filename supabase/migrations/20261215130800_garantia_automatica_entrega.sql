ALTER TABLE public.garantias_presets
  ADD COLUMN IF NOT EXISTS predeterminado boolean NOT NULL DEFAULT false;

-- Para talleres ya existentes, usar el preset de 90 días como punto de partida editable.
WITH elegidos AS (
  SELECT DISTINCT ON (taller_id) id
  FROM public.garantias_presets
  WHERE activo = true AND dias = 90
  ORDER BY taller_id, created_at, id
)
UPDATE public.garantias_presets gp
SET predeterminado = (gp.id IN (SELECT id FROM elegidos));

CREATE UNIQUE INDEX IF NOT EXISTS garantias_presets_unico_predeterminado_idx
  ON public.garantias_presets (taller_id) WHERE predeterminado = true;

CREATE OR REPLACE FUNCTION public.crear_presets_garantia_taller()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public
AS $$
BEGIN
  INSERT INTO public.garantias_presets(taller_id,nombre,dias,condiciones,predeterminado)
  SELECT NEW.id,p.nombre,p.dias,
    'La cobertura se limita al trabajo y componente expresamente indicados en el certificado. No cubre daños causados por intervenciones de terceros sobre ese mismo componente o sistema cuando exista relación causal.',
    p.dias=90
  FROM (VALUES ('30 días',30),('90 días',90),('180 días',180),('365 días',365)) AS p(nombre,dias)
  ON CONFLICT (taller_id,nombre) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.establecer_preset_garantia_predeterminado(_preset_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public
AS $$
DECLARE v_taller uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(),public.mi_taller_id(),'dueno'::public.rol_taller) THEN
    RAISE EXCEPTION 'No autorizado' USING ERRCODE='42501';
  END IF;
  SELECT taller_id INTO v_taller FROM public.garantias_presets
    WHERE id=_preset_id AND taller_id=public.mi_taller_id() AND activo=true;
  IF v_taller IS NULL THEN RAISE EXCEPTION 'El plazo no existe o está deshabilitado'; END IF;
  UPDATE public.garantias_presets SET predeterminado=false
    WHERE taller_id=v_taller AND predeterminado=true;
  UPDATE public.garantias_presets SET predeterminado=true
    WHERE id=_preset_id AND taller_id=v_taller AND activo=true;
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.finalizar_entrega_orden(_orden_id uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public
AS $$
DECLARE
  v_orden public.ordenes_trabajo%ROWTYPE;
  v_preset public.garantias_presets%ROWTYPE;
  v_recibido numeric(14,2);
  v_fecha date := (now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date;
  v_emitidos integer := 0;
  v_trabajos integer := 0;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(),public.mi_taller_id(),'dueno'::public.rol_taller) THEN
    RAISE EXCEPTION 'No autorizado' USING ERRCODE='42501';
  END IF;

  SELECT * INTO v_orden FROM public.ordenes_trabajo
    WHERE id=_orden_id AND taller_id=public.mi_taller_id() FOR UPDATE;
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
      AND estado NOT IN ('entregado','no_realizado')
  ) THEN
    RAISE EXCEPTION 'Todavía quedan trabajos sin finalizar';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.trabajos_orden WHERE taller_id=v_orden.taller_id AND orden_id=v_orden.id)
     AND v_orden.total > 0 THEN
    INSERT INTO public.trabajos_orden(taller_id,orden_id,descripcion,descripcion_publica,estado,posicion)
    VALUES(v_orden.taller_id,v_orden.id,
      coalesce(nullif(trim(v_orden.descripcion),''),'Trabajo general'),
      coalesce(nullif(trim(v_orden.descripcion),''),'Trabajo general'),
      'entregado',0);
  END IF;

  SELECT * INTO v_preset FROM public.garantias_presets
  WHERE taller_id=v_orden.taller_id AND activo=true AND predeterminado=true
  LIMIT 1;
  IF v_preset.id IS NULL AND EXISTS (
    SELECT 1 FROM public.trabajos_orden
    WHERE taller_id=v_orden.taller_id AND orden_id=v_orden.id AND estado <> 'no_realizado'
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
    WHERE t.taller_id=v_orden.taller_id AND t.orden_id=v_orden.id AND t.estado <> 'no_realizado'
    ON CONFLICT (trabajo_id) DO NOTHING;
    GET DIAGNOSTICS v_emitidos = ROW_COUNT;
  END IF;

  UPDATE public.ordenes_trabajo
  SET estado='entregado',fecha_entrega=coalesce(fecha_entrega,now())
  WHERE id=v_orden.id AND taller_id=v_orden.taller_id;
  RETURN v_emitidos;
END;
$$;

REVOKE ALL ON FUNCTION public.establecer_preset_garantia_predeterminado(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.establecer_preset_garantia_predeterminado(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.finalizar_entrega_orden(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.finalizar_entrega_orden(uuid) TO authenticated;
