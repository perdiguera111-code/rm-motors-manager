-- Identificación declarada del mecánico que completa una hoja por enlace privado.
ALTER TABLE public.revisiones_mecanico
  ADD COLUMN IF NOT EXISTS mecanico_nombre text;

ALTER TABLE public.revisiones_mecanico
  DROP CONSTRAINT IF EXISTS revisiones_mecanico_nombre_check;
ALTER TABLE public.revisiones_mecanico
  ADD CONSTRAINT revisiones_mecanico_nombre_check
  CHECK (mecanico_nombre IS NULL OR length(trim(mecanico_nombre)) BETWEEN 2 AND 100);

COMMENT ON COLUMN public.revisiones_mecanico.mecanico_nombre IS
  'Nombre o identificación de trabajo declarada por el mecánico externo al enviar la revisión.';
