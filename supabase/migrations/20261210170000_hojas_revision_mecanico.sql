-- Hojas de revisión de mecánicos: enlaces privados de un solo uso.
CREATE TABLE IF NOT EXISTS public.revisiones_mecanico (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  taller_id uuid NOT NULL REFERENCES public.talleres(id) ON DELETE CASCADE,
  vehiculo_id uuid NOT NULL REFERENCES public.vehiculos(id) ON DELETE RESTRICT,
  orden_id uuid REFERENCES public.ordenes_trabajo(id) ON DELETE SET NULL,
  token_hash text NOT NULL UNIQUE CHECK (length(token_hash) = 64),
  estado text NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente','enviada','revocada','vencida')),
  vence_en timestamptz,
  observaciones jsonb NOT NULL DEFAULT '[]'::jsonb,
  comentario_general text,
  fotos jsonb NOT NULL DEFAULT '[]'::jsonb,
  creada_por uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE RESTRICT,
  creada_en timestamptz NOT NULL DEFAULT now(),
  enviada_en timestamptz,
  revocada_en timestamptz,
  CONSTRAINT revisiones_mecanico_comentario_len CHECK (comentario_general IS NULL OR length(comentario_general) <= 5000),
  CONSTRAINT revisiones_mecanico_orden_vehiculo UNIQUE (id, vehiculo_id)
);
CREATE INDEX IF NOT EXISTS revisiones_mecanico_taller_fecha_idx
  ON public.revisiones_mecanico(taller_id, creada_en DESC);
CREATE INDEX IF NOT EXISTS revisiones_mecanico_vehiculo_fecha_idx
  ON public.revisiones_mecanico(vehiculo_id, creada_en DESC);
CREATE INDEX IF NOT EXISTS revisiones_mecanico_orden_idx
  ON public.revisiones_mecanico(orden_id) WHERE orden_id IS NOT NULL;

ALTER TABLE public.revisiones_mecanico ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.revisiones_mecanico FROM anon, authenticated;
GRANT SELECT, INSERT ON public.revisiones_mecanico TO authenticated;
GRANT ALL ON public.revisiones_mecanico TO service_role;

DROP POLICY IF EXISTS "Dueño ve revisiones de su taller" ON public.revisiones_mecanico;
CREATE POLICY "Dueño ve revisiones de su taller"
  ON public.revisiones_mecanico FOR SELECT TO authenticated
  USING (
    taller_id = public.mi_taller_id()
    AND EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role = 'dueno')
  );
DROP POLICY IF EXISTS "Dueño crea revisiones de su taller" ON public.revisiones_mecanico;
CREATE POLICY "Dueño crea revisiones de su taller"
  ON public.revisiones_mecanico FOR INSERT TO authenticated
  WITH CHECK (
    taller_id = public.mi_taller_id()
    AND creada_por = auth.uid()
    AND EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role = 'dueno')
    AND EXISTS (SELECT 1 FROM public.vehiculos v WHERE v.id = vehiculo_id AND v.taller_id = revisiones_mecanico.taller_id)
    AND (orden_id IS NULL OR EXISTS (
      SELECT 1 FROM public.ordenes_trabajo o
      WHERE o.id = orden_id AND o.taller_id = revisiones_mecanico.taller_id AND o.vehiculo_id = vehiculo_id
    ))
  );

CREATE OR REPLACE FUNCTION public.revocar_revision_mecanico(_revision_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE _actualizado integer;
BEGIN
  UPDATE public.revisiones_mecanico
  SET estado = 'revocada', revocada_en = now()
  WHERE id = _revision_id
    AND taller_id = public.mi_taller_id()
    AND estado = 'pendiente'
    AND EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role = 'dueno');
  GET DIAGNOSTICS _actualizado = ROW_COUNT;
  RETURN _actualizado = 1;
END;
$$;
REVOKE ALL ON FUNCTION public.revocar_revision_mecanico(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.revocar_revision_mecanico(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.validar_revision_mecanico_relaciones()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.vehiculos v WHERE v.id = NEW.vehiculo_id AND v.taller_id = NEW.taller_id) THEN
    RAISE EXCEPTION 'El vehículo no pertenece a este taller' USING ERRCODE = '23503';
  END IF;
  IF NEW.orden_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.ordenes_trabajo o
    WHERE o.id = NEW.orden_id AND o.taller_id = NEW.taller_id AND o.vehiculo_id = NEW.vehiculo_id
  ) THEN
    RAISE EXCEPTION 'La orden no corresponde al vehículo y taller' USING ERRCODE = '23503';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS revisiones_mecanico_validar_relaciones ON public.revisiones_mecanico;
CREATE TRIGGER revisiones_mecanico_validar_relaciones
  BEFORE INSERT OR UPDATE OF taller_id, vehiculo_id, orden_id
  ON public.revisiones_mecanico
  FOR EACH ROW EXECUTE FUNCTION public.validar_revision_mecanico_relaciones();
REVOKE ALL ON FUNCTION public.validar_revision_mecanico_relaciones() FROM PUBLIC, anon, authenticated;

-- Evidencias privadas: las subidas y lecturas se realizan sólo desde la Edge Function.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('revisiones-mecanico', 'revisiones-mecanico', false, 5242880, ARRAY['image/jpeg','image/png','image/webp'])
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/jpeg','image/png','image/webp'];

-- El dueño puede leer evidencias privadas de revisiones de su propio taller mediante URLs firmadas.
DROP POLICY IF EXISTS "Dueño lee fotos de revisiones de su taller" ON storage.objects;
CREATE POLICY "Dueño lee fotos de revisiones de su taller"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'revisiones-mecanico'
    AND EXISTS (
      SELECT 1 FROM public.revisiones_mecanico r
      WHERE r.id::text = split_part(storage.objects.name, '/', 1)
        AND r.taller_id = public.mi_taller_id()
        AND EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role = 'dueno')
    )
  );

-- La revocación es la única mutación permitida al dueño desde el cliente.
-- La función valida explícitamente usuario, taller, rol y estado antes de modificar.
CREATE OR REPLACE FUNCTION public.revocar_revision_mecanico(_revision_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE _actualizado integer;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role = 'dueno'
  ) THEN
    RAISE EXCEPTION 'No autorizado' USING ERRCODE = '42501';
  END IF;
  UPDATE public.revisiones_mecanico
  SET estado = 'revocada', revocada_en = now()
  WHERE id = _revision_id
    AND taller_id = public.mi_taller_id()
    AND estado = 'pendiente';
  GET DIAGNOSTICS _actualizado = ROW_COUNT;
  RETURN _actualizado = 1;
END;
$$;
REVOKE ALL ON FUNCTION public.revocar_revision_mecanico(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.revocar_revision_mecanico(uuid) TO authenticated;
