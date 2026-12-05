-- Endurecimiento de permisos y relaciones multi-taller.
-- No elimina ni modifica datos existentes; diseñado para ejecutarse después de 0000-0003.

-- Los helpers de autorización sólo deben ser invocables por usuarios autenticados.
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _taller_id uuid, _role public.rol_taller)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT _user_id = auth.uid()
     AND EXISTS (
       SELECT 1 FROM public.user_roles
       WHERE user_id = auth.uid()
         AND taller_id = _taller_id
         AND role = _role
     )
$$;

REVOKE ALL ON FUNCTION public.mi_taller_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mi_taller_id() TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.has_role(uuid, uuid, public.rol_taller) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, uuid, public.rol_taller) TO authenticated, service_role;

-- Las funciones de trigger no son endpoints RPC.
REVOKE ALL ON FUNCTION public.validar_tenant_trabajo_orden() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.registrar_historial_estado_trabajo() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.actualizar_fecha_estado_orden() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.registrar_historial_estado_orden() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.tocar_preset_garantia() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.validar_certificado_garantia() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.bloquear_edicion_certificado() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.validar_evidencia_reparacion() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.validar_reclamo_garantia() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.registrar_historial_reclamo() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.crear_presets_garantia_taller() FROM PUBLIC, anon, authenticated;

-- Bucket privado de logos (la política de lectura ya limita el acceso al taller).
INSERT INTO storage.buckets (id, name, public)
VALUES ('logos', 'logos', false)
ON CONFLICT (id) DO NOTHING;

-- Impide asociar registros de otro taller a través de claves foráneas válidas pero ajenas.
CREATE OR REPLACE FUNCTION public.validar_relaciones_mismo_taller()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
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
    IF NEW.mecanico_id IS NOT NULL AND NOT EXISTS (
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
$$;

REVOKE ALL ON FUNCTION public.validar_relaciones_mismo_taller() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER vehiculos_validar_taller
BEFORE INSERT OR UPDATE OF taller_id, cliente_id ON public.vehiculos
FOR EACH ROW EXECUTE FUNCTION public.validar_relaciones_mismo_taller();

CREATE TRIGGER ordenes_validar_taller
BEFORE INSERT OR UPDATE OF taller_id, cliente_id, vehiculo_id, mecanico_id ON public.ordenes_trabajo
FOR EACH ROW EXECUTE FUNCTION public.validar_relaciones_mismo_taller();

CREATE TRIGGER orden_items_validar_taller
BEFORE INSERT OR UPDATE OF taller_id, orden_id, producto_id ON public.orden_items
FOR EACH ROW EXECUTE FUNCTION public.validar_relaciones_mismo_taller();

CREATE TRIGGER movimientos_caja_validar_taller
BEFORE INSERT OR UPDATE OF taller_id, orden_id ON public.movimientos_caja
FOR EACH ROW EXECUTE FUNCTION public.validar_relaciones_mismo_taller();

CREATE TRIGGER turnos_validar_taller
BEFORE INSERT OR UPDATE OF taller_id, cliente_id, vehiculo_id ON public.turnos
FOR EACH ROW EXECUTE FUNCTION public.validar_relaciones_mismo_taller();
