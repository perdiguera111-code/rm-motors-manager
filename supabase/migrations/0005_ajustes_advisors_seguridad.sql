-- Ajustes posteriores al primer análisis de seguridad.
-- Conserva los endpoints públicos intencionales del portal QR y reclamos.

-- Event trigger de Supabase: no debe poder invocarse como RPC desde la API.
REVOKE ALL ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;
ALTER FUNCTION public.rls_auto_enable() SET search_path = pg_catalog;

-- Fijar search_path también en funciones de trigger no privilegiadas.
CREATE OR REPLACE FUNCTION public.bloquear_edicion_certificado()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  RAISE EXCEPTION 'Los certificados emitidos son inmutables; emití uno nuevo mediante un procedimiento de corrección';
END $$;

CREATE OR REPLACE FUNCTION public.tocar_preset_garantia()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END $$;

-- Evitar reevaluar auth.uid() por cada fila durante operaciones masivas.
DROP POLICY IF EXISTS "Editar mi perfil" ON public.perfiles_usuarios;
CREATE POLICY "Editar mi perfil" ON public.perfiles_usuarios FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()) AND taller_id = (SELECT public.mi_taller_id()));

DROP POLICY IF EXISTS "Dueño edita taller" ON public.talleres;
CREATE POLICY "Dueño edita taller" ON public.talleres FOR UPDATE TO authenticated
  USING (public.has_role((SELECT auth.uid()), id, 'dueno'))
  WITH CHECK (public.has_role((SELECT auth.uid()), id, 'dueno'));

DROP POLICY IF EXISTS "Dueño crea presets de garantía" ON public.garantias_presets;
CREATE POLICY "Dueño crea presets de garantía" ON public.garantias_presets FOR INSERT TO authenticated
  WITH CHECK (taller_id = (SELECT public.mi_taller_id()) AND public.has_role((SELECT auth.uid()), taller_id, 'dueno'));

DROP POLICY IF EXISTS "Dueño edita presets de garantía" ON public.garantias_presets;
CREATE POLICY "Dueño edita presets de garantía" ON public.garantias_presets FOR UPDATE TO authenticated
  USING (taller_id = (SELECT public.mi_taller_id()) AND public.has_role((SELECT auth.uid()), taller_id, 'dueno'))
  WITH CHECK (taller_id = (SELECT public.mi_taller_id()) AND public.has_role((SELECT auth.uid()), taller_id, 'dueno'));

DROP POLICY IF EXISTS "Dueño elimina presets de garantía" ON public.garantias_presets;
CREATE POLICY "Dueño elimina presets de garantía" ON public.garantias_presets FOR DELETE TO authenticated
  USING (taller_id = (SELECT public.mi_taller_id()) AND public.has_role((SELECT auth.uid()), taller_id, 'dueno'));
