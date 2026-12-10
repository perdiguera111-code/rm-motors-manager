-- Perfil visible del mecánico y trazabilidad de autoría dentro del taller.
CREATE TABLE IF NOT EXISTS public.mecanicos_perfiles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  taller_id uuid NOT NULL DEFAULT public.mi_taller_id() REFERENCES public.talleres(id) ON DELETE CASCADE,
  nombre_visible text NOT NULL CHECK (length(trim(nombre_visible)) BETWEEN 2 AND 100),
  especialidad text CHECK (especialidad IS NULL OR length(especialidad) <= 160),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mecanicos_perfiles_taller_idx ON public.mecanicos_perfiles(taller_id, nombre_visible);

ALTER TABLE public.mecanicos_perfiles ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON public.mecanicos_perfiles TO authenticated;
GRANT ALL ON public.mecanicos_perfiles TO service_role;

DROP POLICY IF EXISTS "Taller consulta perfiles mecanicos" ON public.mecanicos_perfiles;
CREATE POLICY "Taller consulta perfiles mecanicos" ON public.mecanicos_perfiles
FOR SELECT TO authenticated USING (taller_id = public.mi_taller_id());

DROP POLICY IF EXISTS "Mecanico crea su perfil" ON public.mecanicos_perfiles;
CREATE POLICY "Mecanico crea su perfil" ON public.mecanicos_perfiles
FOR INSERT TO authenticated WITH CHECK (
  user_id = auth.uid() AND taller_id = public.mi_taller_id()
);

DROP POLICY IF EXISTS "Mecanico actualiza su perfil" ON public.mecanicos_perfiles;
CREATE POLICY "Mecanico actualiza su perfil" ON public.mecanicos_perfiles
FOR UPDATE TO authenticated USING (
  user_id = auth.uid() AND taller_id = public.mi_taller_id()
) WITH CHECK (
  user_id = auth.uid() AND taller_id = public.mi_taller_id()
);

CREATE OR REPLACE FUNCTION public.actualizar_perfil_mecanico_timestamp()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS mecanicos_perfiles_updated_at ON public.mecanicos_perfiles;
CREATE TRIGGER mecanicos_perfiles_updated_at
BEFORE UPDATE ON public.mecanicos_perfiles
FOR EACH ROW EXECUTE FUNCTION public.actualizar_perfil_mecanico_timestamp();
REVOKE ALL ON FUNCTION public.actualizar_perfil_mecanico_timestamp() FROM PUBLIC, anon, authenticated;

COMMENT ON TABLE public.mecanicos_perfiles IS 'Nombre visible y especialidad declarada por cada usuario mecánico del taller; no contiene credenciales.';
