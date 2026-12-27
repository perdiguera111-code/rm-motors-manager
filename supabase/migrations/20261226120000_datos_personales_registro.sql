-- Datos personales declarados durante el registro de la cuenta.
ALTER TABLE public.perfiles_usuarios
  ADD COLUMN IF NOT EXISTS apellido text,
  ADD COLUMN IF NOT EXISTS dni text,
  ADD COLUMN IF NOT EXISTS telefono text;

CREATE OR REPLACE FUNCTION public.crear_taller(_nombre text, _telefono text, _direccion text, _logo_url text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _id uuid;
  _meta jsonb := coalesce(auth.jwt() -> 'user_metadata', '{}'::jsonb);
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'No autenticado'; END IF;
  IF EXISTS (SELECT 1 FROM public.perfiles_usuarios WHERE user_id = auth.uid()) THEN
    RAISE EXCEPTION 'El usuario ya tiene un taller';
  END IF;
  IF coalesce(trim(_nombre), '') = '' THEN RAISE EXCEPTION 'El nombre es obligatorio'; END IF;

  INSERT INTO public.talleres (nombre, telefono, direccion, logo_url, creado_por)
  VALUES (trim(_nombre), _telefono, _direccion, _logo_url, auth.uid())
  RETURNING id INTO _id;

  INSERT INTO public.perfiles_usuarios (user_id, taller_id, nombre, apellido, dni, telefono)
  VALUES (
    auth.uid(),
    _id,
    nullif(trim(coalesce(_meta ->> 'nombre', '')), ''),
    nullif(trim(coalesce(_meta ->> 'apellido', '')), ''),
    nullif(regexp_replace(coalesce(_meta ->> 'dni', ''), '[^0-9]', '', 'g'), ''),
    nullif(trim(coalesce(_meta ->> 'telefono', '')), '')
  );

  INSERT INTO public.user_roles (user_id, taller_id, role)
  VALUES (auth.uid(), _id, 'dueno');
  RETURN _id;
END;
$$;

REVOKE ALL ON FUNCTION public.crear_taller(text,text,text,text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.crear_taller(text,text,text,text) TO authenticated;
