CREATE INDEX IF NOT EXISTS turnos_activos_vehiculo_fecha_idx
  ON public.turnos (taller_id, vehiculo_id, fecha_hora)
  WHERE vehiculo_id IS NOT NULL
    AND estado IN ('pendiente', 'reservado', 'confirmado', 'en_curso');

CREATE OR REPLACE FUNCTION public.validar_disponibilidad_turno()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.vehiculo_id IS NULL
     OR NEW.estado NOT IN ('pendiente', 'reservado', 'confirmado', 'en_curso') THEN
    RETURN NEW;
  END IF;

  PERFORM pg_advisory_xact_lock(
    hashtextextended(NEW.taller_id::text || ':' || NEW.vehiculo_id::text, 0)
  );

  IF NOT EXISTS (
    SELECT 1
    FROM public.vehiculos v
    WHERE v.id = NEW.vehiculo_id
      AND v.taller_id = NEW.taller_id
  ) THEN
    RAISE EXCEPTION 'El vehículo no pertenece a este taller'
      USING ERRCODE = '23503';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.turnos t
    WHERE t.taller_id = NEW.taller_id
      AND t.vehiculo_id = NEW.vehiculo_id
      AND t.id <> NEW.id
      AND t.estado IN ('pendiente', 'reservado', 'confirmado', 'en_curso')
      AND t.fecha_hora < NEW.fecha_hora + interval '60 minutes'
      AND NEW.fecha_hora < t.fecha_hora + interval '60 minutes'
  ) THEN
    RAISE EXCEPTION 'Ese vehículo ya tiene un turno que se superpone'
      USING ERRCODE = '23P01';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS turnos_validar_disponibilidad ON public.turnos;
CREATE TRIGGER turnos_validar_disponibilidad
  BEFORE INSERT OR UPDATE OF taller_id, vehiculo_id, fecha_hora, estado
  ON public.turnos
  FOR EACH ROW
  EXECUTE FUNCTION public.validar_disponibilidad_turno();

REVOKE ALL ON FUNCTION public.validar_disponibilidad_turno() FROM PUBLIC, anon, authenticated;
