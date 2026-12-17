-- Hojas de trabajo rápidas para recibir vehículos sin alta previa de cliente ni vehículo.
ALTER TABLE public.revisiones_mecanico
  ALTER COLUMN vehiculo_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS patente_ingresada text,
  ADD COLUMN IF NOT EXISTS marca_ingresada text,
  ADD COLUMN IF NOT EXISTS modelo_ingresado text,
  ADD COLUMN IF NOT EXISTS anio_ingresado smallint,
  ADD COLUMN IF NOT EXISTS km_ingreso numeric(12,1),
  ADD COLUMN IF NOT EXISTS datos_cedula jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.revisiones_mecanico
  DROP CONSTRAINT IF EXISTS revisiones_mecanico_patente_ingresada_check,
  DROP CONSTRAINT IF EXISTS revisiones_mecanico_anio_ingresado_check,
  DROP CONSTRAINT IF EXISTS revisiones_mecanico_km_ingreso_check;

ALTER TABLE public.revisiones_mecanico
  ADD CONSTRAINT revisiones_mecanico_patente_ingresada_check
    CHECK (patente_ingresada IS NULL OR length(trim(patente_ingresada)) BETWEEN 5 AND 12),
  ADD CONSTRAINT revisiones_mecanico_anio_ingresado_check
    CHECK (anio_ingresado IS NULL OR anio_ingresado BETWEEN 1900 AND 2100),
  ADD CONSTRAINT revisiones_mecanico_km_ingreso_check
    CHECK (km_ingreso IS NULL OR km_ingreso BETWEEN 0 AND 9999999);

-- Un enlace sin vehículo es válido únicamente si tampoco está vinculado a una OT.
DROP POLICY IF EXISTS "Dueño crea revisiones de su taller" ON public.revisiones_mecanico;
CREATE POLICY "Dueño crea revisiones de su taller"
  ON public.revisiones_mecanico FOR INSERT TO authenticated
  WITH CHECK (
    taller_id = public.mi_taller_id()
    AND creada_por = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid() AND ur.taller_id = revisiones_mecanico.taller_id AND ur.role = 'dueno'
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

CREATE OR REPLACE FUNCTION public.validar_revision_mecanico_relaciones()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF NEW.vehiculo_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.vehiculos v
    WHERE v.id = NEW.vehiculo_id AND v.taller_id = NEW.taller_id
  ) THEN
    RAISE EXCEPTION 'El vehículo no pertenece a este taller' USING ERRCODE = '23503';
  END IF;

  IF NEW.orden_id IS NOT NULL AND (
    NEW.vehiculo_id IS NULL OR NOT EXISTS (
      SELECT 1 FROM public.ordenes_trabajo o
      WHERE o.id = NEW.orden_id
        AND o.taller_id = NEW.taller_id
        AND o.vehiculo_id = NEW.vehiculo_id
    )
  ) THEN
    RAISE EXCEPTION 'La orden no corresponde al vehículo y taller' USING ERRCODE = '23503';
  END IF;
  RETURN NEW;
END;
$$;

COMMENT ON COLUMN public.revisiones_mecanico.vehiculo_id IS
  'NULL identifica una hoja rápida de ingreso que todavía no está vinculada a un vehículo registrado.';
COMMENT ON COLUMN public.revisiones_mecanico.datos_cedula IS
  'Datos OCR extraídos de la cédula; deben ser revisados por el taller antes de crear o actualizar un vehículo.';
