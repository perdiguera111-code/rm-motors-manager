ALTER TABLE public.vehiculos
  ADD COLUMN IF NOT EXISTS motor text,
  ADD COLUMN IF NOT EXISTS tipo text,
  ADD COLUMN IF NOT EXISTS uso text;
