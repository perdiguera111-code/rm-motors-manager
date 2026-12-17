# Funciones de facturación

Estas funciones se ejecutan en Supabase Edge Functions y no en el navegador.

## Secretos requeridos

Configurar en el proyecto de desarrollo (no en Git):

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `MP_ACCESS_TOKEN` — credencial de prueba para sandbox; producción sólo al habilitar ventas.
- `MP_WEBHOOK_SECRET` — firma secreta configurada para la URL de webhook.
- `APP_BASE_URL` — URL HTTPS de la aplicación.
- `BILLING_ALLOWED_ORIGIN` — origen exacto del frontend, sin barra final.

Nunca usar prefijo `VITE_` para secretos.

## Funciones

- `billing-checkout`: requiere JWT válido. Resuelve la organización y verifica que el usuario sea propietario, ignora IDs de organización enviados por el cliente, consulta estado/historial, crea checkouts por organización, gestiona aceptación de cambios de cuota al sumar/reactivar sucursales y cancela la renovación mensual.
- `billing-admin`: requiere JWT válido y `app_metadata.platform_admin === true`; muestra organizaciones, suscripciones y pagos, y permite configurar precio base, sucursales incluidas, adicional por sucursal, licencia de por vida y días de gracia.
- `billing-webhook`: endpoint público, verifica HMAC-SHA256 con `x-signature` y consulta el recurso directamente en Mercado Pago antes de cambiar estados.

## Modelo de facturación por organización\n\nLa fuente canónica de suscripción es `suscripciones_empresa`: una sola suscripción y una sola factura para todas las sucursales activas de una organización. La tarifa mensual inicial es ARS 200.000 por hasta 3 sucursales activas y ARS 100.000 adicionales por cada sucursal activa desde la cuarta. `pagos_plataforma` conserva el desglose de sucursales, base y adicional. Antes de crear o reactivar una sucursal que requiere cambiar la cuota de una suscripción mensual activa, el propietario ve el importe nuevo, lo acepta y se actualiza la preaprobación en Mercado Pago. Al desactivar o archivar una sucursal se sincroniza el importe de futuras renovaciones.\n\nLa migración `20261217100200_facturacion_por_organizacion.sql` también incorpora la aceptación explícita y las reglas de servidor. Las suscripciones históricas de `suscripciones_taller` deben conciliarse manualmente antes de migrar organizaciones con pagos reales; no se deben modificar importes recurrentes existentes sin revisar cada cuenta.\n\n## Crear el administrador central

Un administrador con acceso privilegiado al SQL Editor puede conceder el atributo protegido en Auth:

```sql
UPDATE auth.users
SET raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
  || jsonb_build_object('platform_admin', true)
WHERE email = 'EMAIL_DEL_ADMINISTRADOR';
```

No usar `user_metadata`: el usuario puede editar sus propios metadatos. La función comprueba `app_metadata` validado por Supabase Auth en el servidor.

## Despliegue de desarrollo

Primero desplegar a un proyecto Supabase de desarrollo. No ejecutar contra producción.

```sh
supabase secrets set MP_ACCESS_TOKEN=... MP_WEBHOOK_SECRET=... APP_BASE_URL=... BILLING_ALLOWED_ORIGIN=...
supabase functions deploy billing-checkout
supabase functions deploy billing-admin
supabase functions deploy billing-webhook --no-verify-jwt
```

La configuración `verify_jwt=false` del webhook es necesaria porque Mercado Pago no envía JWT de Supabase; la firma HMAC sustituye esa autenticación.

## Pendiente antes de producción

- Probar ciclo mensual y pago único en sandbox con cuentas de prueba.
- Verificar el comportamiento real de los eventos de suscripción y pagos recurrentes de la cuenta Mercado Pago elegida.
- Probar de extremo a extremo el tratamiento de `subscription_authorized_payment` (renovaciones), reembolsos y contracargos.
- Validar períodos pagados usando los comprobantes de pago recurrentes, no sólo el estado general de la suscripción.
- Revisar el dominio definitivo y configurar notificaciones en la aplicación Mercado Pago.
- Revisar RLS, auditoría, rate limiting y manejo de errores antes de habilitar pagos reales.
