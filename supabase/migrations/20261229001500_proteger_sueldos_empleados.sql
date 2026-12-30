-- Los integrantes pueden consultar los datos operativos de empleados, pero no los sueldos.
REVOKE SELECT ON TABLE public.empleados_taller FROM authenticated;
GRANT SELECT (id, taller_id, nombre, apellido, especialidad, activo, creado_en)
  ON TABLE public.empleados_taller TO authenticated;

CREATE OR REPLACE FUNCTION public.listar_empleados_internos_admin()
RETURNS TABLE (
  id uuid,
  nombre text,
  apellido text,
  especialidad text,
  activo boolean,
  creado_en timestamptz,
  sueldo_mensual numeric,
  frecuencia_pago text,
  fecha_ingreso date
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_taller uuid := public.mi_taller_id();
BEGIN
  IF auth.uid() IS NULL OR v_taller IS NULL
     OR NOT public.has_role(auth.uid(), v_taller, 'dueno'::public.rol_taller) THEN
    RAISE EXCEPTION 'No autorizado para consultar datos salariales'
      USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT e.id, e.nombre, e.apellido, e.especialidad, e.activo, e.creado_en,
         e.sueldo_mensual, e.frecuencia_pago, e.fecha_ingreso
  FROM public.empleados_taller e
  WHERE e.taller_id = v_taller
  ORDER BY e.nombre, e.apellido, e.id;
END;
$function$;

REVOKE ALL ON FUNCTION public.listar_empleados_internos_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.listar_empleados_internos_admin() TO authenticated;
