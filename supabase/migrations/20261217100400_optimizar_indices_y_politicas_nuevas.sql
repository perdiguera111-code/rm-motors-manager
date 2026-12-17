-- Afinar índices y políticas de las tablas agregadas en la tanda integral.

CREATE INDEX IF NOT EXISTS empleados_taller_creado_por_idx
  ON public.empleados_taller(creado_por);

DROP INDEX IF EXISTS public.ordenes_trabajo_empleado_taller_idx;
CREATE INDEX IF NOT EXISTS ordenes_trabajo_empleado_taller_idx
  ON public.ordenes_trabajo(empleado_taller_id, taller_id)
  WHERE empleado_taller_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS revisiones_mecanico_creada_por_idx
  ON public.revisiones_mecanico(creada_por);

CREATE INDEX IF NOT EXISTS aceptaciones_precio_sucursal_usuario_idx
  ON public.aceptaciones_precio_sucursal(usuario_id);

CREATE INDEX IF NOT EXISTS suscripciones_empresa_beneficio_restituido_por_idx
  ON public.suscripciones_empresa(beneficio_restituido_por)
  WHERE beneficio_restituido_por IS NOT NULL;

CREATE INDEX IF NOT EXISTS solicitudes_ayuda_pago_solicitante_idx
  ON public.solicitudes_ayuda_pago(solicitante_id);
CREATE INDEX IF NOT EXISTS solicitudes_ayuda_pago_revisado_por_idx
  ON public.solicitudes_ayuda_pago(revisado_por)
  WHERE revisado_por IS NOT NULL;

CREATE INDEX IF NOT EXISTS empresas_creado_por_idx
  ON public.empresas(creado_por);
CREATE INDEX IF NOT EXISTS configuracion_comercial_actualizado_por_idx
  ON public.configuracion_comercial(actualizado_por)
  WHERE actualizado_por IS NOT NULL;

-- Evitar reevaluar auth.uid()/mi_taller_id() por cada fila en políticas del personal interno.
DROP POLICY IF EXISTS "Integrantes ven empleados internos de su sucursal" ON public.empleados_taller;
CREATE POLICY "Integrantes ven empleados internos de su sucursal"
  ON public.empleados_taller FOR SELECT TO authenticated
  USING (taller_id = (SELECT public.mi_taller_id()));

DROP POLICY IF EXISTS "Dueños administran empleados internos" ON public.empleados_taller;
CREATE POLICY "Dueños administran empleados internos"
  ON public.empleados_taller FOR INSERT TO authenticated
  WITH CHECK (
    taller_id = (SELECT public.mi_taller_id())
    AND creado_por = (SELECT auth.uid())
    AND public.has_role((SELECT auth.uid()), taller_id, 'dueno'::public.rol_taller)
  );

DROP POLICY IF EXISTS "Dueños actualizan empleados internos" ON public.empleados_taller;
CREATE POLICY "Dueños actualizan empleados internos"
  ON public.empleados_taller FOR UPDATE TO authenticated
  USING (
    taller_id = (SELECT public.mi_taller_id())
    AND public.has_role((SELECT auth.uid()), taller_id, 'dueno'::public.rol_taller)
  )
  WITH CHECK (
    taller_id = (SELECT public.mi_taller_id())
    AND public.has_role((SELECT auth.uid()), taller_id, 'dueno'::public.rol_taller)
  );

DROP POLICY IF EXISTS "Dueño crea revisiones de su taller" ON public.revisiones_mecanico;
CREATE POLICY "Dueño crea revisiones de su taller"
  ON public.revisiones_mecanico FOR INSERT TO authenticated
  WITH CHECK (
    taller_id = (SELECT public.mi_taller_id())
    AND creada_por = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = (SELECT auth.uid())
        AND ur.taller_id = revisiones_mecanico.taller_id
        AND ur.role = 'dueno'
    )
    AND (
      (vehiculo_id IS NULL AND orden_id IS NULL)
      OR (
        vehiculo_id IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM public.vehiculos v
          WHERE v.id = vehiculo_id AND v.taller_id = revisiones_mecanico.taller_id
        )
        AND (orden_id IS NULL OR EXISTS (
          SELECT 1 FROM public.ordenes_trabajo o
          WHERE o.id = orden_id
            AND o.taller_id = revisiones_mecanico.taller_id
            AND o.vehiculo_id = vehiculo_id
        ))
      )
    )
  );
