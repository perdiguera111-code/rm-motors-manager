-- El logo de cada taller se almacena bajo <taller_id>/ y sólo el dueño puede cambiarlo.
UPDATE storage.buckets
SET public = false,
    file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/png','image/jpeg','image/webp']
WHERE id = 'logos';

DROP POLICY IF EXISTS "Subir mi logo" ON storage.objects;
DROP POLICY IF EXISTS "Editar mi logo" ON storage.objects;
DROP POLICY IF EXISTS "Ver logo de mi taller" ON storage.objects;
DROP POLICY IF EXISTS "Subir logo del taller" ON storage.objects;
DROP POLICY IF EXISTS "Editar logo del taller" ON storage.objects;
DROP POLICY IF EXISTS "Eliminar logo del taller" ON storage.objects;
DROP POLICY IF EXISTS "Ver logo del taller" ON storage.objects;

CREATE POLICY "Ver logo del taller"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'logos'
  AND (
    (storage.foldername(name))[1] = auth.uid()::text
    OR (storage.foldername(name))[1] = public.mi_taller_id()::text
  )
);

CREATE POLICY "Subir logo del taller"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'logos'
  AND (storage.foldername(name))[1] = public.mi_taller_id()::text
  AND EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.taller_id = public.mi_taller_id()
      AND ur.role = 'dueno'::public.rol_taller
  )
);

CREATE POLICY "Editar logo del taller"
ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id = 'logos'
  AND (storage.foldername(name))[1] = public.mi_taller_id()::text
  AND EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.taller_id = public.mi_taller_id()
      AND ur.role = 'dueno'::public.rol_taller
  )
)
WITH CHECK (
  bucket_id = 'logos'
  AND (storage.foldername(name))[1] = public.mi_taller_id()::text
  AND EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.taller_id = public.mi_taller_id()
      AND ur.role = 'dueno'::public.rol_taller
  )
);

CREATE POLICY "Eliminar logo del taller"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'logos'
  AND (storage.foldername(name))[1] = public.mi_taller_id()::text
  AND EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.taller_id = public.mi_taller_id()
      AND ur.role = 'dueno'::public.rol_taller
  )
);
