CREATE TABLE IF NOT EXISTS public.diagnosticos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  taller_id uuid NOT NULL DEFAULT public.mi_taller_id() REFERENCES public.talleres(id) ON DELETE CASCADE,
  vehiculo_id uuid NOT NULL REFERENCES public.vehiculos(id) ON DELETE RESTRICT,
  orden_id uuid REFERENCES public.ordenes_trabajo(id) ON DELETE SET NULL,
  kilometraje integer CHECK (kilometraje IS NULL OR kilometraje >= 0),
  sistema text NOT NULL DEFAULT 'General' CHECK (length(trim(sistema)) BETWEEN 2 AND 100),
  sintomas text NOT NULL CHECK (length(trim(sintomas)) BETWEEN 3 AND 5000),
  codigos_dtc jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(codigos_dtc) = 'array'),
  datos_registrados jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(datos_registrados) = 'array'),
  pruebas_realizadas text,
  diagnostico text,
  recomendacion text,
  estado text NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador', 'confirmado', 'resuelto')),
  creado_por uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS diagnosticos_taller_fecha_idx
  ON public.diagnosticos(taller_id, created_at DESC);
CREATE INDEX IF NOT EXISTS diagnosticos_vehiculo_fecha_idx
  ON public.diagnosticos(vehiculo_id, created_at DESC);
CREATE INDEX IF NOT EXISTS diagnosticos_orden_idx
  ON public.diagnosticos(orden_id) WHERE orden_id IS NOT NULL;

ALTER TABLE public.diagnosticos ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.diagnosticos TO authenticated;
GRANT ALL ON public.diagnosticos TO service_role;

DROP POLICY IF EXISTS "Taller ve diagnosticos propios" ON public.diagnosticos;
CREATE POLICY "Taller ve diagnosticos propios"
  ON public.diagnosticos FOR SELECT TO authenticated
  USING (taller_id = public.mi_taller_id());
DROP POLICY IF EXISTS "Taller crea diagnosticos propios" ON public.diagnosticos;
CREATE POLICY "Taller crea diagnosticos propios"
  ON public.diagnosticos FOR INSERT TO authenticated
  WITH CHECK (
    taller_id = public.mi_taller_id()
    AND EXISTS (SELECT 1 FROM public.vehiculos v WHERE v.id = vehiculo_id AND v.taller_id = diagnosticos.taller_id)
  );
DROP POLICY IF EXISTS "Taller edita diagnosticos propios" ON public.diagnosticos;
CREATE POLICY "Taller edita diagnosticos propios"
  ON public.diagnosticos FOR UPDATE TO authenticated
  USING (taller_id = public.mi_taller_id())
  WITH CHECK (
    taller_id = public.mi_taller_id()
    AND EXISTS (SELECT 1 FROM public.vehiculos v WHERE v.id = vehiculo_id AND v.taller_id = diagnosticos.taller_id)
  );
DROP POLICY IF EXISTS "Taller borra diagnosticos propios" ON public.diagnosticos;
CREATE POLICY "Taller borra diagnosticos propios"
  ON public.diagnosticos FOR DELETE TO authenticated
  USING (taller_id = public.mi_taller_id());

CREATE OR REPLACE FUNCTION public.validar_relaciones_diagnostico()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.vehiculos v
    WHERE v.id = NEW.vehiculo_id AND v.taller_id = NEW.taller_id
  ) THEN
    RAISE EXCEPTION 'El vehículo no pertenece a este taller'
      USING ERRCODE = '23503';
  END IF;
  IF NEW.orden_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.ordenes_trabajo o
    WHERE o.id = NEW.orden_id AND o.taller_id = NEW.taller_id
      AND o.vehiculo_id = NEW.vehiculo_id
  ) THEN
    RAISE EXCEPTION 'La orden debe pertenecer al mismo taller y vehículo'
      USING ERRCODE = '23503';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS diagnosticos_validar_relaciones ON public.diagnosticos;
CREATE TRIGGER diagnosticos_validar_relaciones
  BEFORE INSERT OR UPDATE OF taller_id, vehiculo_id, orden_id
  ON public.diagnosticos
  FOR EACH ROW EXECUTE FUNCTION public.validar_relaciones_diagnostico();

REVOKE ALL ON FUNCTION public.validar_relaciones_diagnostico() FROM PUBLIC, anon, authenticated;
