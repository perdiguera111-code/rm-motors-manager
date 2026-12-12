-- Herramientas de trabajo del mecánico: mediciones, tiempos y checklist de entrega.
-- Migración aditiva; no altera órdenes, stock ni presupuestos existentes.

CREATE TABLE IF NOT EXISTS public.mediciones_tecnicas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  taller_id uuid NOT NULL DEFAULT public.mi_taller_id() REFERENCES public.talleres(id) ON DELETE CASCADE,
  vehiculo_id uuid NOT NULL REFERENCES public.vehiculos(id) ON DELETE RESTRICT,
  orden_id uuid REFERENCES public.ordenes_trabajo(id) ON DELETE SET NULL,
  sistema text NOT NULL CHECK (length(trim(sistema)) BETWEEN 2 AND 100),
  magnitud text NOT NULL CHECK (length(trim(magnitud)) BETWEEN 2 AND 100),
  valor numeric(16,5) NOT NULL,
  unidad text NOT NULL CHECK (length(trim(unidad)) BETWEEN 1 AND 24),
  condicion text NOT NULL DEFAULT 'contacto apagado' CHECK (length(trim(condicion)) <= 160),
  observaciones text CHECK (observaciones IS NULL OR length(observaciones) <= 2000),
  registrado_por uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mediciones_tecnicas_taller_fecha_idx ON public.mediciones_tecnicas(taller_id, created_at DESC);
CREATE INDEX IF NOT EXISTS mediciones_tecnicas_vehiculo_fecha_idx ON public.mediciones_tecnicas(vehiculo_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.tiempos_orden (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  taller_id uuid NOT NULL DEFAULT public.mi_taller_id() REFERENCES public.talleres(id) ON DELETE CASCADE,
  orden_id uuid NOT NULL REFERENCES public.ordenes_trabajo(id) ON DELETE CASCADE,
  vehiculo_id uuid NOT NULL REFERENCES public.vehiculos(id) ON DELETE RESTRICT,
  mecanico_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE RESTRICT,
  tarea text NOT NULL CHECK (length(trim(tarea)) BETWEEN 3 AND 300),
  inicio timestamptz NOT NULL,
  fin timestamptz NOT NULL,
  duracion_minutos integer GENERATED ALWAYS AS (GREATEST(0, CEIL(EXTRACT(EPOCH FROM (fin - inicio)) / 60)::integer)) STORED,
  observaciones text CHECK (observaciones IS NULL OR length(observaciones) <= 1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT tiempos_orden_intervalo_valido CHECK (fin > inicio AND fin - inicio <= interval '24 hours')
);
CREATE INDEX IF NOT EXISTS tiempos_orden_taller_fecha_idx ON public.tiempos_orden(taller_id, inicio DESC);
CREATE INDEX IF NOT EXISTS tiempos_orden_orden_idx ON public.tiempos_orden(orden_id, inicio DESC);

CREATE TABLE IF NOT EXISTS public.checklists_entrega (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  taller_id uuid NOT NULL DEFAULT public.mi_taller_id() REFERENCES public.talleres(id) ON DELETE CASCADE,
  orden_id uuid NOT NULL REFERENCES public.ordenes_trabajo(id) ON DELETE CASCADE,
  vehiculo_id uuid NOT NULL REFERENCES public.vehiculos(id) ON DELETE RESTRICT,
  items jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(items) = 'array'),
  observaciones text CHECK (observaciones IS NULL OR length(observaciones) <= 3000),
  verificado_por uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE RESTRICT,
  completado boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS checklists_entrega_orden_fecha_idx ON public.checklists_entrega(orden_id, created_at DESC);

ALTER TABLE public.mediciones_tecnicas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tiempos_orden ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.checklists_entrega ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.mediciones_tecnicas TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tiempos_orden TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.checklists_entrega TO authenticated;
GRANT ALL ON public.mediciones_tecnicas, public.tiempos_orden, public.checklists_entrega TO service_role;

DROP POLICY IF EXISTS "Taller ve mediciones tecnicas" ON public.mediciones_tecnicas;
CREATE POLICY "Taller ve mediciones tecnicas" ON public.mediciones_tecnicas FOR SELECT TO authenticated
USING (taller_id = public.mi_taller_id());
DROP POLICY IF EXISTS "Taller registra mediciones tecnicas" ON public.mediciones_tecnicas;
CREATE POLICY "Taller registra mediciones tecnicas" ON public.mediciones_tecnicas FOR INSERT TO authenticated
WITH CHECK (
  taller_id = public.mi_taller_id() AND registrado_por = auth.uid()
  AND EXISTS (SELECT 1 FROM public.vehiculos v WHERE v.id = vehiculo_id AND v.taller_id = mediciones_tecnicas.taller_id)
  AND (orden_id IS NULL OR EXISTS (SELECT 1 FROM public.ordenes_trabajo o WHERE o.id = orden_id AND o.taller_id = mediciones_tecnicas.taller_id AND o.vehiculo_id = mediciones_tecnicas.vehiculo_id))
);
DROP POLICY IF EXISTS "Taller actualiza mediciones tecnicas" ON public.mediciones_tecnicas;
CREATE POLICY "Taller actualiza mediciones tecnicas" ON public.mediciones_tecnicas FOR UPDATE TO authenticated
USING (taller_id = public.mi_taller_id()) WITH CHECK (taller_id = public.mi_taller_id() AND registrado_por = auth.uid());
DROP POLICY IF EXISTS "Taller elimina mediciones tecnicas" ON public.mediciones_tecnicas;
CREATE POLICY "Taller elimina mediciones tecnicas" ON public.mediciones_tecnicas FOR DELETE TO authenticated
USING (taller_id = public.mi_taller_id() AND registrado_por = auth.uid());

DROP POLICY IF EXISTS "Taller ve tiempos de orden" ON public.tiempos_orden;
CREATE POLICY "Taller ve tiempos de orden" ON public.tiempos_orden FOR SELECT TO authenticated
USING (taller_id = public.mi_taller_id());
DROP POLICY IF EXISTS "Taller registra sus tiempos" ON public.tiempos_orden;
CREATE POLICY "Taller registra sus tiempos" ON public.tiempos_orden FOR INSERT TO authenticated
WITH CHECK (
  taller_id = public.mi_taller_id() AND mecanico_id = auth.uid()
  AND EXISTS (SELECT 1 FROM public.ordenes_trabajo o WHERE o.id = orden_id AND o.taller_id = tiempos_orden.taller_id AND o.vehiculo_id = tiempos_orden.vehiculo_id)
);
DROP POLICY IF EXISTS "Taller elimina sus tiempos" ON public.tiempos_orden;
CREATE POLICY "Taller elimina sus tiempos" ON public.tiempos_orden FOR DELETE TO authenticated
USING (taller_id = public.mi_taller_id() AND mecanico_id = auth.uid());

DROP POLICY IF EXISTS "Taller ve checklists entrega" ON public.checklists_entrega;
CREATE POLICY "Taller ve checklists entrega" ON public.checklists_entrega FOR SELECT TO authenticated
USING (taller_id = public.mi_taller_id());
DROP POLICY IF EXISTS "Taller crea checklists entrega" ON public.checklists_entrega;
CREATE POLICY "Taller crea checklists entrega" ON public.checklists_entrega FOR INSERT TO authenticated
WITH CHECK (
  taller_id = public.mi_taller_id() AND verificado_por = auth.uid()
  AND EXISTS (SELECT 1 FROM public.ordenes_trabajo o WHERE o.id = orden_id AND o.taller_id = checklists_entrega.taller_id AND o.vehiculo_id = checklists_entrega.vehiculo_id)
);
DROP POLICY IF EXISTS "Taller actualiza checklists entrega" ON public.checklists_entrega;
CREATE POLICY "Taller actualiza checklists entrega" ON public.checklists_entrega FOR UPDATE TO authenticated
USING (taller_id = public.mi_taller_id() AND verificado_por = auth.uid()) WITH CHECK (
  taller_id = public.mi_taller_id() AND verificado_por = auth.uid()
  AND EXISTS (SELECT 1 FROM public.ordenes_trabajo o WHERE o.id = orden_id AND o.taller_id = checklists_entrega.taller_id AND o.vehiculo_id = checklists_entrega.vehiculo_id)
);

COMMENT ON TABLE public.mediciones_tecnicas IS 'Mediciones técnicas estructuradas vinculadas a vehículo y opcionalmente a una orden.';
COMMENT ON TABLE public.tiempos_orden IS 'Registro de tiempo de trabajo por orden y usuario mecánico.';
COMMENT ON TABLE public.checklists_entrega IS 'Lista de verificación de calidad antes de entregar un vehículo.';

-- Validación defensiva de relaciones para impedir vincular datos entre talleres.
CREATE OR REPLACE FUNCTION public.validar_relaciones_herramientas_mecanico()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.vehiculos v
    WHERE v.id = NEW.vehiculo_id AND v.taller_id = NEW.taller_id
  ) THEN
    RAISE EXCEPTION 'El vehículo no pertenece a este taller' USING ERRCODE = '23503';
  END IF;

  IF TG_TABLE_NAME = 'mediciones_tecnicas' AND NEW.orden_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.ordenes_trabajo o
      WHERE o.id = NEW.orden_id AND o.taller_id = NEW.taller_id AND o.vehiculo_id = NEW.vehiculo_id
    ) THEN
      RAISE EXCEPTION 'La orden no corresponde al vehículo y taller' USING ERRCODE = '23503';
    END IF;
  ELSIF TG_TABLE_NAME IN ('tiempos_orden', 'checklists_entrega') THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.ordenes_trabajo o
      WHERE o.id = NEW.orden_id AND o.taller_id = NEW.taller_id AND o.vehiculo_id = NEW.vehiculo_id
    ) THEN
      RAISE EXCEPTION 'La orden no corresponde al vehículo y taller' USING ERRCODE = '23503';
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'checklists_entrega' THEN
    NEW.updated_at := now();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS mediciones_tecnicas_validar_relaciones ON public.mediciones_tecnicas;
CREATE TRIGGER mediciones_tecnicas_validar_relaciones
BEFORE INSERT OR UPDATE OF taller_id, vehiculo_id, orden_id ON public.mediciones_tecnicas
FOR EACH ROW EXECUTE FUNCTION public.validar_relaciones_herramientas_mecanico();

DROP TRIGGER IF EXISTS tiempos_orden_validar_relaciones ON public.tiempos_orden;
CREATE TRIGGER tiempos_orden_validar_relaciones
BEFORE INSERT OR UPDATE OF taller_id, vehiculo_id, orden_id ON public.tiempos_orden
FOR EACH ROW EXECUTE FUNCTION public.validar_relaciones_herramientas_mecanico();

DROP TRIGGER IF EXISTS checklists_entrega_validar_relaciones ON public.checklists_entrega;
CREATE TRIGGER checklists_entrega_validar_relaciones
BEFORE INSERT OR UPDATE OF taller_id, vehiculo_id, orden_id ON public.checklists_entrega
FOR EACH ROW EXECUTE FUNCTION public.validar_relaciones_herramientas_mecanico();

DROP TRIGGER IF EXISTS checklists_entrega_updated_at ON public.checklists_entrega;
CREATE TRIGGER checklists_entrega_updated_at
BEFORE UPDATE ON public.checklists_entrega
FOR EACH ROW EXECUTE FUNCTION public.validar_relaciones_herramientas_mecanico();

REVOKE ALL ON FUNCTION public.validar_relaciones_herramientas_mecanico() FROM PUBLIC, anon, authenticated;
