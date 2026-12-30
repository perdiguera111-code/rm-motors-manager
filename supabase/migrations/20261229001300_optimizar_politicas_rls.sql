-- Cachear los identificadores de sesión/sucursal una vez por sentencia en RLS.
-- Se preservan los predicados; sólo se envuelven llamadas escalares no correlacionadas.
DO $$
DECLARE
  p record;
  v_using text;
  v_check text;
  v_sql text;
BEGIN
  FOR p IN
    SELECT schemaname, tablename, policyname, qual, with_check
    FROM pg_policies
    WHERE schemaname IN ('public','storage')
      AND (
        coalesce(qual,'') LIKE '%auth.uid()%'
        OR coalesce(with_check,'') LIKE '%auth.uid()%'
        OR coalesce(qual,'') LIKE '%mi_taller_id()%'
        OR coalesce(with_check,'') LIKE '%mi_taller_id()%'
      )
  LOOP
    v_using := p.qual;
    v_check := p.with_check;

    IF v_using IS NOT NULL THEN
      IF v_using LIKE '%auth.uid()%' AND v_using NOT LIKE '%SELECT auth.uid()%' THEN
        v_using := replace(v_using, 'auth.uid()', '(select auth.uid())');
      END IF;
      IF v_using LIKE '%mi_taller_id()%' AND v_using NOT LIKE '%SELECT mi_taller_id()%' THEN
        v_using := replace(v_using, 'mi_taller_id()', '(select mi_taller_id())');
      END IF;
    END IF;

    IF v_check IS NOT NULL THEN
      IF v_check LIKE '%auth.uid()%' AND v_check NOT LIKE '%SELECT auth.uid()%' THEN
        v_check := replace(v_check, 'auth.uid()', '(select auth.uid())');
      END IF;
      IF v_check LIKE '%mi_taller_id()%' AND v_check NOT LIKE '%SELECT mi_taller_id()%' THEN
        v_check := replace(v_check, 'mi_taller_id()', '(select mi_taller_id())');
      END IF;
    END IF;

    IF v_using IS DISTINCT FROM p.qual OR v_check IS DISTINCT FROM p.with_check THEN
      v_sql := format('ALTER POLICY %I ON %I.%I', p.policyname, p.schemaname, p.tablename);
      IF v_using IS DISTINCT FROM p.qual THEN
        v_sql := v_sql || format(' USING (%s)', v_using);
      END IF;
      IF v_check IS DISTINCT FROM p.with_check THEN
        v_sql := v_sql || format(' WITH CHECK (%s)', v_check);
      END IF;
      EXECUTE v_sql;
    END IF;
  END LOOP;
END $$;
