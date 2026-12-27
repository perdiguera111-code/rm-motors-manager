ALTER TABLE public.empleados_taller
  ADD COLUMN IF NOT EXISTS sueldo_mensual numeric(14,2),
  ADD COLUMN IF NOT EXISTS frecuencia_pago text NOT NULL DEFAULT 'mensual',
  ADD COLUMN IF NOT EXISTS fecha_ingreso date;

ALTER TABLE public.empleados_taller DROP CONSTRAINT IF EXISTS empleados_taller_frecuencia_pago_check;
ALTER TABLE public.empleados_taller ADD CONSTRAINT empleados_taller_frecuencia_pago_check CHECK (frecuencia_pago IN ('mensual','quincenal','semanal','diario'));

CREATE TABLE IF NOT EXISTS public.empleados_sueldos_historial (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  taller_id uuid NOT NULL REFERENCES public.talleres(id) ON DELETE CASCADE,
  empleado_id uuid NOT NULL REFERENCES public.empleados_taller(id) ON DELETE CASCADE,
  sueldo_mensual numeric(14,2) NOT NULL CHECK (sueldo_mensual > 0),
  vigente_desde date NOT NULL DEFAULT current_date,
  registrado_por uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  creado_en timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT empleados_sueldos_historial_empleado_fecha_unique UNIQUE (empleado_id, vigente_desde)
);
CREATE INDEX IF NOT EXISTS empleados_sueldos_historial_semestre_idx ON public.empleados_sueldos_historial(taller_id, empleado_id, vigente_desde DESC);
ALTER TABLE public.empleados_sueldos_historial ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Dueños ven historial salarial" ON public.empleados_sueldos_historial;
CREATE POLICY "Dueños ven historial salarial" ON public.empleados_sueldos_historial FOR SELECT TO authenticated USING (taller_id = (SELECT public.mi_taller_id()) AND (SELECT public.has_role((SELECT auth.uid()), taller_id, 'dueno'::public.rol_taller)));
DROP POLICY IF EXISTS "Dueños administran historial salarial" ON public.empleados_sueldos_historial;
CREATE POLICY "Dueños administran historial salarial" ON public.empleados_sueldos_historial FOR ALL TO authenticated USING (taller_id = (SELECT public.mi_taller_id()) AND (SELECT public.has_role((SELECT auth.uid()), taller_id, 'dueno'::public.rol_taller))) WITH CHECK (taller_id = (SELECT public.mi_taller_id()) AND (SELECT public.has_role((SELECT auth.uid()), taller_id, 'dueno'::public.rol_taller)));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.empleados_sueldos_historial TO authenticated;

ALTER TABLE public.movimientos_caja ADD COLUMN IF NOT EXISTS empleado_id uuid REFERENCES public.empleados_taller(id) ON DELETE SET NULL, ADD COLUMN IF NOT EXISTS categoria_egreso text;
ALTER TABLE public.movimientos_caja DROP CONSTRAINT IF EXISTS movimientos_caja_categoria_egreso_check;
ALTER TABLE public.movimientos_caja ADD CONSTRAINT movimientos_caja_categoria_egreso_check CHECK (categoria_egreso IS NULL OR categoria_egreso IN ('sueldo','aguinaldo','otro'));
CREATE INDEX IF NOT EXISTS movimientos_caja_empleado_fecha_idx ON public.movimientos_caja(taller_id, empleado_id, fecha DESC) WHERE empleado_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.validar_empleado_movimiento_caja()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.empleado_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.empleados_taller e WHERE e.id = NEW.empleado_id AND e.taller_id = NEW.taller_id) THEN
    RAISE EXCEPTION 'El empleado seleccionado no pertenece a este taller';
  END IF;
  IF NEW.categoria_egreso IN ('sueldo','aguinaldo') AND (NEW.tipo <> 'egreso' OR NEW.empleado_id IS NULL) THEN
    RAISE EXCEPTION 'Los pagos de sueldo y aguinaldo deben ser egresos asociados a un empleado';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS movimientos_caja_validar_empleado ON public.movimientos_caja;
CREATE TRIGGER movimientos_caja_validar_empleado BEFORE INSERT OR UPDATE OF taller_id, tipo, empleado_id, categoria_egreso ON public.movimientos_caja FOR EACH ROW EXECUTE FUNCTION public.validar_empleado_movimiento_caja();

CREATE OR REPLACE FUNCTION public.registrar_historial_sueldo_empleado()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE v_vigente_desde date;
BEGIN
  IF NEW.sueldo_mensual IS NOT NULL AND (TG_OP = 'INSERT' OR OLD.sueldo_mensual IS DISTINCT FROM NEW.sueldo_mensual) THEN
    v_vigente_desde := CASE WHEN TG_OP = 'INSERT' THEN coalesce(NEW.fecha_ingreso, current_date) ELSE current_date END;
    INSERT INTO public.empleados_sueldos_historial (taller_id, empleado_id, sueldo_mensual, vigente_desde, registrado_por)
    VALUES (NEW.taller_id, NEW.id, NEW.sueldo_mensual, v_vigente_desde, (SELECT auth.uid()))
    ON CONFLICT (empleado_id, vigente_desde) DO UPDATE SET sueldo_mensual = EXCLUDED.sueldo_mensual, registrado_por = EXCLUDED.registrado_por;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS empleados_taller_registrar_historial_sueldo ON public.empleados_taller;
CREATE TRIGGER empleados_taller_registrar_historial_sueldo AFTER INSERT OR UPDATE OF sueldo_mensual ON public.empleados_taller FOR EACH ROW EXECUTE FUNCTION public.registrar_historial_sueldo_empleado();
