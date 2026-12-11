-- El borrado de órdenes y presupuestos queda reservado al dueño.
-- La papelera (migración 20261211090000) intercepta estos DELETE y los vuelve recuperables.
GRANT DELETE ON public.presupuestos TO authenticated;

DROP POLICY IF EXISTS "Taller borra sus datos" ON public.ordenes_trabajo;
CREATE POLICY "Dueño elimina órdenes de su taller"
  ON public.ordenes_trabajo
  FOR DELETE TO authenticated
  USING (
    taller_id = public.mi_taller_id()
    AND public.has_role(auth.uid(), public.mi_taller_id(), 'dueno'::public.rol_taller)
  );

DROP POLICY IF EXISTS "Dueño elimina presupuestos de su taller" ON public.presupuestos;
CREATE POLICY "Dueño elimina presupuestos de su taller"
  ON public.presupuestos
  FOR DELETE TO authenticated
  USING (
    taller_id = public.mi_taller_id()
    AND public.has_role(auth.uid(), public.mi_taller_id(), 'dueno'::public.rol_taller)
  );
