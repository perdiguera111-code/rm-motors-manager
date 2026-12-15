-- Acción de un solo paso para aprobar y convertir una cotización en OT.
-- La transacción revierte la aprobación si la conversión no puede completarse.
CREATE OR REPLACE FUNCTION public.aprobar_y_convertir_presupuesto(_presupuesto_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_taller uuid := public.mi_taller_id();
  v_estado text;
  v_orden_id uuid;
BEGIN
  IF v_taller IS NULL OR NOT public.has_role(auth.uid(), v_taller, 'dueno'::public.rol_taller) THEN
    RAISE EXCEPTION 'Sólo el dueño de la sucursal puede aprobar y convertir presupuestos'
      USING ERRCODE = '42501';
  END IF;

  UPDATE public.presupuestos
  SET estado = 'aprobado', updated_at = now()
  WHERE id = _presupuesto_id
    AND taller_id = v_taller
    AND estado IN ('pendiente','enviado')
  RETURNING estado INTO v_estado;

  IF NOT FOUND THEN
    SELECT estado, orden_id INTO v_estado, v_orden_id
    FROM public.presupuestos
    WHERE id = _presupuesto_id AND taller_id = v_taller
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Presupuesto no encontrado';
    END IF;
    IF v_estado = 'convertido' OR v_orden_id IS NOT NULL THEN
      RAISE EXCEPTION 'Este presupuesto ya fue convertido';
    END IF;
    IF v_estado <> 'aprobado' THEN
      RAISE EXCEPTION 'El presupuesto debe estar pendiente o enviado para aprobarlo';
    END IF;
  END IF;

  RETURN public.convertir_presupuesto_a_orden(_presupuesto_id);
END;
$$;

REVOKE ALL ON FUNCTION public.aprobar_y_convertir_presupuesto(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aprobar_y_convertir_presupuesto(uuid) TO authenticated;
