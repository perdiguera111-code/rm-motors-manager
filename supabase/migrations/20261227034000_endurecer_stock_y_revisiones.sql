-- Corrige permisos de lectura de avisos y endurece las operaciones de fluidos.
-- La política RLS limita cada UPDATE al aviso del usuario y su sucursal.
GRANT UPDATE ON TABLE public.avisos_stock_fluidos TO authenticated;

-- La creación de un recipiente existente también debe ser exclusiva del dueño.
CREATE OR REPLACE FUNCTION public.crear_envase_stock(
  p_producto_id uuid,
  p_tipo_envase text,
  p_capacidad_litros numeric,
  p_litros_iniciales numeric,
  p_marca text DEFAULT NULL,
  p_color text DEFAULT NULL,
  p_identificador text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_taller uuid := public.mi_taller_id();
  v_envase uuid;
  v_anterior numeric;
BEGIN
  IF auth.uid() IS NULL OR v_taller IS NULL
     OR NOT public.has_role(auth.uid(), v_taller, 'dueno'::public.rol_taller) THEN
    RAISE EXCEPTION 'No autorizado para crear recipientes de fluidos';
  END IF;

  IF p_producto_id IS NULL
     OR p_tipo_envase IS NULL OR p_tipo_envase NOT IN ('tambor','bidon','otro')
     OR p_capacidad_litros IS NULL OR p_capacidad_litros <= 0 OR p_capacidad_litros > 2000
     OR p_litros_iniciales IS NULL OR p_litros_iniciales < 0 OR p_litros_iniciales > p_capacidad_litros THEN
    RAISE EXCEPTION 'Datos del envase inválidos';
  END IF;

  SELECT cantidad INTO v_anterior
  FROM public.stock_productos
  WHERE id = p_producto_id AND taller_id = v_taller
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'El producto no pertenece a esta sucursal';
  END IF;

  INSERT INTO public.stock_envases(
    taller_id, producto_id, tipo_envase, capacidad_litros, litros_restantes,
    marca, color, identificador
  ) VALUES (
    v_taller, p_producto_id, p_tipo_envase, p_capacidad_litros, p_litros_iniciales,
    nullif(trim(p_marca),''), nullif(trim(p_color),''), nullif(trim(p_identificador),'')
  ) RETURNING id INTO v_envase;

  IF p_litros_iniciales > 0 THEN
    INSERT INTO public.stock_movimientos(
      taller_id, producto_id, tipo, cantidad, cantidad_anterior, cantidad_resultante,
      motivo, usuario_id, envase_id
    ) VALUES (
      v_taller, p_producto_id, 'entrada', p_litros_iniciales,
      v_anterior, v_anterior + p_litros_iniciales,
      'Carga inicial de envase', auth.uid(), v_envase
    );
  END IF;

  RETURN v_envase;
END;
$$;

REVOKE ALL ON FUNCTION public.crear_envase_stock(uuid,text,numeric,numeric,text,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crear_envase_stock(uuid,text,numeric,numeric,text,text,text) TO authenticated;

-- La función antigua sin empleado no debe permitir movimientos sin responsable.
REVOKE ALL ON FUNCTION public.registrar_movimiento_envase_stock(uuid,text,numeric,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.registrar_movimiento_envase_stock(uuid,text,numeric,text) TO service_role;

-- Asegura que una revisión vinculada a una OT use el mismo vehículo y taller.
DROP POLICY IF EXISTS "Dueño crea revisiones de su taller" ON public.revisiones_mecanico;
CREATE POLICY "Dueño crea revisiones de su taller"
ON public.revisiones_mecanico
FOR INSERT TO authenticated
WITH CHECK (
  taller_id = (SELECT public.mi_taller_id())
  AND creada_por = (SELECT auth.uid())
  AND public.has_role((SELECT auth.uid()), taller_id, 'dueno'::public.rol_taller)
  AND (
    (vehiculo_id IS NULL AND orden_id IS NULL)
    OR (
      vehiculo_id IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM public.vehiculos v
        WHERE v.id = revisiones_mecanico.vehiculo_id
          AND v.taller_id = revisiones_mecanico.taller_id
      )
      AND (
        orden_id IS NULL
        OR EXISTS (
          SELECT 1 FROM public.ordenes_trabajo o
          WHERE o.id = revisiones_mecanico.orden_id
            AND o.taller_id = revisiones_mecanico.taller_id
            AND o.vehiculo_id = revisiones_mecanico.vehiculo_id
        )
      )
    )
  )
);

DROP POLICY IF EXISTS "Dueño ve revisiones de su taller" ON public.revisiones_mecanico;
CREATE POLICY "Dueño ve revisiones de su taller"
ON public.revisiones_mecanico
FOR SELECT TO authenticated
USING (
  taller_id = (SELECT public.mi_taller_id())
  AND public.has_role((SELECT auth.uid()), taller_id, 'dueno'::public.rol_taller)
);
