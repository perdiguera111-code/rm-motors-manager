-- Permite actualizar órdenes antiguas con mecánico legado sin exigir que se reasigne.
-- La validación de pertenencia del mecánico se ejecuta cuando ese vínculo cambia,
-- no cuando sólo se sincronizan cliente, vehículo o importes desde un presupuesto.
CREATE OR REPLACE FUNCTION public.validar_relaciones_mismo_taller()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_TABLE_NAME = 'vehiculos' THEN
    IF NEW.cliente_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.clientes c
      WHERE c.id = NEW.cliente_id AND c.taller_id = NEW.taller_id
    ) THEN RAISE EXCEPTION 'El cliente no pertenece a este taller'; END IF;

  ELSIF TG_TABLE_NAME = 'ordenes_trabajo' THEN
    IF NEW.cliente_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.clientes c
      WHERE c.id = NEW.cliente_id AND c.taller_id = NEW.taller_id
    ) THEN RAISE EXCEPTION 'El cliente de la orden no pertenece a este taller'; END IF;
    IF NEW.vehiculo_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.vehiculos v
      WHERE v.id = NEW.vehiculo_id AND v.taller_id = NEW.taller_id
    ) THEN RAISE EXCEPTION 'El vehículo de la orden no pertenece a este taller'; END IF;
    IF (TG_OP = 'INSERT' OR NEW.mecanico_id IS DISTINCT FROM OLD.mecanico_id)
       AND NEW.mecanico_id IS NOT NULL
       AND NOT EXISTS (
         SELECT 1 FROM public.perfiles_usuarios p
         WHERE p.user_id = NEW.mecanico_id AND p.taller_id = NEW.taller_id
       ) THEN RAISE EXCEPTION 'El mecánico no pertenece a este taller'; END IF;

  ELSIF TG_TABLE_NAME = 'orden_items' THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.ordenes_trabajo o
      WHERE o.id = NEW.orden_id AND o.taller_id = NEW.taller_id
    ) THEN RAISE EXCEPTION 'La orden del ítem no pertenece a este taller'; END IF;
    IF NEW.producto_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.stock_productos p
      WHERE p.id = NEW.producto_id AND p.taller_id = NEW.taller_id
    ) THEN RAISE EXCEPTION 'El producto no pertenece a este taller'; END IF;

  ELSIF TG_TABLE_NAME = 'movimientos_caja' THEN
    IF NEW.orden_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.ordenes_trabajo o
      WHERE o.id = NEW.orden_id AND o.taller_id = NEW.taller_id
    ) THEN RAISE EXCEPTION 'La orden del movimiento no pertenece a este taller'; END IF;

  ELSIF TG_TABLE_NAME = 'turnos' THEN
    IF NEW.cliente_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.clientes c
      WHERE c.id = NEW.cliente_id AND c.taller_id = NEW.taller_id
    ) THEN RAISE EXCEPTION 'El cliente del turno no pertenece a este taller'; END IF;
    IF NEW.vehiculo_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.vehiculos v
      WHERE v.id = NEW.vehiculo_id AND v.taller_id = NEW.taller_id
    ) THEN RAISE EXCEPTION 'El vehículo del turno no pertenece a este taller'; END IF;
  END IF;
  RETURN NEW;
END
$function$;

-- La interfaz ya permite pasar de reparación a listo para entregar.
-- Se alinea el trigger de base de datos con esa transición.
CREATE OR REPLACE FUNCTION public.actualizar_fecha_estado_orden()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE _pendientes integer;
BEGIN
  IF NEW.estado IS DISTINCT FROM OLD.estado THEN
    IF NOT (
      (OLD.estado = 'pendiente' AND NEW.estado IN ('recibido','diagnostico','cancelado')) OR
      (OLD.estado = 'recibido' AND NEW.estado IN ('diagnostico','cancelado')) OR
      (OLD.estado = 'diagnostico' AND NEW.estado IN ('esperando_autorizacion','reparacion','esperando_repuestos','cancelado')) OR
      (OLD.estado = 'esperando_autorizacion' AND NEW.estado IN ('diagnostico','reparacion','esperando_repuestos','cancelado')) OR
      (OLD.estado = 'esperando_repuestos' AND NEW.estado IN ('diagnostico','reparacion','cancelado')) OR
      (OLD.estado = 'reparacion' AND NEW.estado IN ('diagnostico','esperando_autorizacion','esperando_repuestos','pruebas','listo_para_retirar','cancelado')) OR
      (OLD.estado = 'pruebas' AND NEW.estado IN ('reparacion','listo_para_retirar')) OR
      (OLD.estado = 'listo_para_retirar' AND NEW.estado IN ('reparacion','entregado')) OR
      (OLD.estado = 'completado' AND NEW.estado IN ('reparacion','entregado'))
    ) THEN RAISE EXCEPTION 'Transición de estado de orden no permitida'; END IF;
    IF NEW.estado IN ('listo_para_retirar','entregado') THEN
      SELECT count(*) INTO _pendientes FROM public.trabajos_orden
      WHERE orden_id = NEW.id AND taller_id = NEW.taller_id
        AND NOT (
          (NEW.estado = 'listo_para_retirar' AND estado IN ('listo_para_retirar','entregado','no_realizado')) OR
          (NEW.estado = 'entregado' AND estado IN ('entregado','no_realizado'))
        );
      IF _pendientes > 0 THEN RAISE EXCEPTION 'No se puede avanzar: hay reparaciones individuales pendientes'; END IF;
    END IF;
    NEW.estado_actualizado_en := now();
  END IF;
  RETURN NEW;
END
$function$;
