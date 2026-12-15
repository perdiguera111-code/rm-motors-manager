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
