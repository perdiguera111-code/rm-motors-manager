-- Une las dos cuentas/talleres preexistentes de R&M Motors en una sola empresa.
-- Cada taller conserva su propio taller_id y sus registros; sólo se comparte la empresa.
DO $$
DECLARE
  v_empresa_principal uuid;
  v_empresa_secundaria uuid;
  v_cantidad_principal integer;
  v_cantidad_secundaria integer;
BEGIN
  SELECT count(*) INTO v_cantidad_principal
  FROM public.empresas WHERE lower(trim(nombre)) = lower('R&M Motors');
  SELECT count(*) INTO v_cantidad_secundaria
  FROM public.empresas WHERE lower(trim(nombre)) = lower('rym motors');
  IF v_cantidad_principal = 1 THEN
    SELECT id INTO v_empresa_principal FROM public.empresas WHERE lower(trim(nombre)) = lower('R&M Motors');
  END IF;
  IF v_cantidad_secundaria = 1 THEN
    SELECT id INTO v_empresa_secundaria FROM public.empresas WHERE lower(trim(nombre)) = lower('rym motors');
  END IF;

  -- En otros entornos (por ejemplo QA ya consolidado) no hay nada que fusionar.
  IF v_cantidad_principal = 0 AND v_cantidad_secundaria = 0 THEN
    RETURN;
  END IF;
  IF v_cantidad_principal <> 1 OR v_cantidad_secundaria <> 1
     OR v_empresa_principal = v_empresa_secundaria THEN
    RAISE EXCEPTION 'No se pudo identificar de forma inequívoca las dos empresas de R&M Motors';
  END IF;

  -- Conserva todos los miembros y eleva el rol al más alto que ya poseían.
  INSERT INTO public.empresa_miembros (empresa_id, user_id, rol)
  SELECT v_empresa_principal, user_id, rol
  FROM public.empresa_miembros
  WHERE empresa_id = v_empresa_secundaria
  ON CONFLICT (empresa_id, user_id) DO UPDATE
  SET rol = CASE
    WHEN public.empresa_miembros.rol = 'propietario' OR EXCLUDED.rol = 'propietario' THEN 'propietario'
    WHEN public.empresa_miembros.rol = 'encargado' OR EXCLUDED.rol = 'encargado' THEN 'encargado'
    ELSE 'empleado'
  END;

  -- Traslada los permisos explícitos de cada sucursal a la empresa unificada.
  UPDATE public.empresa_sucursal_accesos
  SET empresa_id = v_empresa_principal
  WHERE empresa_id = v_empresa_secundaria;

  -- Los registros operativos no se mueven: cada uno sigue perteneciendo a su sucursal.
  UPDATE public.talleres
  SET empresa_id = v_empresa_principal
  WHERE empresa_id = v_empresa_secundaria;

  -- Conserva auditoría y elementos de papelera bajo la nueva empresa.
  UPDATE public.auditoria_actividad
  SET empresa_id = v_empresa_principal
  WHERE empresa_id = v_empresa_secundaria;
  UPDATE public.papelera_registros
  SET empresa_id = v_empresa_principal
  WHERE empresa_id = v_empresa_secundaria;

  -- Ambos propietarios obtienen acceso administrativo a ambas sucursales.
  INSERT INTO public.empresa_sucursal_accesos (empresa_id, taller_id, user_id, puede_administrar)
  SELECT v_empresa_principal, t.id, em.user_id, true
  FROM public.talleres t
  JOIN public.empresa_miembros em
    ON em.empresa_id = v_empresa_principal AND em.rol = 'propietario'
  WHERE t.empresa_id = v_empresa_principal
  ON CONFLICT (taller_id, user_id) DO UPDATE
  SET empresa_id = EXCLUDED.empresa_id, puede_administrar = true;

  -- has_role() consulta user_roles por sucursal; reflejamos el rol de propietario
  -- en ambas sucursales para que las políticas RLS sigan funcionando.
  UPDATE public.user_roles ur
  SET role = 'dueno'::public.rol_taller
  FROM public.empresa_miembros em, public.talleres t
  WHERE em.empresa_id = v_empresa_principal
    AND em.rol = 'propietario'
    AND t.empresa_id = v_empresa_principal
    AND ur.user_id = em.user_id
    AND ur.taller_id = t.id;

  INSERT INTO public.user_roles (user_id, taller_id, role)
  SELECT em.user_id, t.id, 'dueno'::public.rol_taller
  FROM public.empresa_miembros em
  CROSS JOIN public.talleres t
  WHERE em.empresa_id = v_empresa_principal
    AND em.rol = 'propietario'
    AND t.empresa_id = v_empresa_principal
    AND NOT EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = em.user_id AND ur.taller_id = t.id
    );

  -- La empresa secundaria queda vacía y se elimina; los datos de las sucursales permanecen.
  DELETE FROM public.empresa_miembros WHERE empresa_id = v_empresa_secundaria;
  DELETE FROM public.empresas WHERE id = v_empresa_secundaria;
END;
$$;