-- Un mecánico puede tener un perfil distinto en cada sucursal a la que pertenece.
-- Conserva el perfil actual y evita que guardar uno en otra sucursal lo sobrescriba.
ALTER TABLE public.mecanicos_perfiles
  ADD COLUMN IF NOT EXISTS id uuid;

UPDATE public.mecanicos_perfiles
SET id = gen_random_uuid()
WHERE id IS NULL;

ALTER TABLE public.mecanicos_perfiles
  ALTER COLUMN id SET DEFAULT gen_random_uuid(),
  ALTER COLUMN id SET NOT NULL;

ALTER TABLE public.mecanicos_perfiles
  DROP CONSTRAINT IF EXISTS mecanicos_perfiles_pkey;

ALTER TABLE public.mecanicos_perfiles
  ADD CONSTRAINT mecanicos_perfiles_pkey PRIMARY KEY (id);

ALTER TABLE public.mecanicos_perfiles
  DROP CONSTRAINT IF EXISTS mecanicos_perfiles_taller_user_key;

ALTER TABLE public.mecanicos_perfiles
  ADD CONSTRAINT mecanicos_perfiles_taller_user_key UNIQUE (taller_id, user_id);

CREATE INDEX IF NOT EXISTS mecanicos_perfiles_usuario_sucursal_idx
  ON public.mecanicos_perfiles(user_id, taller_id);
