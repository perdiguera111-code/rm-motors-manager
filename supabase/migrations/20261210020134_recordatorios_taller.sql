CREATE TABLE IF NOT EXISTS public.recordatorios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  taller_id uuid NOT NULL DEFAULT public.mi_taller_id() REFERENCES public.talleres(id) ON DELETE CASCADE,
  tipo text NOT NULL DEFAULT 'otro' CHECK (tipo IN ('mantenimiento', 'turno', 'seguimiento', 'otro')),
  titulo text NOT NULL CHECK (length(trim(titulo)) BETWEEN 3 AND 160),
  descripcion text CHECK (descripcion IS NULL OR length(descripcion) <= 3000),
  programado_para timestamptz NOT NULL,
  estado text NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'completado', 'cancelado')),
  cliente_id uuid REFERENCES public.clientes(id) ON DELETE SET NULL,
  vehiculo_id uuid REFERENCES public.vehiculos(id) ON DELETE SET NULL,
  orden_id uuid REFERENCES public.ordenes_trabajo(id) ON DELETE SET NULL,
  creado_por uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  completado_en timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS recordatorios_taller_fecha_idx
  ON public.recordatorios(taller_id, programado_para)
  WHERE estado = 'pendiente';
CREATE INDEX IF NOT EXISTS recordatorios_vehiculo_idx
  ON public.recordatorios(vehiculo_id) WHERE vehiculo_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS recordatorios_orden_idx
  ON public.recordatorios(orden_id) WHERE orden_id IS NOT NULL;

ALTER TABLE public.recordatorios ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.recordatorios TO authenticated;
GRANT ALL ON public.recordatorios TO service_role;

DROP POLICY IF EXISTS "Taller ve recordatorios propios" ON public.recordatorios;
CREATE POLICY "Taller ve recordatorios propios"
  ON public.recordatorios FOR SELECT TO authenticated
  USING (taller_id = public.mi_taller_id());
DROP POLICY IF EXISTS "Taller crea recordatorios propios" ON public.recordatorios;
CREATE POLICY "Taller crea recordatorios propios"
  ON public.recordatorios FOR INSERT TO authenticated
  WITH CHECK (taller_id = public.mi_taller_id());
DROP POLICY IF EXISTS "Taller edita recordatorios propios" ON public.recordatorios;
CREATE POLICY "Taller edita recordatorios propios"
  ON public.recordatorios FOR UPDATE TO authenticated
  USING (taller_id = public.mi_taller_id())
  WITH CHECK (taller_id = public.mi_taller_id());
DROP POLICY IF EXISTS "Taller borra recordatorios propios" ON public.recordatorios;
CREATE POLICY "Taller borra recordatorios propios"
  ON public.recordatorios FOR DELETE TO authenticated
  USING (taller_id = public.mi_taller_id());

CREATE OR REPLACE FUNCTION public.validar_relaciones_recordatorio()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.cliente_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.clientes c
    WHERE c.id = NEW.cliente_id AND c.taller_id = NEW.taller_id
  ) THEN
    RAISE EXCEPTION 'El cliente no pertenece a este taller' USING ERRCODE = '23503';
  END IF;
  IF NEW.vehiculo_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.vehiculos v
    WHERE v.id = NEW.vehiculo_id AND v.taller_id = NEW.taller_id
  ) THEN
    RAISE EXCEPTION 'El vehículo no pertenece a este taller' USING ERRCODE = '23503';
  END IF;
  IF NEW.orden_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.ordenes_trabajo o
    WHERE o.id = NEW.orden_id AND o.taller_id = NEW.taller_id
      AND (NEW.vehiculo_id IS NULL OR o.vehiculo_id = NEW.vehiculo_id)
  ) THEN
    RAISE EXCEPTION 'La orden no pertenece a este taller o vehículo' USING ERRCODE = '23503';
  END IF;
  IF NEW.estado = 'completado' AND (TG_OP = 'INSERT' OR OLD.estado IS DISTINCT FROM 'completado') THEN
    NEW.completado_en := now();
  ELSIF NEW.estado <> 'completado' THEN
    NEW.completado_en := NULL;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS recordatorios_validar_relaciones ON public.recordatorios;
CREATE TRIGGER recordatorios_validar_relaciones
  BEFORE INSERT OR UPDATE ON public.recordatorios
  FOR EACH ROW EXECUTE FUNCTION public.validar_relaciones_recordatorio();

REVOKE ALL ON FUNCTION public.validar_relaciones_recordatorio() FROM PUBLIC, anon, authenticated;
