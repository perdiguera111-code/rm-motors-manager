CREATE OR REPLACE FUNCTION public.registrar_historial_sueldo_empleado()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_vigente_desde date;
BEGIN
  IF NEW.sueldo_mensual IS NOT NULL
     AND (TG_OP = 'INSERT' OR OLD.sueldo_mensual IS DISTINCT FROM NEW.sueldo_mensual) THEN
    v_vigente_desde := CASE
      WHEN TG_OP = 'INSERT' OR OLD.sueldo_mensual IS NULL THEN coalesce(NEW.fecha_ingreso, current_date)
      ELSE current_date
    END;
    INSERT INTO public.empleados_sueldos_historial
      (taller_id, empleado_id, sueldo_mensual, vigente_desde, registrado_por)
    VALUES
      (NEW.taller_id, NEW.id, NEW.sueldo_mensual, v_vigente_desde, (SELECT auth.uid()))
    ON CONFLICT (empleado_id, vigente_desde)
    DO UPDATE SET sueldo_mensual = EXCLUDED.sueldo_mensual,
                  registrado_por = EXCLUDED.registrado_por;
  END IF;
  RETURN NEW;
END;
$$;