-- Seguimiento público, reparaciones individuales, garantías, evidencia y reclamos.
-- Aplicar primero en un proyecto Supabase de desarrollo. No modifica tokens QR existentes.

ALTER TABLE public.ordenes_trabajo
  ADD COLUMN IF NOT EXISTS fecha_estimada_entrega timestamptz,
  ADD COLUMN IF NOT EXISTS estado_actualizado_en timestamptz NOT NULL DEFAULT now();

CREATE TABLE public.trabajos_orden (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  taller_id uuid NOT NULL DEFAULT public.mi_taller_id() REFERENCES public.talleres(id) ON DELETE CASCADE,
  orden_id uuid NOT NULL REFERENCES public.ordenes_trabajo(id) ON DELETE RESTRICT,
  descripcion text NOT NULL,
  descripcion_publica text NOT NULL,
  notas_internas text,
  estado text NOT NULL DEFAULT 'recibido'
    CHECK (estado IN ('recibido','diagnostico','esperando_autorizacion','esperando_repuestos','reparacion','pruebas','listo_para_retirar','entregado','no_realizado')),
  posicion integer NOT NULL DEFAULT 0 CHECK (posicion >= 0),
  mecanico_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  creado_por uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX trabajos_orden_taller_idx ON public.trabajos_orden(taller_id, orden_id, posicion);
ALTER TABLE public.trabajos_orden ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON public.trabajos_orden TO authenticated;
GRANT ALL ON public.trabajos_orden TO service_role;
CREATE POLICY "Taller consulta trabajos" ON public.trabajos_orden FOR SELECT TO authenticated USING (taller_id = public.mi_taller_id());
CREATE POLICY "Taller crea trabajos" ON public.trabajos_orden FOR INSERT TO authenticated WITH CHECK (taller_id = public.mi_taller_id());
CREATE POLICY "Taller edita trabajos" ON public.trabajos_orden FOR UPDATE TO authenticated USING (taller_id = public.mi_taller_id()) WITH CHECK (taller_id = public.mi_taller_id());

CREATE OR REPLACE FUNCTION public.validar_tenant_trabajo_orden()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _taller uuid;
BEGIN
  SELECT taller_id INTO _taller FROM public.ordenes_trabajo WHERE id = NEW.orden_id;
  IF _taller IS NULL OR _taller <> NEW.taller_id THEN
    RAISE EXCEPTION 'La orden no pertenece al taller indicado';
  END IF;
  IF auth.uid() IS NOT NULL AND NEW.taller_id <> public.mi_taller_id() THEN
    RAISE EXCEPTION 'No autorizado para este taller';
  END IF;
  IF NEW.mecanico_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.perfiles_usuarios p WHERE p.user_id = NEW.mecanico_id AND p.taller_id = NEW.taller_id
  ) THEN
    RAISE EXCEPTION 'El mecánico no pertenece a este taller';
  END IF;
  IF TG_OP = 'UPDATE' AND (NEW.taller_id <> OLD.taller_id OR NEW.orden_id <> OLD.orden_id) THEN
    RAISE EXCEPTION 'No se puede mover un trabajo a otra orden o taller';
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.estado IS DISTINCT FROM OLD.estado AND NOT (
    (OLD.estado = 'recibido' AND NEW.estado IN ('diagnostico','no_realizado')) OR
    (OLD.estado = 'diagnostico' AND NEW.estado IN ('esperando_autorizacion','esperando_repuestos','reparacion','no_realizado')) OR
    (OLD.estado = 'esperando_autorizacion' AND NEW.estado IN ('diagnostico','esperando_repuestos','reparacion','no_realizado')) OR
    (OLD.estado = 'esperando_repuestos' AND NEW.estado IN ('diagnostico','reparacion','no_realizado')) OR
    (OLD.estado = 'reparacion' AND NEW.estado IN ('diagnostico','esperando_autorizacion','esperando_repuestos','pruebas','no_realizado')) OR
    (OLD.estado = 'pruebas' AND NEW.estado IN ('reparacion','listo_para_retirar')) OR
    (OLD.estado = 'listo_para_retirar' AND NEW.estado IN ('reparacion','entregado'))
  ) THEN
    RAISE EXCEPTION 'Transición de estado de reparación no permitida';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER trabajos_orden_validar_tenant
  BEFORE INSERT OR UPDATE ON public.trabajos_orden
  FOR EACH ROW EXECUTE FUNCTION public.validar_tenant_trabajo_orden();

CREATE TABLE public.historial_estados_trabajo (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  taller_id uuid NOT NULL REFERENCES public.talleres(id) ON DELETE CASCADE,
  trabajo_id uuid NOT NULL REFERENCES public.trabajos_orden(id) ON DELETE RESTRICT,
  estado_anterior text,
  estado_nuevo text NOT NULL,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ocurrido_en timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX historial_estados_trabajo_idx ON public.historial_estados_trabajo(taller_id, trabajo_id, ocurrido_en DESC);
ALTER TABLE public.historial_estados_trabajo ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.historial_estados_trabajo TO authenticated;
GRANT ALL ON public.historial_estados_trabajo TO service_role;
CREATE POLICY "Taller consulta historial de reparaciones" ON public.historial_estados_trabajo FOR SELECT TO authenticated USING (taller_id = public.mi_taller_id());

CREATE OR REPLACE FUNCTION public.registrar_historial_estado_trabajo()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.historial_estados_trabajo(taller_id, trabajo_id, estado_anterior, estado_nuevo, actor_id)
    VALUES (NEW.taller_id, NEW.id, NULL, NEW.estado, auth.uid());
  ELSIF NEW.estado IS DISTINCT FROM OLD.estado THEN
    INSERT INTO public.historial_estados_trabajo(taller_id, trabajo_id, estado_anterior, estado_nuevo, actor_id)
    VALUES (NEW.taller_id, NEW.id, OLD.estado, NEW.estado, auth.uid());
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trabajos_orden_historial_estado
  AFTER INSERT OR UPDATE OF estado ON public.trabajos_orden
  FOR EACH ROW EXECUTE FUNCTION public.registrar_historial_estado_trabajo();

CREATE TABLE public.historial_estados_orden (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  taller_id uuid NOT NULL REFERENCES public.talleres(id) ON DELETE CASCADE,
  orden_id uuid NOT NULL REFERENCES public.ordenes_trabajo(id) ON DELETE RESTRICT,
  estado_anterior text,
  estado_nuevo text NOT NULL,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ocurrido_en timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX historial_estados_orden_idx ON public.historial_estados_orden(taller_id, orden_id, ocurrido_en DESC);
ALTER TABLE public.historial_estados_orden ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.historial_estados_orden TO authenticated;
GRANT ALL ON public.historial_estados_orden TO service_role;
CREATE POLICY "Taller consulta historial de órdenes" ON public.historial_estados_orden FOR SELECT TO authenticated USING (taller_id = public.mi_taller_id());

CREATE OR REPLACE FUNCTION public.actualizar_fecha_estado_orden()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _pendientes integer;
BEGIN
  IF NEW.estado IS DISTINCT FROM OLD.estado THEN
    IF NOT (
      (OLD.estado = 'pendiente' AND NEW.estado IN ('recibido','diagnostico','cancelado')) OR
      (OLD.estado = 'recibido' AND NEW.estado IN ('diagnostico','cancelado')) OR
      (OLD.estado = 'diagnostico' AND NEW.estado IN ('esperando_autorizacion','reparacion','esperando_repuestos','cancelado')) OR
      (OLD.estado = 'esperando_autorizacion' AND NEW.estado IN ('diagnostico','reparacion','esperando_repuestos','cancelado')) OR
      (OLD.estado = 'esperando_repuestos' AND NEW.estado IN ('diagnostico','reparacion','cancelado')) OR
      (OLD.estado = 'reparacion' AND NEW.estado IN ('diagnostico','esperando_autorizacion','esperando_repuestos','pruebas','cancelado')) OR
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
END $$;
CREATE TRIGGER ordenes_fecha_estado
  BEFORE UPDATE OF estado ON public.ordenes_trabajo
  FOR EACH ROW EXECUTE FUNCTION public.actualizar_fecha_estado_orden();

CREATE OR REPLACE FUNCTION public.registrar_historial_estado_orden()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.historial_estados_orden(taller_id, orden_id, estado_anterior, estado_nuevo, actor_id)
    VALUES (NEW.taller_id, NEW.id, NULL, NEW.estado, auth.uid());
  ELSIF NEW.estado IS DISTINCT FROM OLD.estado THEN
    INSERT INTO public.historial_estados_orden(taller_id, orden_id, estado_anterior, estado_nuevo, actor_id)
    VALUES (NEW.taller_id, NEW.id, OLD.estado, NEW.estado, auth.uid());
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER ordenes_historial_estado
  AFTER INSERT OR UPDATE OF estado ON public.ordenes_trabajo
  FOR EACH ROW EXECUTE FUNCTION public.registrar_historial_estado_orden();

CREATE TABLE public.garantias_presets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  taller_id uuid NOT NULL DEFAULT public.mi_taller_id() REFERENCES public.talleres(id) ON DELETE CASCADE,
  nombre text NOT NULL,
  dias integer NOT NULL CHECK (dias BETWEEN 0 AND 3650),
  condiciones text NOT NULL,
  activo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (taller_id, nombre)
);
ALTER TABLE public.garantias_presets ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.garantias_presets TO authenticated;
GRANT ALL ON public.garantias_presets TO service_role;
CREATE POLICY "Taller consulta presets de garantía" ON public.garantias_presets FOR SELECT TO authenticated
  USING (taller_id = public.mi_taller_id());
CREATE POLICY "Dueño crea presets de garantía" ON public.garantias_presets FOR INSERT TO authenticated
  WITH CHECK (taller_id = public.mi_taller_id() AND public.has_role(auth.uid(), taller_id, 'dueno'));
CREATE POLICY "Dueño edita presets de garantía" ON public.garantias_presets FOR UPDATE TO authenticated
  USING (taller_id = public.mi_taller_id() AND public.has_role(auth.uid(), taller_id, 'dueno'))
  WITH CHECK (taller_id = public.mi_taller_id() AND public.has_role(auth.uid(), taller_id, 'dueno'));
CREATE POLICY "Dueño elimina presets de garantía" ON public.garantias_presets FOR DELETE TO authenticated
  USING (taller_id = public.mi_taller_id() AND public.has_role(auth.uid(), taller_id, 'dueno'));

CREATE OR REPLACE FUNCTION public.tocar_preset_garantia()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER garantias_presets_updated_at
  BEFORE UPDATE ON public.garantias_presets
  FOR EACH ROW EXECUTE FUNCTION public.tocar_preset_garantia();

CREATE TABLE public.certificados_garantia (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  taller_id uuid NOT NULL REFERENCES public.talleres(id) ON DELETE CASCADE,
  trabajo_id uuid NOT NULL UNIQUE REFERENCES public.trabajos_orden(id) ON DELETE RESTRICT,
  aplica boolean NOT NULL,
  descripcion_publica text NOT NULL,
  fecha_inicio date NOT NULL,
  fecha_vencimiento date,
  dias integer,
  condiciones text NOT NULL,
  preset_nombre text,
  emitido_por uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  emitido_en timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (aplica = true AND fecha_vencimiento IS NOT NULL AND dias IS NOT NULL AND dias BETWEEN 0 AND 3650 AND fecha_vencimiento >= fecha_inicio)
    OR (aplica = false AND fecha_vencimiento IS NULL AND dias IS NULL)
  )
);
CREATE INDEX certificados_garantia_taller_idx ON public.certificados_garantia(taller_id, fecha_vencimiento);
ALTER TABLE public.certificados_garantia ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON public.certificados_garantia TO authenticated;
GRANT ALL ON public.certificados_garantia TO service_role;
CREATE POLICY "Taller consulta certificados" ON public.certificados_garantia FOR SELECT TO authenticated USING (taller_id = public.mi_taller_id());
CREATE POLICY "Taller emite certificados" ON public.certificados_garantia FOR INSERT TO authenticated WITH CHECK (taller_id = public.mi_taller_id());

CREATE OR REPLACE FUNCTION public.validar_certificado_garantia()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _taller uuid;
BEGIN
  SELECT taller_id INTO _taller FROM public.trabajos_orden WHERE id = NEW.trabajo_id;
  IF _taller IS NULL OR _taller <> NEW.taller_id THEN RAISE EXCEPTION 'El trabajo no pertenece al taller'; END IF;
  IF auth.uid() IS NOT NULL AND NEW.taller_id <> public.mi_taller_id() THEN RAISE EXCEPTION 'No autorizado'; END IF;
  IF NEW.emitido_por IS DISTINCT FROM auth.uid() THEN NEW.emitido_por := auth.uid(); END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER certificados_garantia_validar
  BEFORE INSERT ON public.certificados_garantia
  FOR EACH ROW EXECUTE FUNCTION public.validar_certificado_garantia();

CREATE OR REPLACE FUNCTION public.bloquear_edicion_certificado()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Los certificados emitidos son inmutables; emití uno nuevo mediante un procedimiento de corrección';
END $$;
CREATE TRIGGER certificados_garantia_inmutables
  BEFORE UPDATE OR DELETE ON public.certificados_garantia
  FOR EACH ROW EXECUTE FUNCTION public.bloquear_edicion_certificado();

CREATE TABLE public.evidencias_reparacion (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  taller_id uuid NOT NULL REFERENCES public.talleres(id) ON DELETE CASCADE,
  trabajo_id uuid NOT NULL REFERENCES public.trabajos_orden(id) ON DELETE RESTRICT,
  certificado_id uuid REFERENCES public.certificados_garantia(id) ON DELETE RESTRICT,
  storage_path text NOT NULL UNIQUE,
  public_storage_path text UNIQUE,
  fase text NOT NULL CHECK (fase IN ('antes','durante','despues')),
  leyenda text NOT NULL,
  visible_cliente boolean NOT NULL DEFAULT false,
  subido_por uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  subido_en timestamptz NOT NULL DEFAULT now(),
  CHECK (visible_cliente = false OR (public_storage_path IS NOT NULL AND certificado_id IS NOT NULL))
);
CREATE INDEX evidencias_reparacion_trabajo_idx ON public.evidencias_reparacion(taller_id, trabajo_id, subido_en);
ALTER TABLE public.evidencias_reparacion ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON public.evidencias_reparacion TO authenticated;
GRANT ALL ON public.evidencias_reparacion TO service_role;
CREATE POLICY "Taller consulta evidencias" ON public.evidencias_reparacion FOR SELECT TO authenticated USING (taller_id = public.mi_taller_id());
CREATE POLICY "Taller agrega evidencias" ON public.evidencias_reparacion FOR INSERT TO authenticated WITH CHECK (taller_id = public.mi_taller_id());
CREATE POLICY "Taller publica evidencias seleccionadas" ON public.evidencias_reparacion FOR UPDATE TO authenticated USING (taller_id = public.mi_taller_id()) WITH CHECK (taller_id = public.mi_taller_id());

CREATE OR REPLACE FUNCTION public.validar_evidencia_reparacion()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _taller uuid; _cert_taller uuid;
BEGIN
  SELECT taller_id INTO _taller FROM public.trabajos_orden WHERE id = NEW.trabajo_id;
  IF _taller IS NULL OR _taller <> NEW.taller_id THEN RAISE EXCEPTION 'El trabajo no pertenece al taller'; END IF;
  IF NEW.certificado_id IS NOT NULL THEN
    SELECT taller_id INTO _cert_taller FROM public.certificados_garantia WHERE id = NEW.certificado_id AND trabajo_id = NEW.trabajo_id;
    IF _cert_taller IS NULL OR _cert_taller <> NEW.taller_id THEN RAISE EXCEPTION 'El certificado no corresponde a esta reparación'; END IF;
  END IF;
  IF split_part(NEW.storage_path, '/', 1) <> NEW.taller_id::text THEN
    RAISE EXCEPTION 'La ruta de la evidencia no pertenece al taller';
  END IF;
  IF NEW.public_storage_path IS NOT NULL AND split_part(NEW.public_storage_path, '/', 1) <> NEW.taller_id::text THEN
    RAISE EXCEPTION 'La copia para el cliente no pertenece al taller';
  END IF;
  IF auth.uid() IS NOT NULL AND NEW.taller_id <> public.mi_taller_id() THEN RAISE EXCEPTION 'No autorizado'; END IF;
  IF TG_OP = 'INSERT' THEN NEW.subido_por := auth.uid(); RETURN NEW; END IF;
  IF NEW.taller_id <> OLD.taller_id OR NEW.trabajo_id <> OLD.trabajo_id OR NEW.certificado_id IS DISTINCT FROM OLD.certificado_id
    OR NEW.storage_path <> OLD.storage_path OR NEW.public_storage_path IS DISTINCT FROM OLD.public_storage_path
    OR NEW.fase <> OLD.fase OR NEW.leyenda <> OLD.leyenda
    OR NEW.subido_por IS DISTINCT FROM OLD.subido_por OR NEW.subido_en <> OLD.subido_en THEN
    RAISE EXCEPTION 'La evidencia es inmutable; agregá otra foto para corregirla';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER evidencias_reparacion_validar
  BEFORE INSERT OR UPDATE ON public.evidencias_reparacion
  FOR EACH ROW EXECUTE FUNCTION public.validar_evidencia_reparacion();

INSERT INTO storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('repair-evidence', 'repair-evidence', false, 8388608, ARRAY['image/jpeg','image/png','image/webp']),
  ('repair-evidence-public', 'repair-evidence-public', false, 8388608, ARRAY['image/jpeg','image/png','image/webp'])
ON CONFLICT (id) DO NOTHING;
CREATE POLICY "Taller lee evidencia privada" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'repair-evidence' AND (storage.foldername(name))[1] = public.mi_taller_id()::text);
CREATE POLICY "Taller sube evidencia privada" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'repair-evidence' AND (storage.foldername(name))[1] = public.mi_taller_id()::text);
CREATE POLICY "Taller actualiza evidencia privada" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'repair-evidence' AND (storage.foldername(name))[1] = public.mi_taller_id()::text)
  WITH CHECK (bucket_id = 'repair-evidence' AND (storage.foldername(name))[1] = public.mi_taller_id()::text);
CREATE POLICY "Taller sube copia pública de evidencia" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'repair-evidence-public' AND (storage.foldername(name))[1] = public.mi_taller_id()::text);
CREATE POLICY "Taller lee copia pública de evidencia" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'repair-evidence-public' AND (storage.foldername(name))[1] = public.mi_taller_id()::text);
CREATE POLICY "Taller actualiza copia pública de evidencia" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'repair-evidence-public' AND (storage.foldername(name))[1] = public.mi_taller_id()::text)
  WITH CHECK (bucket_id = 'repair-evidence-public' AND (storage.foldername(name))[1] = public.mi_taller_id()::text);

CREATE TABLE public.reclamos_garantia (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  taller_id uuid NOT NULL REFERENCES public.talleres(id) ON DELETE CASCADE,
  certificado_id uuid NOT NULL REFERENCES public.certificados_garantia(id) ON DELETE RESTRICT,
  descripcion_cliente text NOT NULL CHECK (length(trim(descripcion_cliente)) BETWEEN 15 AND 3000),
  estado text NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente','evaluando','aceptado','rechazado')),
  revisado_por uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  revisado_en timestamptz,
  decision text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (estado NOT IN ('aceptado','rechazado') OR length(trim(coalesce(decision,''))) >= 10)
);
CREATE INDEX reclamos_garantia_taller_idx ON public.reclamos_garantia(taller_id, estado, created_at DESC);
ALTER TABLE public.reclamos_garantia ENABLE ROW LEVEL SECURITY;
GRANT SELECT, UPDATE ON public.reclamos_garantia TO authenticated;
GRANT ALL ON public.reclamos_garantia TO service_role;
CREATE POLICY "Taller consulta reclamos" ON public.reclamos_garantia FOR SELECT TO authenticated USING (taller_id = public.mi_taller_id());
CREATE POLICY "Taller resuelve reclamos" ON public.reclamos_garantia FOR UPDATE TO authenticated USING (taller_id = public.mi_taller_id()) WITH CHECK (taller_id = public.mi_taller_id());

CREATE OR REPLACE FUNCTION public.validar_reclamo_garantia()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _taller uuid;
BEGIN
  SELECT taller_id INTO _taller FROM public.certificados_garantia WHERE id = NEW.certificado_id;
  IF _taller IS NULL OR _taller <> NEW.taller_id THEN RAISE EXCEPTION 'El certificado no pertenece al taller'; END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.taller_id <> OLD.taller_id OR NEW.certificado_id <> OLD.certificado_id OR NEW.descripcion_cliente <> OLD.descripcion_cliente THEN
      RAISE EXCEPTION 'El reclamo original es inmutable';
    END IF;
    IF OLD.estado IN ('aceptado','rechazado') THEN
      RAISE EXCEPTION 'Una decisión final no puede reabrirse ni sobrescribirse';
    END IF;
    IF NEW.estado IS DISTINCT FROM OLD.estado AND NEW.estado NOT IN ('evaluando','aceptado','rechazado') THEN
      RAISE EXCEPTION 'Transición de reclamo no permitida';
    END IF;
    IF NEW.estado IN ('aceptado','rechazado') THEN
      NEW.revisado_por := auth.uid();
      NEW.revisado_en := now();
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER reclamos_garantia_validar
  BEFORE INSERT OR UPDATE ON public.reclamos_garantia
  FOR EACH ROW EXECUTE FUNCTION public.validar_reclamo_garantia();

CREATE TABLE public.historial_reclamos_garantia (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  taller_id uuid NOT NULL REFERENCES public.talleres(id) ON DELETE CASCADE,
  reclamo_id uuid NOT NULL REFERENCES public.reclamos_garantia(id) ON DELETE RESTRICT,
  estado_anterior text,
  estado_nuevo text NOT NULL,
  decision text,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ocurrido_en timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.historial_reclamos_garantia ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.historial_reclamos_garantia TO authenticated;
GRANT ALL ON public.historial_reclamos_garantia TO service_role;
CREATE POLICY "Taller consulta historial de reclamos" ON public.historial_reclamos_garantia FOR SELECT TO authenticated USING (taller_id = public.mi_taller_id());

CREATE OR REPLACE FUNCTION public.registrar_historial_reclamo()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.historial_reclamos_garantia(taller_id, reclamo_id, estado_anterior, estado_nuevo, decision, actor_id)
    VALUES (NEW.taller_id, NEW.id, NULL, NEW.estado, NEW.decision, auth.uid());
  ELSIF NEW.estado IS DISTINCT FROM OLD.estado OR NEW.decision IS DISTINCT FROM OLD.decision THEN
    INSERT INTO public.historial_reclamos_garantia(taller_id, reclamo_id, estado_anterior, estado_nuevo, decision, actor_id)
    VALUES (NEW.taller_id, NEW.id, OLD.estado, NEW.estado, NEW.decision, auth.uid());
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER reclamos_garantia_historial
  AFTER INSERT OR UPDATE ON public.reclamos_garantia
  FOR EACH ROW EXECUTE FUNCTION public.registrar_historial_reclamo();

CREATE OR REPLACE FUNCTION public.solicitar_revision_garantia(_token text, _certificado_id uuid, _descripcion text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _cert public.certificados_garantia%ROWTYPE; _id uuid;
BEGIN
  IF _token IS NULL OR length(_token) < 16 OR length(_token) > 64 THEN RAISE EXCEPTION 'Código QR inválido'; END IF;
  IF length(trim(coalesce(_descripcion,''))) NOT BETWEEN 15 AND 3000 THEN
    RAISE EXCEPTION 'La descripción debe tener entre 15 y 3000 caracteres';
  END IF;
  SELECT c.* INTO _cert
  FROM public.certificados_garantia c
  JOIN public.trabajos_orden tr ON tr.id = c.trabajo_id AND tr.taller_id = c.taller_id
  JOIN public.ordenes_trabajo o ON o.id = tr.orden_id AND o.taller_id = tr.taller_id
  JOIN public.vehiculos v ON v.id = o.vehiculo_id AND v.taller_id = o.taller_id
  WHERE c.id = _certificado_id AND c.aplica = true AND v.qr_token = _token;
  IF NOT FOUND THEN RAISE EXCEPTION 'No encontramos una garantía válida para este vehículo'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext(_certificado_id::text));
  IF (SELECT count(*) FROM public.reclamos_garantia r WHERE r.certificado_id = _certificado_id AND r.created_at > now() - interval '24 hours') >= 3 THEN
    RAISE EXCEPTION 'Se alcanzó el límite de solicitudes para esta garantía. Probá más tarde.';
  END IF;
  INSERT INTO public.reclamos_garantia(taller_id, certificado_id, descripcion_cliente)
  VALUES (_cert.taller_id, _cert.id, trim(_descripcion)) RETURNING id INTO _id;
  RETURN _id;
END $$;
REVOKE ALL ON FUNCTION public.solicitar_revision_garantia(text,uuid,text) FROM public;
GRANT EXECUTE ON FUNCTION public.solicitar_revision_garantia(text,uuid,text) TO anon, authenticated;

-- La RPC pública mantiene los campos históricos anteriores y agrega sólo progreso,
-- descripciones autorizadas, garantías y evidencia seleccionada por el taller.
CREATE OR REPLACE FUNCTION public.historial_publico(_token text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'taller', jsonb_build_object('nombre', t.nombre, 'telefono', t.telefono, 'direccion', t.direccion, 'logo_path', t.logo_url),
    'vehiculo', jsonb_build_object('patente', v.patente, 'marca', v.marca, 'modelo', v.modelo, 'anio', v.anio, 'km', v.km),
    'seguimiento', (
      SELECT jsonb_build_object(
        'numero', o.numero,
        'estado', o.estado,
        'actualizado_en', o.estado_actualizado_en,
        'fecha_estimada_entrega', o.fecha_estimada_entrega,
        'trabajos', coalesce((
          SELECT jsonb_agg(jsonb_build_object('descripcion', tr.descripcion_publica, 'estado', tr.estado) ORDER BY tr.posicion, tr.created_at)
          FROM public.trabajos_orden tr WHERE tr.orden_id = o.id AND tr.taller_id = o.taller_id
        ), '[]'::jsonb)
      )
      FROM public.ordenes_trabajo o
      WHERE o.vehiculo_id = v.id AND o.taller_id = v.taller_id
        AND o.estado NOT IN ('entregado','cancelado')
      ORDER BY o.fecha_ingreso DESC LIMIT 1
    ),
    'trabajos', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'numero', o.numero, 'fecha', o.fecha_ingreso, 'fecha_entrega', o.fecha_entrega,
        'estado', o.estado, 'descripcion', NULL, 'km', o.km_ingreso,
        'items', coalesce(
          (SELECT jsonb_agg(tr.descripcion_publica ORDER BY tr.posicion, tr.created_at) FROM public.trabajos_orden tr WHERE tr.orden_id = o.id AND tr.taller_id = o.taller_id),
          (SELECT jsonb_agg(i.descripcion ORDER BY i.created_at) FROM public.orden_items i WHERE i.orden_id = o.id AND i.taller_id = o.taller_id),
          '[]'::jsonb
        )
      ) ORDER BY o.fecha_ingreso DESC)
      FROM public.ordenes_trabajo o WHERE o.vehiculo_id = v.id AND o.taller_id = v.taller_id
    ), '[]'::jsonb),
    'garantias', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', c.id,
        'descripcion', c.descripcion_publica,
        'aplica', c.aplica,
        'fecha_inicio', c.fecha_inicio,
        'fecha_vencimiento', c.fecha_vencimiento,
        'condiciones', c.condiciones,
        'estado', CASE WHEN NOT c.aplica THEN 'sin_garantia' WHEN (now() AT TIME ZONE 'America/Argentina/Tucuman')::date <= c.fecha_vencimiento THEN 'vigente' ELSE 'vencida' END,
        'evidencias', coalesce((
          SELECT jsonb_agg(jsonb_build_object('fase', e.fase, 'leyenda', e.leyenda, 'storage_path', e.public_storage_path) ORDER BY e.subido_en)
          FROM public.evidencias_reparacion e WHERE e.certificado_id = c.id AND e.taller_id = c.taller_id AND e.visible_cliente = true AND e.public_storage_path IS NOT NULL
        ), '[]'::jsonb)
      ) ORDER BY c.emitido_en DESC)
      FROM public.certificados_garantia c
      JOIN public.trabajos_orden tr ON tr.id = c.trabajo_id AND tr.taller_id = c.taller_id
      JOIN public.ordenes_trabajo o ON o.id = tr.orden_id AND o.taller_id = tr.taller_id
      WHERE o.vehiculo_id = v.id AND o.taller_id = v.taller_id
    ), '[]'::jsonb)
  )
  FROM public.vehiculos v JOIN public.talleres t ON t.id = v.taller_id
  WHERE v.qr_token = _token AND length(_token) >= 16
$$;
REVOKE ALL ON FUNCTION public.historial_publico(text) FROM public;
GRANT EXECUTE ON FUNCTION public.historial_publico(text) TO anon, authenticated, service_role;


-- Presets iniciales configurables para talleres existentes y futuros.
INSERT INTO public.garantias_presets(taller_id, nombre, dias, condiciones)
SELECT t.id, p.nombre, p.dias, 'La cobertura se limita al trabajo y componente expresamente indicados en el certificado. No cubre daños causados por intervenciones de terceros sobre ese mismo componente o sistema cuando exista relación causal.'
FROM public.talleres t
CROSS JOIN (VALUES ('30 días',30),('90 días',90),('180 días',180),('365 días',365)) AS p(nombre,dias)
ON CONFLICT (taller_id, nombre) DO NOTHING;

CREATE OR REPLACE FUNCTION public.crear_presets_garantia_taller()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.garantias_presets(taller_id, nombre, dias, condiciones)
  SELECT NEW.id, p.nombre, p.dias, 'La cobertura se limita al trabajo y componente expresamente indicados en el certificado. No cubre daños causados por intervenciones de terceros sobre ese mismo componente o sistema cuando exista relación causal.'
  FROM (VALUES ('30 días',30),('90 días',90),('180 días',180),('365 días',365)) AS p(nombre,dias)
  ON CONFLICT (taller_id, nombre) DO NOTHING;
  RETURN NEW;
END $$;
CREATE TRIGGER talleres_presets_garantia
  AFTER INSERT ON public.talleres
  FOR EACH ROW EXECUTE FUNCTION public.crear_presets_garantia_taller();
