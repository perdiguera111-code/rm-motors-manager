-- Configuración persistente de presupuestos por orden.
-- Columnas nuevas con valores predeterminados seguros para órdenes existentes.
ALTER TABLE public.ordenes_trabajo
  ADD COLUMN IF NOT EXISTS presupuesto_iva_activo boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS presupuesto_iva_porcentaje numeric(5,2) NOT NULL DEFAULT 21,
  ADD COLUMN IF NOT EXISTS presupuesto_descuento_porcentaje numeric(5,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS presupuesto_bonificacion_porcentaje numeric(5,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS presupuesto_observaciones text,
  ADD COLUMN IF NOT EXISTS presupuesto_validez_dias integer NOT NULL DEFAULT 15;

ALTER TABLE public.ordenes_trabajo
  ADD CONSTRAINT ordenes_presupuesto_iva_rango
    CHECK (presupuesto_iva_porcentaje BETWEEN 0 AND 100) NOT VALID,
  ADD CONSTRAINT ordenes_presupuesto_descuento_rango
    CHECK (presupuesto_descuento_porcentaje BETWEEN 0 AND 100) NOT VALID,
  ADD CONSTRAINT ordenes_presupuesto_bonificacion_rango
    CHECK (presupuesto_bonificacion_porcentaje BETWEEN 0 AND 100) NOT VALID,
  ADD CONSTRAINT ordenes_presupuesto_validez_rango
    CHECK (presupuesto_validez_dias BETWEEN 1 AND 365) NOT VALID;
