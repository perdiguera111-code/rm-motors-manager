-- Inventario de QR reutilizables. Cada código existe antes de asociarse a un vehículo.
CREATE TABLE public.codigos_qr (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  taller_id uuid NOT NULL DEFAULT public.mi_taller_id()
    REFERENCES public.talleres(id) ON DELETE CASCADE,
  codigo text NOT NULL UNIQUE CHECK (length(codigo) >= 16),
  estado text NOT NULL DEFAULT 'disponible'
    CHECK (estado IN ('disponible','asignado','desactivado')),
  vehiculo_id uuid REFERENCES public.vehiculos(id) ON DELETE SET NULL,
  etiqueta text,
  creado_por uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  asignado_en timestamptz,
  CONSTRAINT codigos_qr_estado_vinculo_check CHECK (
    (estado = 'asignado' AND vehiculo_id IS NOT NULL) OR
    (estado IN ('disponible','desactivado') AND vehiculo_id IS NULL)
  )
);

CREATE INDEX codigos_qr_taller_estado_idx
  ON public.codigos_qr(taller_id, estado, created_at DESC);
CREATE INDEX codigos_qr_vehiculo_idx
  ON public.codigos_qr(vehiculo_id);

ALTER TABLE public.codigos_qr ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.codigos_qr TO authenticated;
GRANT ALL ON public.codigos_qr TO service_role;

CREATE POLICY "Taller consulta inventario QR" ON public.codigos_qr
  FOR SELECT TO authenticated USING (taller_id = public.mi_taller_id());
CREATE POLICY "Taller importa inventario QR" ON public.codigos_qr
  FOR INSERT TO authenticated WITH CHECK (taller_id = public.mi_taller_id());
CREATE POLICY "Taller actualiza inventario QR" ON public.codigos_qr
  FOR UPDATE TO authenticated USING (taller_id = public.mi_taller_id())
  WITH CHECK (taller_id = public.mi_taller_id());
CREATE POLICY "Taller elimina inventario QR" ON public.codigos_qr
  FOR DELETE TO authenticated USING (taller_id = public.mi_taller_id());

COMMENT ON TABLE public.codigos_qr IS
  'Inventario de identificadores QR reutilizables, asignados a un vehículo sólo al activar su vínculo.';
