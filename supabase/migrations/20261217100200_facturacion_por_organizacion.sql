-- Facturación por organización: una suscripción y una factura para todas las sucursales activas.
-- Tarifario aprobado: ARS 200.000 por hasta 3 sucursales; ARS 100.000 por cada sucursal activa adicional.
-- Aplicar primero en Supabase de desarrollo. No se ejecuta automáticamente en producción.

ALTER TABLE public.empresas
  ADD COLUMN IF NOT EXISTS taller_principal_id uuid REFERENCES public.talleres(id) ON DELETE RESTRICT;

UPDATE public.empresas e
SET taller_principal_id = (
  SELECT t.id FROM public.talleres t
  WHERE t.empresa_id = e.id
  ORDER BY t.created_at, t.id
  LIMIT 1
)
WHERE e.taller_principal_id IS NULL;

ALTER TABLE public.empresas
  ALTER COLUMN taller_principal_id SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS empresas_taller_principal_uidx
  ON public.empresas(taller_principal_id);

ALTER TABLE public.configuracion_comercial
  ADD COLUMN IF NOT EXISTS sucursales_incluidas integer NOT NULL DEFAULT 3
    CHECK (sucursales_incluidas BETWEEN 1 AND 100),
  ADD COLUMN IF NOT EXISTS precio_sucursal_adicional_centavos bigint NOT NULL DEFAULT 10000000
    CHECK (precio_sucursal_adicional_centavos > 0);

UPDATE public.configuracion_comercial
SET precio_mensual_centavos = coalesce(precio_mensual_centavos, 20000000),
    sucursales_incluidas = 3,
    precio_sucursal_adicional_centavos = 10000000
WHERE id = true;

CREATE TABLE IF NOT EXISTS public.suscripciones_empresa (
  empresa_id uuid PRIMARY KEY REFERENCES public.empresas(id) ON DELETE RESTRICT,
  taller_principal_id uuid NOT NULL REFERENCES public.talleres(id) ON DELETE RESTRICT,
  modalidad text NOT NULL CHECK (modalidad IN ('mensual','de_por_vida')),
  estado text NOT NULL DEFAULT 'pendiente'
    CHECK (estado IN ('pendiente','activa','pago_pendiente','cancelada','vencida','revocada')),
  proveedor text NOT NULL DEFAULT 'mercado_pago'
    CHECK (proveedor IN ('mercado_pago','administrador')),
  id_suscripcion_proveedor text UNIQUE,
  id_cliente_proveedor text,
  periodo_desde timestamptz,
  periodo_hasta timestamptz,
  gracia_hasta timestamptz,
  licencia_de_por_vida_otorgada_en timestamptz,
  cancelar_al_final_del_periodo boolean NOT NULL DEFAULT false,
  sucursales_facturadas integer NOT NULL DEFAULT 1 CHECK (sucursales_facturadas BETWEEN 1 AND 100),
  precio_base_centavos bigint CHECK (precio_base_centavos IS NULL OR precio_base_centavos > 0),
  adicional_centavos bigint NOT NULL DEFAULT 0 CHECK (adicional_centavos >= 0),
  importe_total_centavos bigint CHECK (importe_total_centavos IS NULL OR importe_total_centavos > 0),
  pago_dividido_habilitado boolean NOT NULL DEFAULT false,
  pago_dividido_bloqueado boolean NOT NULL DEFAULT false,
  oportunidades_regularizacion_usadas integer NOT NULL DEFAULT 0
    CHECK (oportunidades_regularizacion_usadas BETWEEN 0 AND 3),
  saldo_pendiente_centavos bigint NOT NULL DEFAULT 0 CHECK (saldo_pendiente_centavos >= 0),
  ultimo_incumplimiento_en timestamptz,
  beneficio_restituido_en timestamptz,
  beneficio_restituido_por uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  creado_en timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (modalidad = 'de_por_vida' AND licencia_de_por_vida_otorgada_en IS NOT NULL
      AND estado IN ('activa','revocada') AND periodo_hasta IS NULL)
    OR (modalidad = 'mensual' AND licencia_de_por_vida_otorgada_en IS NULL)
    OR (modalidad = 'de_por_vida' AND licencia_de_por_vida_otorgada_en IS NULL
      AND estado IN ('pendiente','pago_pendiente','vencida'))
  ),
  CHECK (periodo_hasta IS NULL OR periodo_desde IS NULL OR periodo_hasta > periodo_desde)
);

CREATE INDEX IF NOT EXISTS suscripciones_empresa_estado_idx
  ON public.suscripciones_empresa(estado, modalidad);
CREATE INDEX IF NOT EXISTS suscripciones_empresa_principal_idx
  ON public.suscripciones_empresa(taller_principal_id);

ALTER TABLE public.pagos_plataforma
  ADD COLUMN IF NOT EXISTS empresa_id uuid REFERENCES public.empresas(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS sucursales_facturadas integer CHECK (sucursales_facturadas IS NULL OR sucursales_facturadas BETWEEN 1 AND 100),
  ADD COLUMN IF NOT EXISTS precio_base_centavos bigint CHECK (precio_base_centavos IS NULL OR precio_base_centavos > 0),
  ADD COLUMN IF NOT EXISTS adicional_centavos bigint NOT NULL DEFAULT 0 CHECK (adicional_centavos >= 0);

UPDATE public.pagos_plataforma p
SET empresa_id = t.empresa_id,
    sucursales_facturadas = coalesce(p.sucursales_facturadas, 1),
    precio_base_centavos = coalesce(p.precio_base_centavos, p.importe_centavos)
FROM public.talleres t
WHERE p.taller_id = t.id AND p.empresa_id IS NULL;

CREATE INDEX IF NOT EXISTS pagos_plataforma_empresa_fecha_idx
  ON public.pagos_plataforma(empresa_id, creado_en DESC);

ALTER TABLE public.solicitudes_ayuda_pago
  ADD COLUMN IF NOT EXISTS empresa_id uuid REFERENCES public.empresas(id) ON DELETE RESTRICT;

UPDATE public.solicitudes_ayuda_pago s
SET empresa_id = t.empresa_id
FROM public.talleres t
WHERE s.taller_id = t.id AND s.empresa_id IS NULL;

CREATE INDEX IF NOT EXISTS solicitudes_ayuda_empresa_fecha_idx
  ON public.solicitudes_ayuda_pago(empresa_id, creado_en DESC);

CREATE TABLE IF NOT EXISTS public.aceptaciones_precio_sucursal (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE RESTRICT,
  usuario_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  sucursales_activas_aceptadas integer NOT NULL CHECK (sucursales_activas_aceptadas BETWEEN 1 AND 100),
  precio_mensual_centavos bigint NOT NULL CHECK (precio_mensual_centavos > 0),
  creado_en timestamptz NOT NULL DEFAULT now(),
  consumido_en timestamptz
);

CREATE INDEX IF NOT EXISTS aceptaciones_precio_sucursal_pendientes_idx
  ON public.aceptaciones_precio_sucursal(empresa_id, sucursales_activas_aceptadas, creado_en DESC)
  WHERE consumido_en IS NULL;

ALTER TABLE public.suscripciones_empresa ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aceptaciones_precio_sucursal ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.suscripciones_empresa, public.aceptaciones_precio_sucursal FROM anon, authenticated;
GRANT ALL ON public.suscripciones_empresa, public.aceptaciones_precio_sucursal TO service_role;
GRANT ALL ON public.suscripciones_empresa, public.aceptaciones_precio_sucursal TO service_role;

CREATE OR REPLACE FUNCTION public.tocar_suscripcion_empresa()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.actualizado_en := now();
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS suscripciones_empresa_actualizado ON public.suscripciones_empresa;
CREATE TRIGGER suscripciones_empresa_actualizado
  BEFORE UPDATE ON public.suscripciones_empresa
  FOR EACH ROW EXECUTE FUNCTION public.tocar_suscripcion_empresa();

-- La RPC también exige una aceptación del precio nuevo cuando una sucursal adicional
-- incrementa el importe de una suscripción mensual activa.
CREATE OR REPLACE FUNCTION public.crear_sucursal(
  _nombre text,
  _direccion text DEFAULT NULL,
  _telefono text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_empresa_id uuid;
  v_taller_id uuid;
  v_sucursales_actuales integer;
  v_sucursales_nuevas integer;
  v_base bigint;
  v_adicional bigint;
  v_incluidas integer;
  v_precio_nuevo bigint;
  v_suscripcion public.suscripciones_empresa%ROWTYPE;
  v_aceptacion_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'No autenticado' USING ERRCODE = '42501';
  END IF;
  IF coalesce(length(trim(_nombre)), 0) NOT BETWEEN 2 AND 140 THEN
    RAISE EXCEPTION 'El nombre de la sucursal debe tener entre 2 y 140 caracteres';
  END IF;

  SELECT t.empresa_id INTO v_empresa_id
  FROM public.perfiles_usuarios p
  JOIN public.talleres t ON t.id = p.taller_activo_id
  JOIN public.empresa_miembros em ON em.empresa_id = t.empresa_id
  WHERE p.user_id = auth.uid() AND em.user_id = auth.uid()
    AND em.rol = 'propietario'
  LIMIT 1;

  IF v_empresa_id IS NULL THEN
    RAISE EXCEPTION 'Sólo el propietario de la empresa puede crear sucursales' USING ERRCODE = '42501';
  END IF;

  SELECT count(*)::integer INTO v_sucursales_actuales
  FROM public.talleres
  WHERE empresa_id = v_empresa_id AND coalesce(activa, true) AND archivado_en IS NULL;
  v_sucursales_nuevas := v_sucursales_actuales + 1;

  SELECT precio_mensual_centavos, sucursales_incluidas, precio_sucursal_adicional_centavos
  INTO v_base, v_incluidas, v_adicional
  FROM public.configuracion_comercial WHERE id = true;

  IF v_base IS NOT NULL THEN
    v_precio_nuevo := v_base + greatest(0, v_sucursales_nuevas - v_incluidas) * v_adicional;
    SELECT * INTO v_suscripcion
    FROM public.suscripciones_empresa
    WHERE empresa_id = v_empresa_id AND modalidad = 'mensual' AND estado = 'activa'
    LIMIT 1;

    IF FOUND AND v_sucursales_nuevas > v_incluidas THEN
      SELECT id INTO v_aceptacion_id
      FROM public.aceptaciones_precio_sucursal
      WHERE empresa_id = v_empresa_id
        AND usuario_id = auth.uid()
        AND sucursales_activas_aceptadas = v_sucursales_nuevas
        AND precio_mensual_centavos = v_precio_nuevo
        AND consumido_en IS NULL
      ORDER BY creado_en DESC
      LIMIT 1;
      IF v_aceptacion_id IS NULL THEN
        RAISE EXCEPTION 'La nueva sucursal requiere que revises y aceptes el importe mensual de la organización.'
          USING ERRCODE = 'P0001';
      END IF;
    END IF;
  END IF;

  INSERT INTO public.talleres (nombre, telefono, direccion, logo_url, creado_por, empresa_id)
  VALUES (trim(_nombre), nullif(trim(_telefono), ''), nullif(trim(_direccion), ''), NULL, auth.uid(), v_empresa_id)
  RETURNING id INTO v_taller_id;

  INSERT INTO public.user_roles (user_id, taller_id, role)
  SELECT em.user_id, v_taller_id, 'dueno'::public.rol_taller
  FROM public.empresa_miembros em
  WHERE em.empresa_id = v_empresa_id AND em.rol = 'propietario'
  ON CONFLICT (user_id, taller_id, role) DO NOTHING;

  INSERT INTO public.empresa_sucursal_accesos (empresa_id, taller_id, user_id, puede_administrar)
  SELECT v_empresa_id, v_taller_id, em.user_id, true
  FROM public.empresa_miembros em
  WHERE em.empresa_id = v_empresa_id AND em.rol = 'propietario'
  ON CONFLICT (taller_id, user_id) DO NOTHING;

  UPDATE public.perfiles_usuarios SET taller_activo_id = v_taller_id WHERE user_id = auth.uid();

  IF v_aceptacion_id IS NOT NULL THEN
    UPDATE public.aceptaciones_precio_sucursal SET consumido_en = now() WHERE id = v_aceptacion_id;
  END IF;

  RETURN v_taller_id;
END;
$$;

REVOKE ALL ON FUNCTION public.crear_sucursal(text,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crear_sucursal(text,text,text) TO authenticated;

COMMENT ON TABLE public.suscripciones_empresa IS
  'Suscripción única de la organización principal; factura una vez por todas sus sucursales activas.';
COMMENT ON COLUMN public.pagos_plataforma.sucursales_facturadas IS
  'Cantidad de sucursales activas incluidas en el importe de este pago.';
COMMENT ON TABLE public.aceptaciones_precio_sucursal IS
  'Registro de aceptación expresa del nuevo precio mensual antes de agregar una sucursal que aumenta el total.';

CREATE OR REPLACE FUNCTION public.reactivar_sucursal(_taller_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_empresa_id uuid;
  v_activa boolean;
  v_actuales integer;
  v_nuevas integer;
  v_base bigint;
  v_adicional bigint;
  v_incluidas integer;
  v_precio bigint;
  v_suscripcion public.suscripciones_empresa%ROWTYPE;
  v_aceptacion_id uuid;
BEGIN
  SELECT t.empresa_id, coalesce(t.activa, true)
  INTO v_empresa_id, v_activa
  FROM public.talleres t
  JOIN public.empresa_miembros em ON em.empresa_id = t.empresa_id
  WHERE t.id = _taller_id AND em.user_id = auth.uid() AND em.rol = 'propietario'
  LIMIT 1;
  IF v_empresa_id IS NULL THEN
    RAISE EXCEPTION 'No tenés permiso para administrar esta sucursal' USING ERRCODE = '42501';
  END IF;
  IF v_activa THEN RETURN true; END IF;

  SELECT count(*)::integer INTO v_actuales
  FROM public.talleres
  WHERE empresa_id = v_empresa_id AND coalesce(activa, true) AND archivado_en IS NULL;
  v_nuevas := v_actuales + 1;
  SELECT precio_mensual_centavos, sucursales_incluidas, precio_sucursal_adicional_centavos
  INTO v_base, v_incluidas, v_adicional
  FROM public.configuracion_comercial WHERE id = true;
  v_precio := v_base + greatest(0, v_nuevas - v_incluidas) * v_adicional;

  SELECT * INTO v_suscripcion
  FROM public.suscripciones_empresa
  WHERE empresa_id = v_empresa_id AND modalidad = 'mensual' AND estado = 'activa'
  LIMIT 1;
  IF FOUND AND v_nuevas > v_incluidas THEN
    SELECT id INTO v_aceptacion_id
    FROM public.aceptaciones_precio_sucursal
    WHERE empresa_id = v_empresa_id
      AND usuario_id = auth.uid()
      AND sucursales_activas_aceptadas = v_nuevas
      AND precio_mensual_centavos = v_precio
      AND consumido_en IS NULL
    ORDER BY creado_en DESC
    LIMIT 1;
    IF v_aceptacion_id IS NULL THEN
      RAISE EXCEPTION 'La reactivación aumenta o confirma el precio por sucursales. Revisá y aceptá el importe antes de continuar.'
        USING ERRCODE = 'P0001';
    END IF;
  END IF;

  UPDATE public.talleres SET activa = true, archivado_en = NULL WHERE id = _taller_id;
  IF v_aceptacion_id IS NOT NULL THEN
    UPDATE public.aceptaciones_precio_sucursal SET consumido_en = now() WHERE id = v_aceptacion_id;
  END IF;
  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.reactivar_sucursal(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reactivar_sucursal(uuid) TO authenticated;

