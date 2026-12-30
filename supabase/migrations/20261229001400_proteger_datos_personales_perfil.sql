-- Los integrantes sólo necesitan ver nombres y referencias de perfil de su sucursal.
-- DNI y teléfono personal quedan fuera del SELECT general para evitar exposición entre compañeros.
REVOKE SELECT ON TABLE public.perfiles_usuarios FROM authenticated;
GRANT SELECT (user_id, taller_id, nombre, apellido, created_at, taller_activo_id)
  ON TABLE public.perfiles_usuarios TO authenticated;
