DROP POLICY IF EXISTS "Taller registra movimientos de stock" ON public.stock_movimientos;
CREATE POLICY "Taller registra movimientos de stock"
  ON public.stock_movimientos FOR INSERT TO authenticated
  WITH CHECK (
    taller_id = public.mi_taller_id()
    AND EXISTS (
      SELECT 1
      FROM public.stock_productos p
      WHERE p.id = stock_movimientos.producto_id
        AND p.taller_id = stock_movimientos.taller_id
    )
  );
