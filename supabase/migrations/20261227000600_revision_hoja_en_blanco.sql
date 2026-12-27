-- Permite crear hojas de revisión para clientes y vehículos aún no registrados.
ALTER TABLE public.revisiones_mecanico
  ADD COLUMN IF NOT EXISTS cliente_nombre text,
  ADD COLUMN IF NOT EXISTS cliente_telefono text;

ALTER TABLE public.revisiones_mecanico
  ADD CONSTRAINT revisiones_mecanico_hoja_manual_chk
  CHECK (
    vehiculo_id IS NOT NULL
    OR (
      nullif(trim(coalesce(cliente_nombre,'')), '') IS NOT NULL
      AND nullif(trim(coalesce(patente_ingresada,'')), '') IS NOT NULL
      AND nullif(trim(coalesce(marca_ingresada,'')), '') IS NOT NULL
      AND nullif(trim(coalesce(modelo_ingresado,'')), '') IS NOT NULL
    )
  ) NOT VALID;
