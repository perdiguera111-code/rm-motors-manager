-- El QR es una credencial de capacidad pública; el RPC valida token y certificado.
-- search_path vacío evita resolución de objetos controlada por esquemas externos.
CREATE OR REPLACE FUNCTION public.solicitar_revision_garantia(
  _token text,
  _certificado_id uuid,
  _descripcion text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_cert public.certificados_garantia%ROWTYPE;
  v_id uuid;
BEGIN
  IF _token IS NULL OR pg_catalog.length(_token) < 16 OR pg_catalog.length(_token) > 256 THEN
    RAISE EXCEPTION 'Código QR inválido';
  END IF;

  IF pg_catalog.length(pg_catalog.btrim(coalesce(_descripcion,''))) NOT BETWEEN 15 AND 3000 THEN
    RAISE EXCEPTION 'La descripción debe tener entre 15 y 3000 caracteres';
  END IF;

  SELECT c.* INTO v_cert
  FROM public.certificados_garantia c
  JOIN public.trabajos_orden tr ON tr.id = c.trabajo_id AND tr.taller_id = c.taller_id
  JOIN public.ordenes_trabajo o ON o.id = tr.orden_id AND o.taller_id = tr.taller_id
  JOIN public.vehiculos v ON v.id = o.vehiculo_id AND v.taller_id = o.taller_id
  WHERE c.id = _certificado_id
    AND c.aplica = true
    AND (
      v.qr_token = _token
      OR EXISTS (
        SELECT 1 FROM public.codigos_qr q
        WHERE q.codigo = _token
          AND q.estado = 'asignado'
          AND q.vehiculo_id = v.id
          AND q.taller_id = v.taller_id
      )
    );

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No encontramos una garantía válida para este vehículo';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(_certificado_id::text));

  IF (
    SELECT count(*)
    FROM public.reclamos_garantia r
    WHERE r.certificado_id = _certificado_id
      AND r.created_at > pg_catalog.now() - interval '24 hours'
  ) >= 3 THEN
    RAISE EXCEPTION 'Se alcanzó el límite de solicitudes para esta garantía. Probá más tarde.';
  END IF;

  INSERT INTO public.reclamos_garantia(taller_id, certificado_id, descripcion_cliente)
  VALUES (v_cert.taller_id, v_cert.id, pg_catalog.btrim(_descripcion))
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.solicitar_revision_garantia(text,uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.solicitar_revision_garantia(text,uuid,text) TO anon, authenticated;
