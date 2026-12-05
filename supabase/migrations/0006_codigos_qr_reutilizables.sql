-- Inventario de QR reutilizables para etiquetas preimpresas.
CREATE TABLE public.codigos_qr (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  taller_id uuid NOT NULL DEFAULT public.mi_taller_id() REFERENCES public.talleres(id) ON DELETE CASCADE,
  codigo text NOT NULL UNIQUE,
  etiqueta text,
  estado text NOT NULL DEFAULT 'disponible' CHECK (estado IN ('disponible','asignado','desactivado')),
  vehiculo_id uuid REFERENCES public.vehiculos(id) ON DELETE RESTRICT,
  creado_por uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  asignado_en timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT codigos_qr_estado_vehiculo_check CHECK (
    (estado = 'asignado' AND vehiculo_id IS NOT NULL) OR
    (estado IN ('disponible','desactivado') AND vehiculo_id IS NULL)
  )
);
CREATE UNIQUE INDEX codigos_qr_un_vehiculo_asignado_idx
  ON public.codigos_qr(vehiculo_id) WHERE estado = 'asignado';
CREATE INDEX codigos_qr_taller_estado_idx ON public.codigos_qr(taller_id, estado, created_at DESC);
ALTER TABLE public.codigos_qr ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.codigos_qr TO authenticated;
GRANT ALL ON public.codigos_qr TO service_role;
CREATE POLICY "Taller consulta sus QR" ON public.codigos_qr FOR SELECT TO authenticated
  USING (taller_id = (SELECT public.mi_taller_id()));
CREATE POLICY "Taller registra sus QR" ON public.codigos_qr FOR INSERT TO authenticated
  WITH CHECK (taller_id = (SELECT public.mi_taller_id()));
CREATE POLICY "Taller actualiza sus QR" ON public.codigos_qr FOR UPDATE TO authenticated
  USING (taller_id = (SELECT public.mi_taller_id()))
  WITH CHECK (taller_id = (SELECT public.mi_taller_id()));
CREATE POLICY "Taller elimina QR disponibles" ON public.codigos_qr FOR DELETE TO authenticated
  USING (taller_id = (SELECT public.mi_taller_id()) AND estado = 'disponible');

CREATE OR REPLACE FUNCTION public.validar_codigo_qr_taller()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _vehiculo_taller uuid;
BEGIN
  NEW.codigo := trim(NEW.codigo);
  IF length(NEW.codigo) < 16 OR length(NEW.codigo) > 256 THEN
    RAISE EXCEPTION 'El código QR debe tener entre 16 y 256 caracteres';
  END IF;
  IF NEW.estado = 'asignado' THEN
    SELECT taller_id INTO _vehiculo_taller FROM public.vehiculos WHERE id = NEW.vehiculo_id;
    IF _vehiculo_taller IS NULL OR _vehiculo_taller <> NEW.taller_id THEN
      RAISE EXCEPTION 'El vehículo no pertenece a este taller';
    END IF;
    IF TG_OP = 'INSERT' OR OLD.estado IS DISTINCT FROM 'asignado' OR OLD.vehiculo_id IS DISTINCT FROM NEW.vehiculo_id THEN
      NEW.asignado_en := now();
    END IF;
  ELSE
    NEW.asignado_en := NULL;
  END IF;
  IF auth.uid() IS NOT NULL AND NEW.taller_id <> public.mi_taller_id() THEN
    RAISE EXCEPTION 'No autorizado para este taller';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.validar_codigo_qr_taller() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER codigos_qr_validar_taller
  BEFORE INSERT OR UPDATE ON public.codigos_qr
  FOR EACH ROW EXECUTE FUNCTION public.validar_codigo_qr_taller();

-- El portal público acepta el QR original del vehículo o uno reutilizable asignado y activo.
CREATE OR REPLACE FUNCTION public.historial_publico(_token text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'taller', jsonb_build_object('nombre', t.nombre, 'telefono', t.telefono, 'direccion', t.direccion, 'logo_path', t.logo_url),
    'vehiculo', jsonb_build_object('patente', v.patente, 'marca', v.marca, 'modelo', v.modelo, 'anio', v.anio, 'km', v.km),
    'seguimiento', (
      SELECT jsonb_build_object(
        'numero', o.numero, 'estado', o.estado, 'actualizado_en', o.estado_actualizado_en,
        'fecha_estimada_entrega', o.fecha_estimada_entrega,
        'trabajos', coalesce((
          SELECT jsonb_agg(jsonb_build_object('descripcion', tr.descripcion_publica, 'estado', tr.estado) ORDER BY tr.posicion, tr.created_at)
          FROM public.trabajos_orden tr WHERE tr.orden_id = o.id AND tr.taller_id = o.taller_id
        ), '[]'::jsonb)
      )
      FROM public.ordenes_trabajo o
      WHERE o.vehiculo_id = v.id AND o.taller_id = v.taller_id AND o.estado NOT IN ('entregado','cancelado')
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
        'id', c.id, 'descripcion', c.descripcion_publica, 'aplica', c.aplica,
        'fecha_inicio', c.fecha_inicio, 'fecha_vencimiento', c.fecha_vencimiento,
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
  WHERE length(_token) >= 16 AND (
    v.qr_token = _token OR EXISTS (
      SELECT 1 FROM public.codigos_qr q
      WHERE q.codigo = _token AND q.estado = 'asignado' AND q.vehiculo_id = v.id AND q.taller_id = v.taller_id
    )
  )
$$;
REVOKE ALL ON FUNCTION public.historial_publico(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.historial_publico(text) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.solicitar_revision_garantia(_token text, _certificado_id uuid, _descripcion text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _cert public.certificados_garantia%ROWTYPE; _id uuid;
BEGIN
  IF _token IS NULL OR length(_token) < 16 OR length(_token) > 256 THEN RAISE EXCEPTION 'Código QR inválido'; END IF;
  IF length(trim(coalesce(_descripcion,''))) NOT BETWEEN 15 AND 3000 THEN
    RAISE EXCEPTION 'La descripción debe tener entre 15 y 3000 caracteres';
  END IF;
  SELECT c.* INTO _cert
  FROM public.certificados_garantia c
  JOIN public.trabajos_orden tr ON tr.id = c.trabajo_id AND tr.taller_id = c.taller_id
  JOIN public.ordenes_trabajo o ON o.id = tr.orden_id AND o.taller_id = tr.taller_id
  JOIN public.vehiculos v ON v.id = o.vehiculo_id AND v.taller_id = o.taller_id
  WHERE c.id = _certificado_id AND c.aplica = true AND (
    v.qr_token = _token OR EXISTS (
      SELECT 1 FROM public.codigos_qr q
      WHERE q.codigo = _token AND q.estado = 'asignado' AND q.vehiculo_id = v.id AND q.taller_id = v.taller_id
    )
  );
  IF NOT FOUND THEN RAISE EXCEPTION 'No encontramos una garantía válida para este vehículo'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext(_certificado_id::text));
  IF (SELECT count(*) FROM public.reclamos_garantia r WHERE r.certificado_id = _certificado_id AND r.created_at > now() - interval '24 hours') >= 3 THEN
    RAISE EXCEPTION 'Se alcanzó el límite de solicitudes para esta garantía. Probá más tarde.';
  END IF;
  INSERT INTO public.reclamos_garantia(taller_id, certificado_id, descripcion_cliente)
  VALUES (_cert.taller_id, _cert.id, trim(_descripcion)) RETURNING id INTO _id;
  RETURN _id;
END $$;
REVOKE ALL ON FUNCTION public.solicitar_revision_garantia(text,uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.solicitar_revision_garantia(text,uuid,text) TO anon, authenticated;
