CREATE INDEX IF NOT EXISTS stock_envases_producto_idx ON public.stock_envases(producto_id);
CREATE INDEX IF NOT EXISTS stock_movimientos_envase_idx ON public.stock_movimientos(envase_id);
CREATE INDEX IF NOT EXISTS stock_movimientos_empleado_taller_idx ON public.stock_movimientos(empleado_taller_id);
CREATE INDEX IF NOT EXISTS stock_movimientos_empleado_user_idx ON public.stock_movimientos(empleado_user_id);
CREATE INDEX IF NOT EXISTS stock_qr_accesos_creado_por_idx ON public.stock_qr_accesos(creado_por);
CREATE INDEX IF NOT EXISTS avisos_stock_fluidos_movimiento_idx ON public.avisos_stock_fluidos(movimiento_id);
CREATE INDEX IF NOT EXISTS avisos_stock_fluidos_taller_idx ON public.avisos_stock_fluidos(taller_id);

DROP POLICY IF EXISTS "Sucursal consulta envases de fluidos" ON public.stock_envases;
CREATE POLICY "Sucursal consulta envases de fluidos" ON public.stock_envases
  FOR SELECT TO authenticated USING (taller_id = (SELECT public.mi_taller_id()));
DROP POLICY IF EXISTS "Sucursal elimina envases vacíos" ON public.stock_envases;
CREATE POLICY "Sucursal elimina envases vacíos" ON public.stock_envases
  FOR DELETE TO authenticated USING (taller_id = (SELECT public.mi_taller_id()) AND litros_restantes = 0);

DROP POLICY IF EXISTS "Usuario consulta sus avisos de fluidos" ON public.avisos_stock_fluidos;
CREATE POLICY "Usuario consulta sus avisos de fluidos" ON public.avisos_stock_fluidos
  FOR SELECT TO authenticated
  USING (usuario_id = (SELECT auth.uid()) AND taller_id = (SELECT public.mi_taller_id()));
DROP POLICY IF EXISTS "Usuario marca sus avisos de fluidos" ON public.avisos_stock_fluidos;
CREATE POLICY "Usuario marca sus avisos de fluidos" ON public.avisos_stock_fluidos
  FOR UPDATE TO authenticated
  USING (usuario_id = (SELECT auth.uid()) AND taller_id = (SELECT public.mi_taller_id()))
  WITH CHECK (usuario_id = (SELECT auth.uid()) AND taller_id = (SELECT public.mi_taller_id()));
