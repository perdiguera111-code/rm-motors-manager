-- R&M Motors Manager · revisión de 15 puntos (base QA)
-- Cambios aditivos: no elimina ni reescribe registros existentes.
ALTER TABLE public.vehiculos
  ADD COLUMN IF NOT EXISTS foto_path text;

ALTER TABLE public.turnos
  ADD COLUMN IF NOT EXISTS cliente_nuevo_nombre text,
  ADD COLUMN IF NOT EXISTS cliente_nuevo_telefono text;

ALTER TABLE public.talleres
  ADD COLUMN IF NOT EXISTS activa boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS archivado_en timestamptz;

CREATE INDEX IF NOT EXISTS turnos_cliente_nuevo_nombre_idx
  ON public.turnos (taller_id, cliente_nuevo_nombre)
  WHERE cliente_id IS NULL AND cliente_nuevo_nombre IS NOT NULL;

-- Fotos de vehículos: bucket privado; el portal público recibe sólo una URL firmada.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('vehicle-photos', 'vehicle-photos', false, 5242880, ARRAY['image/jpeg','image/png','image/webp'])
ON CONFLICT (id) DO UPDATE
SET file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Taller carga fotos de sus vehículos" ON storage.objects;
CREATE POLICY "Taller carga fotos de sus vehículos"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'vehicle-photos'
  AND (storage.foldername(name))[1] = (SELECT public.mi_taller_id())::text
);

DROP POLICY IF EXISTS "Taller consulta fotos de sus vehículos" ON storage.objects;
CREATE POLICY "Taller consulta fotos de sus vehículos"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'vehicle-photos'
  AND (storage.foldername(name))[1] = (SELECT public.mi_taller_id())::text
);

DROP POLICY IF EXISTS "Taller actualiza fotos de sus vehículos" ON storage.objects;
CREATE POLICY "Taller actualiza fotos de sus vehículos"
ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id = 'vehicle-photos'
  AND (storage.foldername(name))[1] = (SELECT public.mi_taller_id())::text
)
WITH CHECK (
  bucket_id = 'vehicle-photos'
  AND (storage.foldername(name))[1] = (SELECT public.mi_taller_id())::text
);

DROP POLICY IF EXISTS "Taller elimina fotos de sus vehículos" ON storage.objects;
CREATE POLICY "Taller elimina fotos de sus vehículos"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'vehicle-photos'
  AND (storage.foldername(name))[1] = (SELECT public.mi_taller_id())::text
);

-- Catálogo inicial de familias DTC. Es una guía de búsqueda, no un diagnóstico concluyente.
CREATE TABLE IF NOT EXISTS public.catalogo_dtc (
  codigo text PRIMARY KEY,
  descripcion text NOT NULL,
  categoria text NOT NULL DEFAULT 'General'
);
ALTER TABLE public.catalogo_dtc ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Usuarios autenticados consultan catálogo DTC" ON public.catalogo_dtc;
CREATE POLICY "Usuarios autenticados consultan catálogo DTC"
ON public.catalogo_dtc FOR SELECT TO authenticated USING (true);

INSERT INTO public.catalogo_dtc (codigo, descripcion, categoria) VALUES
('P0100-P0109','Caudalímetro y presión de aire','Admisión'),
('P0110-P0119','Temperatura del aire de admisión','Admisión'),
('P0120-P0129','Acelerador y temperatura del refrigerante','Motor'),
('P0130-P0167','Sondas lambda y calefacción','Emisiones'),
('P0170-P0175','Mezcla pobre o rica','Combustible'),
('P0200-P0208','Circuito de inyectores','Combustible'),
('P0300-P0312','Fallos de encendido','Encendido'),
('P0325-P0339','Sensor de detonación y cigüeñal','Sensores'),
('P0340-P0349','Sensor de árbol de levas','Sensores'),
('P0400-P0409','Sistema EGR','Emisiones'),
('P0420-P0430','Eficiencia del catalizador','Emisiones'),
('P0440-P0457','Sistema EVAP','Emisiones'),
('P0500-P0507','Velocidad del vehículo y ralentí','Control'),
('P0560-P0563','Tensión del sistema','Eléctrico'),
('P0600-P0607','Comunicación y ECU','Electrónico'),
('P0700-P0799','Transmisión automática','Transmisión'),
('P2100-P2119','Control electrónico del acelerador','Aceleración'),
('P2120-P2138','Posición del pedal y acelerador','Aceleración')
ON CONFLICT (codigo) DO UPDATE SET descripcion = EXCLUDED.descripcion, categoria = EXCLUDED.categoria;

-- Casos colaborativos: deliberadamente no contiene cliente, patente, VIN ni identificadores de vehículos.
CREATE TABLE IF NOT EXISTS public.casos_diagnostico_compartidos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo_dtc text NOT NULL,
  marca text,
  modelo text,
  anio integer,
  motor text,
  sintomas text NOT NULL,
  pruebas_realizadas text,
  solucion text,
  estado text NOT NULL DEFAULT 'pendiente'
    CHECK (estado IN ('resuelto','no_resuelto','pendiente')),
  taller_origen_id uuid NOT NULL REFERENCES public.talleres(id) ON DELETE RESTRICT,
  creado_por uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (length(trim(codigo_dtc)) BETWEEN 3 AND 16),
  CHECK (length(trim(sintomas)) BETWEEN 3 AND 3000),
  CHECK (solucion IS NULL OR length(solucion) <= 3000)
);
CREATE INDEX IF NOT EXISTS casos_diagnostico_compartidos_codigo_idx
  ON public.casos_diagnostico_compartidos (upper(codigo_dtc), created_at DESC);
CREATE INDEX IF NOT EXISTS casos_diagnostico_compartidos_vehiculo_idx
  ON public.casos_diagnostico_compartidos (lower(marca), lower(modelo), anio);

ALTER TABLE public.casos_diagnostico_compartidos ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Talleres consultan casos anonimizados" ON public.casos_diagnostico_compartidos;
CREATE POLICY "Talleres consultan casos anonimizados"
ON public.casos_diagnostico_compartidos FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Mecanicos comparten casos anonimizados" ON public.casos_diagnostico_compartidos;
CREATE POLICY "Mecanicos comparten casos anonimizados"
ON public.casos_diagnostico_compartidos FOR INSERT TO authenticated
WITH CHECK (
  creado_por = (SELECT auth.uid())
  AND taller_origen_id = (SELECT public.mi_taller_id())
);
DROP POLICY IF EXISTS "Autor actualiza su caso compartido" ON public.casos_diagnostico_compartidos;
CREATE POLICY "Autor actualiza su caso compartido"
ON public.casos_diagnostico_compartidos FOR UPDATE TO authenticated
USING (creado_por = (SELECT auth.uid()))
WITH CHECK (
  creado_por = (SELECT auth.uid())
  AND taller_origen_id = (SELECT public.mi_taller_id())
);
DROP POLICY IF EXISTS "Autor elimina su caso compartido" ON public.casos_diagnostico_compartidos;
CREATE POLICY "Autor elimina su caso compartido"
ON public.casos_diagnostico_compartidos FOR DELETE TO authenticated
USING (creado_por = (SELECT auth.uid()));
