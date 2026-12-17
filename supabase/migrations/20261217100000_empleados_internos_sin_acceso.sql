-- Empleados internos sin cuenta: no generan invitaciones ni consumen accesos.
CREATE TABLE IF NOT EXISTS public.empleados_taller (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  taller_id uuid NOT NULL REFERENCES public.talleres(id) ON DELETE CASCADE,
  nombre text NOT NULL CHECK (length(trim(nombre)) BETWEEN 2 AND 80),
  apellido text CHECK (apellido IS NULL OR length(trim(apellido)) <= 80),
  especialidad text CHECK (especialidad IS NULL OR length(trim(especialidad)) <= 160),
  activo boolean NOT NULL DEFAULT true,
  creado_por uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE RESTRICT,
  creado_en timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, taller_id)
);

CREATE INDEX IF NOT EXISTS empleados_taller_activos_idx
  ON public.empleados_taller(taller_id, activo, nombre, apellido);

ALTER TABLE public.empleados_taller ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.empleados_taller FROM anon;
GRANT SELECT, INSERT, UPDATE ON public.empleados_taller TO authenticated;
GRANT ALL ON public.empleados_taller TO service_role;

DROP POLICY IF EXISTS "Integrantes ven empleados internos de su sucursal" ON public.empleados_taller;
CREATE POLICY "Integrantes ven empleados internos de su sucursal"
  ON public.empleados_taller FOR SELECT TO authenticated
  USING (taller_id = public.mi_taller_id());

DROP POLICY IF EXISTS "Dueños administran empleados internos" ON public.empleados_taller;
CREATE POLICY "Dueños administran empleados internos"
  ON public.empleados_taller FOR INSERT TO authenticated
  WITH CHECK (
    taller_id = public.mi_taller_id()
    AND creado_por = auth.uid()
    AND public.has_role(auth.uid(), taller_id, 'dueno'::public.rol_taller)
  );

DROP POLICY IF EXISTS "Dueños actualizan empleados internos" ON public.empleados_taller;
CREATE POLICY "Dueños actualizan empleados internos"
  ON public.empleados_taller FOR UPDATE TO authenticated
  USING (
    taller_id = public.mi_taller_id()
    AND public.has_role(auth.uid(), taller_id, 'dueno'::public.rol_taller)
  )
  WITH CHECK (
    taller_id = public.mi_taller_id()
    AND public.has_role(auth.uid(), taller_id, 'dueno'::public.rol_taller)
  );

ALTER TABLE public.ordenes_trabajo
  ADD COLUMN IF NOT EXISTS empleado_taller_id uuid;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'ordenes_trabajo_empleado_taller_fk'
      AND conrelid = 'public.ordenes_trabajo'::regclass
  ) THEN
    ALTER TABLE public.ordenes_trabajo
      ADD CONSTRAINT ordenes_trabajo_empleado_taller_fk
      FOREIGN KEY (empleado_taller_id, taller_id)
      REFERENCES public.empleados_taller(id, taller_id)
      ON DELETE RESTRICT;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS ordenes_trabajo_empleado_taller_idx
  ON public.ordenes_trabajo(taller_id, empleado_taller_id)
  WHERE empleado_taller_id IS NOT NULL;

COMMENT ON TABLE public.empleados_taller IS
  'Registro interno de personal. No representa una cuenta de usuario ni concede acceso a la plataforma.';
COMMENT ON COLUMN public.ordenes_trabajo.empleado_taller_id IS
  'Empleado interno asignado a la orden, incluso si no tiene cuenta de acceso.';
