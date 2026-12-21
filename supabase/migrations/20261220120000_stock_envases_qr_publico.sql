-- Envases de fluidos independientes, QR pÃºblico por sucursal y registro seguro de despachos.
CREATE TABLE IF NOT EXISTS public.stock_envases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  taller_id uuid NOT NULL REFERENCES public.talleres(id) ON DELETE CASCADE,
  producto_id uuid NOT NULL REFERENCES public.stock_productos(id) ON DELETE RESTRICT,
  tipo_envase text NOT NULL CHECK (tipo_envase IN ('tambor', 'bidon', 'otro')),
  capacidad_litros numeric(10,2) NOT NULL CHECK (capacidad_litros > 0 AND capacidad_litros <= 2000),
  litros_restantes numeric(10,2) NOT NULL CHECK (litros_restantes >= 0 AND litros_restantes <= capacidad_litros),
  marca text,
  color text,
  identificador text,
  activo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT stock_envases_producto_taller_fk UNIQUE (id, taller_id)
);
CREATE INDEX IF NOT EXISTS stock_envases_taller_activos_idx
  ON public.stock_envases (taller_id, activo, created_at DESC);

ALTER TABLE public.stock_movimientos
  ADD COLUMN IF NOT EXISTS envase_id uuid REFERENCES public.stock_envases(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS patente text,
  ADD COLUMN IF NOT EXISTS empleado_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS empleado_nombre text;

CREATE TABLE IF NOT EXISTS public.stock_qr_accesos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  taller_id uuid NOT NULL REFERENCES publ¶»§q«^