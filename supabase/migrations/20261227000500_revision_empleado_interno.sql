-- Asocia la hoja de revisión con un empleado interno sin requerir una cuenta de usuario.
ALTER TABLE public.revisiones_mecanico
  ADD COLUMN IF NOT EXISTS empleado_taller_id uuid
  REFERENCES public.empleados_taller(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS revisiones_mecanico_empleado_idx
  ON public.revisiones_mecanico(taller_id, empleado_taller_id)
  WHERE empleado_taller_id IS NOT NULL;
