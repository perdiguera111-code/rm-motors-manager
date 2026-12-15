CREATE TABLE IF NOT EXISTS public.stock_movimientos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  taller_id uuid NOT NULL DEFAULT public.mi_taller_id() REFERENCES public.talleres(id) ON DELETE CASCADE,
  producto_id uuid NOT NULL REFERENCES public.stock_productos(id) ON DELETE RESTRICT,
  tipo text NOT NULL CHECK (tipo IN ('entrada', 'salida', 'ajuste')),
  cantidad numeric(12,2) NOT NULL CHECK (cantidad >= 0),
  cantidad_anterior numeric(12,2) NOT NULL DEFAULT 0,
  cantidad_resultante numeric(12,2) NOT NULL DEFAULT 0,
  motivo text NOT NULL CHECK (length(trim(motivo)) BETWEEN 3 AND 500),
  orden_id uuid REFERENCES public.ordenes_trabajo(id) ON DELETE SET NULL,
  usuario_id uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT stock_movimientos_cantidad_tipo_check CHECK (
    (tipo = 'ajuste') OR cantidad > 0
  )
);

CREATE INDEX IF NOT EXISTS stock_movimientos_producto_fecha_idx
  ON public.stock_movimientos (taller_id, producto_id, created_at DESC);
CREATE INDEX IF NOT EXISTS stock_movimientos_orden_idx
  ON public.stock_movimientos (orden_id)
  WHERE orden_id IS NOT NULL;

ALTER TABLE public.stock_movimientos ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON public.stock_movimientos TO authenticated;
GRANT ALL ON public.stock_movimientos TO service_role;

DROP POLICY IF EXISTS "Taller ve movimientos de stock" ON public.stock_movimientos;
CREATE POLICY "Taller ve movimientos de stock"
  ON public.stock_movimientos FOR SELECT TO authenticated
  USING (taller_id = public.mi_taller_id());
DROP POLICY IF EXISTS "Taller registra movimientos de stock" ON public.stock_movimientos;
CREATE POLICY "Taller registra movimientos de stock"
  ON public.stock_movimientos FOR INSERT TO authenticated
  WITH CHECK (
    taller_id = public.mi_taller_id()
    AND EXISTS (
      SELECT 1 FROM public.stock_productos p
      WHERE p.id = producto_id AND p.taller_id = stock_movimientos.taller_id
    )
  );

CREATE OR REPLACE FUNCTION public.aplicar_movimiento_stock()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_cantidad numeric(12,2);
  v_resultado numeric(12,2);
BEGIN
  SELECT cantidad INTO v_cantidad
  FROM public.stock_productos
  WHERE id = NEW.producto_id AND taller_id = NEW.taller_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Producto no encontrado o fuera del taller'
      USING ERRCODE = '23503';
  END IF;

  NEW.cantidad_anterior := v_cantidad;
  IF NEW.tipo = 'entrada' THEN
    v_resultado := v_cantidad + NEW.cantidad;
  ELSIF NEW.tipo = 'salida' THEN
    v_resultado := v_cantidad - NEW.cantidad;
  ELSE
    v_resultado := NEW.cantidad;
  END IF;

  IF v_resultado < 0 THEN
    RAISE EXCEPTION 'Stock insuficiente. Disponible: %', v_cantidad
      USING ERRCODE = '23514';
  END IF;

  NEW.cantidad_resultante := v_resultado;
  UPDATE public.stock_productos
  SET cantidad = v_resultado
  WHERE id = NEW.producto_id AND taller_id = NEW.taller_id;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS stock_movimientos_aplicar ON public.stock_movimientos;
CREATE TRIGGER stock_movimientos_aplicar
  BEFORE INSERT ON public.stock_movimientos
  FOR EACH ROW EXECUTE FUNCTION public.aplicar_movimiento_stock();

REVOKE ALL ON FUNCTION public.aplicar_movimiento_stock() FROM PUBLIC, anon, authenticated;

INSERT INTO public.stock_movimientos
  (taller_id, producto_id, tipo, cantidad, motivo)
SELECT taller_id, id, 'ajuste', cantidad, 'Saldo inicial al habilitar historial de stock'
FROM public.stock_productos
WHERE cantidad > 0;
