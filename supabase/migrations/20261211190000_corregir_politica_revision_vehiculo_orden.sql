-- Corrige la validación de la relación vehículo/orden en la política de revisiones.
-- La validación del trigger sigue siendo una segunda barrera de integridad.
DROP POLICY IF EXISTS "Dueño crea revisiones de su taller" ON public.revisiones_mecanico;

CREATE POLICY "Dueño crea revisiones de su taller"
  ON public.revisiones_mecanico
  FOR INSERT
  TO authenticated
  WITH CHECK (
    taller_id = public.mi_taller_id()
    AND creada_por = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role = 'dueno'
    )
    AND EXISTS (
      SELECT 1
      FROM public.vehiculos v
      WHERE v.id = revisiones_mecanico.vehiculo_id
        AND v.taller_id = revisiones_mecanico.taller_id
    )
    AND (
      orden_id IS NULL
      OR EXISTS (
        SELECT 1
        FROM public.ordenes_trabajo o
        WHERE o.id = revisiones_mecanico.orden_id
          AND o.taller_id = revisiones_mecanico.taller_id
          AND o.vehiculo_id = revisiones_mecanico.vehiculo_id
      )
    )
  );
