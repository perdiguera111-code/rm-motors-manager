-- Producto SaaS único: suscripción mensual o licencia de por vida.
-- Los importes quedan sin configurar hasta que el administrador defina el precio.
-- Aplicar primero en Supabase local/desarrollo. No ejecutar en producción sin revisión.

CREATE TABLE public.configuracion_comercial (
  id boolean PRIMARY KEY DEFAULT true CHECK (id = true),
  codigo_producto text NOT NULL DEFAULT 'rm-motors-manager-unico'
    CHECK (codigo_producto = 'rm-motors-manager-unico'),
  moneda text NOT NULL DEFAULT 'ARS' CHECK (moneda = 'ARS'),
  precio_mensual_centavos bigint CHECK (precio_mensual_centavos IS NULL OR precio_mensual_centavos > 0),
  precio_de_por_vida_centavos bigint CHECK (precio_de_por_vida_centavos IS NULL OR precio_de_por_vida_centavos > 0),
  dias_gracia integer NOT NULL DEFAULT 5 CHECK (dias_gracia BETWEEN 0 AND 30),
  actualizado_por uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  actualizado_en timestamptz NOT NULL DEFAULT now(),
  CHECK (
    precio_mensual_centavos IS NULL OR precio_de_por_vida_centavos IS NULL
    OR precio_de_por_vida_centavos > precio_mensual_centavos
  )
);

INSERT INTO public.configuracion_comercial (id)
VALUES (true)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE public.suscripciones_taller (
  taller_id uuid PRIMARY KEY REFERENCES public.talleres(id) ON DELETE CASCADE,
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
  creado_en timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (modalidad = 'de_por_vida' AND licencia_de_por_vida_otorgada_en IS NOT NULL
      AND estado IN ('activa','revocada') AND periodo_hasta IS NULL)
    OR
    (modalidad = 'mensual' AND licencia_de_por_vida_otorgada_en IS NULL)
    OR
    (modalidad = 'de_por_vida' AND licencia_de_por_vida_otorgada_en IS NULL
      AND estado IN ('pendiente','pago_pendiente','vencida'))
  ),
  CHECK (periodo_hasta IS NULL OR periodo_desde IS NULL OR periodo_hasta > periodo_desde)
);

CREATE TABLE public.pagos_plataforma (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  taller_id uuid NOT NULL REFERENCES public.talleres(id) ON DELETE RESTRICT,
  proveedor text NOT NULL CHECK (proveedor IN ('mercado_pago','administrador')),
  id_pago_proveedor text,
  clave_idempotencia text,
  modalidad text NOT NULL CHECK (modalidad IN ('mensual','de_por_vida')),
  importe_centavos bigint NOT NULL CHECK (importe_centavos > 0),
  moneda text NOT NULL DEFAULT 'ARS' CHECK (moneda = 'ARS'),
  estado text NOT NULL CHECK (estado IN ('pendiente','aprobado','rechazado','reembolsado','contracargo')),
  pagado_en timestamptz,
  referencia_externa text,
  metadata_segura jsonb NOT NULL DEFAULT '{}'::jsonb,
  creado_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE (proveedor, id_pago_proveedor),
  UNIQUE (proveedor, clave_idempotencia)
);

CREATE INDEX pagos_plataforma_taller_fecha_idx
  ON public.pagos_plataforma(taller_id, creado_en DESC);
CREATE INDEX suscripciones_taller_estado_idx
  ON public.suscripciones_taller(estado, modalidad);

-- La configuración y la facturación son datos de la plataforma, no del taller.
-- Sólo el backend confiable (service_role) puede leerlos o modificarlos.
ALTER TABLE public.configuracion_comercial ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suscripciones_taller ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pagos_plataforma ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.configuracion_comercial FROM anon, authenticated;
REVOKE ALL ON public.suscripciones_taller FROM anon, authenticated;
REVOKE ALL ON public.pagos_plataforma FROM anon, authenticated;
GRANT ALL ON public.configuracion_comercial TO service_role;
GRANT ALL ON public.suscripciones_taller TO service_role;
GRANT ALL ON public.pagos_plataforma TO service_role;

CREATE OR REPLACE FUNCTION public.tocar_suscripcion_taller()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.actualizado_en := now();
  RETURN NEW;
END $$;

CREATE TRIGGER suscripciones_taller_actualizado
  BEFORE UPDATE ON public.suscripciones_taller
  FOR EACH ROW EXECUTE FUNCTION public.tocar_suscripcion_taller();

COMMENT ON TABLE public.configuracion_comercial IS
  'Configuración del único producto SaaS. Los importes nulos impiden iniciar ventas hasta definirlos.';
COMMENT ON TABLE public.suscripciones_taller IS
  'Una sola modalidad de cobro por taller; ambas modalidades habilitan el mismo producto completo.';
COMMENT ON TABLE public.pagos_plataforma IS
  'Historial de pagos de la plataforma. No almacenar datos de tarjetas ni credenciales del proveedor.';
