# Facturación SaaS — R&M Motors Manager

## Decisión comercial

R&M Motors Manager se comercializa como **un único producto y un único plan**. No existen niveles Básico, Pro o Premium ni funciones habilitadas por categoría de precio.

Cada taller puede elegir una de estas dos modalidades de pago, con exactamente las mismas funciones:

1. **Mensual:** suscripción recurrente cobrada mes a mes.
2. **De por vida:** un único pago mayor que el precio de un mes, que otorga una licencia permanente del producto.

La modalidad de pago no modifica los permisos funcionales, los módulos disponibles ni la prioridad de las actualizaciones.

## Qué incluye el producto único

Todos los talleres tienen acceso a todas las funciones publicadas de R&M Motors Manager, sujeto a los permisos de usuario y al aislamiento de datos entre talleres. Una actualización funcional se publica para todos; no se mantienen versiones comerciales separadas.

## Reglas de acceso

- El pago mensual aprobado habilita el acceso durante el período abonado.
- La cancelación mensual impide la renovación, pero conserva el acceso hasta el final del período ya pagado.
- Ante un cobro fallido se registra el estado y se respeta el período de gracia configurado antes de suspender el acceso.
- La licencia de por vida se activa únicamente después de confirmar el pago y registrar la concesión permanente.
- Un reembolso o contracargo debe revisarse y auditarse; no se debe otorgar ni revocar una licencia sólo por una notificación no verificada.
- El control de acceso se realiza en backend. Ocultar pantallas en frontend nunca es suficiente.

## Precios

No se fijan importes en el código ni se habilitan cobros hasta que el administrador configure ambos precios en ARS. Los importes se almacenan en centavos para evitar errores de redondeo. La base de datos impide que la licencia de por vida cueste lo mismo o menos que un mes.

El precio definitivo debe contemplar hosting, base de datos, copias de seguridad, almacenamiento y transferencia de fotografías, soporte, mantenimiento, impuestos y comisiones del medio de pago.

**Licencia de por vida y servicios operativos:** antes de publicar la oferta se debe redactar con claridad si el pago permanente incluye también el alojamiento y almacenamiento mientras exista el servicio, o si esos servicios tienen una tarifa operativa separada. No se debe prometer “todo para siempre” sin resolver contractualmente y económicamente esa obligación.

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
- Ver todos los talleres y su estado de facturación.
- Configurar el precio mensual, el precio de por vida y los días de gracia.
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
- [ ] Pruebas integrales de webhooks, idempotencia, conciliación y eventos fuera de orden.
- [ ] Pruebas end-to-end y revisión de seguridad.
- [ ] Configuración de precios y activación en producción.

La migración y las Edge Functions sólo deben probarse primero en Supabase local/desarrollo. No se aplicó a producción y no hay cobros reales activos. Para configurar secretos y asignar el administrador central, seguir `supabase/functions/README.md`. La integración de renovación requiere pruebas de extremo a extremo con las credenciales sandbox antes de habilitar ventas.
