-- Un vehículo puede permanecer registrado sin un QR activo.
-- El inventario reutilizable administra la asignación y revocación de tokens.
ALTER TABLE public.vehiculos
  ALTER COLUMN qr_token DROP NOT NULL;
