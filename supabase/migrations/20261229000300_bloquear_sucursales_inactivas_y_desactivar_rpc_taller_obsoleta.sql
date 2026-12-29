-- Evitar que RLS y las funciones de la aplicación sigan usando sucursales inactivas.
CREATE OR REPLACE FUNCTION public.mi_taller_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT p.taller_activo_id
  FROM public.perfiles_usuarios p
  JOIN public.talleres t ON t.id = p.taller_activo_id
  WHERE p.user_id = auth.uid()
    AND coalesce(t.activa, true)
    AND (
      EXISTS (
        SELECT 1 FROM public.empresa_miembros em
        WHERE em.empresa_id = t.empresa_id
          AND em.user_id = auth.uid()
          AND em.rol = 'propietario'
      )
      OR EXISTS (
        SELECT 1 FROM public.empresa_sucursal_accesos a
        WHERE a.empresa_id = t.empresa_id
          AND a.taller_id = t.id
          AND a.user_id = auth.uid()
      )
    )
  LIMIT 1
$function$;

CREATE OR REPLACE FUNCTION public.validar_sucursal_activa_perfil()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.taller_id IS DISTINCT FROM OLD.taller_id THEN
    RAISE EXCEPTION 'El taller de origen del perfil no se puede modificar';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.talleres t
    WHERE t.id = NEW.taller_activo_id
      AND coalesce(t.activa, true)
      AND (
        EXISTS (
          SELECT 1 FROM public.empresa_miembros em
          WHERE em.empresa_id = t.empresa_id
            AND em.user_id = NEW.user_id
            AND em.rol = 'propietario'
        )
        OR EXISTS (
          SELECT 1 FROM public.empresa_sucursal_accesos a
          WHERE a.empresa_id = t.empresa_id
            AND a.taller_id = t.id
            AND a.user_id = NEW.user_id
        )
      )
  ) THEN
    RAISE EXCEPTION 'El usuario no tiene acceso a una sucursal activa'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$function$;

-- Esta RPC antigua no tiene uso en el código actual y no crea empresa_id ni taller_activo_id.
-- Se deshabilita hasta implementar un flujo de alta controlado para nuevas empresas.
REVOKE EXECUTE ON FUNCTION public.crear_taller(text,text,text,text) FROM authenticated;
