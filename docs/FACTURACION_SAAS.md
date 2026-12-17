# Facturación SaaS — R&M Motors Manager

## Decisión comercial

R&M Motors Manager se comercializa como **un único producto y un único plan**. No existen niveles Básico, Pro o Premium ni funciones habilitadas por categoría de precio.

La suscripción se cobra **por organización**, no por sucursal. Una organización puede agrupar varios talleres/sucursales bajo una única cuenta de facturación, con datos y permisos separados por sucursal.

Cada organización puede elegir una de estas dos modalidades de pago, con exactamente las mismas funciones:

1. **Mensual:** suscripción recurrente cobrada mes a mes.
2. **De por vida:** un único pago mayor que el precio de un mes, que otorga una licencia permanente del producto. La aplicabilidad y el alcance de esta modalidad para organizaciones con múltiples sucursales deberán respetar el precio y las condiciones comerciales configuradas.

La modalidad de pago no modifica los permisos funcionales, los módulos disponibles ni la prioridad de las actualizaciones.

## Tarifario mensual por organización (decisión comercial aprobada)

Importes acordados como referencia comercial en ARS:

- **ARS 200.000 por mes** para una organización con entre **1 y 3 sucursales activas**.
- Desde la cuarta sucursal activa, sumar **ARS 100.000 mensuales por cada sucursal activa adicional**.

Ejemplos:

| Sucursales activas | Total mensual |
|---:|---:|
| 1 | ARS 200.000 |
| 2 | ARS 200.000 |
| 3 | ARS 200.000 |
| 4 | ARS 300.000 |
| 5 | ARS 400.000 |
| 6 | ARS 500.000 |
| 7 | ARS 600.000 |
| 10 | ARS 900.000 |

### Reglas de conteo y vinculación

- La organización principal recibe una única factura por el total correspondiente a todas sus sucursales activas.
- Las sucursales incorporadas mediante invitación aceptada se cuentan dentro de la organización que las agrupa.
- Las invitaciones encadenadas no crean franquicias de sucursales ni permiten eludir el adicional: el conteo considera todas las sucursales activas pertenecientes a la misma organización, sin importar quién haya enviado la invitación.
- La vinculación de un taller existente requiere aceptación/autorización de su titular. No debe transferirse ni mezclarse información automáticamente.
- Cada sucursal mantiene separados sus clientes, vehículos, órdenes, caja, stock, turnos y permisos, aunque la organización tenga facturación consolidada.
- Una sucursal archivada o desvinculada deja de contar **desde el siguiente período de facturación**; no se debe recalcular retroactivamente un período ya facturado.
- Antes de confirmar la incorporación de una sucursal que eleve el precio (por ejemplo, pasar de 3 a 4), informar el nuevo total y solicitar aceptación expresa del titular de la organización.
- Si una sucursal se desvincula y pasa a operar como organización independiente, deberá tener su propia suscripción y facturación. No puede conservar acceso facturado por la organización anterior.
- Los titulares pueden repartirse internamente el costo entre sucursales, pero la plataforma factura el total a la organización principal. El reparto interno no reduce el importe adeudado a R&M Motors Manager.

**Importante para implementación:** estos importes son la decisión comercial aprobada, pero no deben quedar hardcodeados en lógica de cobro. Deben configurarse desde la administración central y aplicarse en backend, con registro del precio aceptado, cantidad de sucursales facturables y período correspondiente. La activación de cobros reales sigue sujeta a pruebas y aprobación de producción.

## Qué incluye el producto único

Todos los talleres tienen acceso a todas las funciones publicadas de R&M Motors Manager, sujeto a los permisos de usuario y al aislamiento de datos entre talleres. Una actualización funcional se publica para todos; no se mantienen versiones comerciales separadas.

## Reglas de acceso

- El pago mensual aprobado habilita el acceso durante el período abonado.
- La cancelación mensual impide la renovación, pero conserva el acceso hasta el final del período ya pagado.
- Ante un cobro fallido se registra el estado y se respeta el período de gracia configurado antes de suspender el acceso.
- La licencia de por vida se activa únicamente después de confirmar el pago y registrar la concesión permanente.
- Un reembolso o contracargo debe revisarse y auditarse; no se debe otorgar ni revocar una licencia sólo por una notificación no verificada.
- El control de acceso se realiza en backend. Ocultar pantallas en frontend nunca es suficiente.

## Licencia de por vida y servicios operativos

Antes de publicar la oferta se debe redactar con claridad si el pago permanente incluye también el alojamiento y almacenamiento mientras exista el servicio, o si esos servicios tienen una tarifa operativa separada. No se debe prometer “todo para siempre” sin resolver contractualmente y económicamente esa obligación. También debe definirse expresamente cómo se calcula una licencia permanente para organizaciones con más de tres sucursales.

## Mercado Pago

Mercado Pago es el proveedor previsto para Argentina:

- Mensual: crear la suscripción recurrente desde backend.
- De por vida: crear una preferencia/orden de pago único; nunca crear una recurrencia.
- Confirmación: procesar notificaciones/webhooks en backend, verificar su autenticidad consultando al proveedor y hacer el procesamiento idempotente.
- Nunca confiar en el retorno del navegador como prueba de pago.
- Nunca guardar datos de tarjetas ni exponer access tokens o credenciales privadas al frontend.
- Guardar identificadores externos, importes, moneda, estado y referencias necesarias para conciliación.
- Los reintentos, cancelaciones, reembolsos y contracargos deben reflejarse en el historial.

## Administración central

El panel de plataforma deberá permitir:
- Ver todas las organizaciones, sus sucursales y su estado de facturación.
- Configurar el precio base, el límite de sucursales incluidas, el adicional por sucursal extra, el precio de por vida y los días de gracia.
- Mostrar el desglose de sucursales facturadas y el total mensual antes de confirmar cambios.
- Registrar la aceptación del titular cuando una nueva sucursal aumenta el precio.
- Consultar pagos, rechazos, renovaciones y vencimientos.
- Conceder o corregir una licencia manualmente con motivo, usuario y auditoría.
- Suspender o reactivar acceso según reglas verificadas.
- Exportar el historial de pagos y conciliar con el proveedor.

La administración de facturación pertenece a la plataforma, no a cada taller. Las tablas nuevas están protegidas para que sólo el backend con credenciales de servicio pueda leerlas o modificarlas.

## Estado técnico

- [x] Reglas de dominio para producto único y dos modalidades.
- [x] Validación de precios y exigencia de precio de por vida superior al mensual.
- [x] Cálculo de acceso por período pagado, gracia y licencia permanente.
- [x] Migración de configuración, suscripciones y pagos.
- [x] Pruebas unitarias de las reglas de dominio.
- [x] Panel de administración de plataforma (ruta privada `/plataforma`, protegida por `app_metadata.platform_admin`).
- [x] Pantalla de compra y estado de cuenta del taller (`/panel/facturacion`).
- [x] Primer backend de checkout Mercado Pago y webhooks verificados, listo para configurar y probar en sandbox.
- [x] Implementar una suscripción canónica por organización y una factura consolidada, con base mensual y adicional por sucursal activa.
- [x] Calcular ARS 200.000 por hasta 3 sucursales y ARS 100.000 por cada sucursal activa adicional.
- [x] Solicitar aceptación expresa antes de crear o reactivar sucursales que requieren un nuevo precio mensual; actualizar Mercado Pago y registrar la aceptación.
- [x] Sincronizar el importe futuro al archivar o desactivar sucursales, respetando los pagos ya generados.
- [ ] Pruebas integrales de webhooks, idempotencia, conciliación y eventos fuera de orden.
- [ ] Pruebas end-to-end y revisión de seguridad.
- [ ] Configuración de precios y activación en producción.

La implementación por organización está agregada al repositorio, pero todavía requiere pruebas en Supabase local/desarrollo. La migración nueva crea `suscripciones_empresa` como fuente canónica; las suscripciones históricas que permanezcan en `suscripciones_taller` requieren conciliación manual antes de migrar organizaciones con cobros existentes, porque no se deben modificar montos recurrentes del proveedor sin verificar cada cuenta. No se aplicó a producción y no hay cobros reales activos. Para configurar secretos y asignar el administrador central, seguir `supabase/functions/README.md`. La integración de renovación requiere pruebas de extremo a extremo con credenciales sandbox, eventos duplicados/fuera de orden y conciliación antes de habilitar ventas.


## Vincular un taller independiente como sucursal

La creación de una sucursal nueva dentro de una organización ya está contemplada en el flujo de precio y aceptación. **Todavía no está implementada la invitación para incorporar un taller independiente existente** (por ejemplo, que R&M invite a Decarpro y conserve sus datos históricos como una sucursal de la organización). Ese flujo debe exigir aceptación del propietario invitado, validar que no se esté incorporando otra organización con una cadena de invitaciones y conservar la separación de datos/auditoría. No se deben mover talleres ni consolidar suscripciones existentes automáticamente.
