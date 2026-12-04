# Alcance funcional completo — R&M Motors Manager

**Estado:** hoja de ruta incorporada al repositorio. Los módulos marcados como “por desarrollar” no deben considerarse implementados hasta que exista código, migración, pruebas y validación de interfaz.

## Objetivo del producto

R&M Motors Manager debe funcionar primero en R&M Motors y poder convertirse en un SaaS multi-taller. Cada taller tendrá sus propios usuarios, clientes, vehículos, órdenes, presupuestos, pagos, inventario, gastos, garantías y configuración. Ningún taller podrá consultar datos de otro.

## Reglas generales no negociables

1. **Aislamiento multi-taller:** toda entidad operativa debe pertenecer a un taller (taller_id o relación equivalente), con integridad referencial y RLS comprobada en servidor.
2. **Permisos por rol:** el propietario administra el taller y sus usuarios; administrador gestiona la operación; recepción gestiona clientes/turnos/órdenes según permisos; técnico registra trabajos y evidencias; caja gestiona cobros y gastos autorizados. Los permisos deben ser configurables y verificarse en backend, no sólo ocultando botones.
3. **Auditoría:** operaciones sensibles registran usuario, fecha, entidad, acción y cambios relevantes. Los registros críticos no deben poder borrarse desde la interfaz común.
4. **Privacidad:** QR público sólo muestra campos explícitamente públicos. Notas internas, diagnóstico privado, precios, pagos y datos de contacto no se publican por defecto.
5. **Trazabilidad:** no borrar movimientos financieros ni historiales para corregir errores; registrar anulaciones/ajustes con motivo y autor.
6. **Seguridad:** validar datos en servidor, limitar intentos, proteger archivos, no exponer secretos en frontend, usar URLs firmadas de corta duración cuando corresponda.
7. **Usabilidad:** interfaz responsive, usable desde Android, con estados de carga/error/vacío y confirmación para acciones destructivas.

## Módulos y alcance

### P0 — Operación esencial

#### 1. Clientes y vehículos
- Ficha de cliente con nombre, medios de contacto y observaciones internas.
- Uno o varios vehículos por cliente: patente, marca, modelo, año, motor, VIN/chasis cuando se disponga, kilometraje y notas.
- Búsqueda por patente, cliente, teléfono y datos identificatorios disponibles.
- Historial cronológico de órdenes, trabajos, presupuestos, pagos y garantías por vehículo.
- Evitar duplicados con advertencias, sin fusionar registros automáticamente.

**Aceptación:** una patente permite localizar el vehículo y consultar su historial autorizado; un usuario de otro taller no puede verlo.

#### 2. Órdenes de trabajo y seguimiento
- Apertura/cierre, recepción del vehículo, kilometraje, combustible y accesorios/estado exterior mediante checklist y fotos opcionales.
- Varios trabajos por orden, cada uno con descripción pública, notas internas, responsable, estado, tiempos y evidencias.
- Estados y transiciones auditadas; bloqueo de entrega/listo si quedan trabajos incompatibles pendientes.
- Fecha estimada editable y registro de cambios de ETA.
- Registro de repuestos utilizados y mano de obra por trabajo.
- Historial de quién hizo qué y cuándo.

**Aceptación:** la vista pública sólo presenta progreso y descripciones seleccionadas; el taller conserva detalle interno completo.

#### 3. Presupuestos
- Crear presupuestos desde una orden o desde cero.
- Renglones independientes para mano de obra, repuestos, servicios externos y otros conceptos.
- IVA activable/desactivable y tasa configurable según régimen fiscal del taller.
- Descuento activable/desactivable, porcentual o fijo, con motivo opcional.
- Definir explícitamente si el IVA se calcula antes o después del descuento; mostrar base, IVA, descuento y total con claridad.
- Validez, notas, condiciones, versión y estados: borrador, enviado, aceptado, rechazado, vencido.
- Aprobación del cliente registrada con fecha y medio; no convertir automáticamente un borrador en aprobado.
- Plantilla imprimible/PDF y formato compartible.
- Duplicar/revisar presupuesto conservando versiones anteriores.

**Aceptación:** cálculos reproducibles, redondeo consistente, sin descuentos duplicados ni importes negativos accidentales; PDF coincide con lo guardado.

#### 4. Pagos y caja
- Señas, pagos parciales, cancelación, saldo y estado de cuenta por orden.
- Métodos de pago configurables y referencia/comprobante opcional.
- Caja diaria: apertura, ingresos, egresos, retiros, cierre y diferencia.
- Anulación mediante contramovimiento con motivo y auditoría, nunca borrado silencioso.
- Permisos separados para consultar y registrar pagos.
- Reporte de deuda por cliente y orden.

**Aceptación:** saldo = total aprobado menos pagos válidos; los movimientos anulados siguen visibles en auditoría.

### P1 — Gestión del taller

#### 5. Inventario de repuestos
- Catálogo con código interno, descripción, marca, proveedor, costo, precio de venta y ubicación.
- Movimientos de entrada, salida, devolución, ajuste y reserva para una orden.
- Stock actual y stock mínimo; alertas de reposición.
- Descontar stock sólo al confirmar el consumo/entrega según política elegida.
- Historial de movimientos con usuario, fecha, cantidad y motivo.
- Importación/exportación CSV y búsqueda por código/descripción.
- Aviso de stock insuficiente; no permitir stock negativo salvo permiso explícito y auditado.

**Aceptación:** el saldo de inventario se reconstruye desde movimientos; cada repuesto usado puede vincularse a una orden.

#### 6. Agenda y turnos
- Calendario diario/semanal/mensual, duración estimada y disponibilidad del taller.
- Turnos vinculados a cliente y vehículo; motivo, responsable y estado.
- Confirmación, reprogramación, cancelación y ausencias con historial.
- Convertir turno en orden sin volver a cargar todos los datos.
- Evitar superposición según capacidad configurable, permitiendo excepción autorizada.

**Aceptación:** turno convertido conserva vínculo e historial; reprogramar no borra la fecha anterior.

#### 7. Alertas y notificaciones
- Alertas internas para turno próximo, vehículo listo, demora/ETA vencida, presupuesto pendiente, saldo pendiente, stock mínimo y reclamo de garantía.
- Preferencias por usuario y canal; no enviar mensajes duplicados.
- Bandeja de notificaciones leídas/no leídas y registro de entrega/error.
- Recordatorios configurables y posibilidad de silenciar categorías.

**Aceptación:** cada alerta tiene origen, destinatario, fecha y estado; reintentos no duplican acciones.

#### 8. Gastos y rentabilidad
- Registrar gastos fijos y variables, categoría, fecha, proveedor, comprobante y medio de pago.
- Vincular gastos directos a una orden cuando corresponda.
- Reportes por período: ingresos cobrados, gastos, cuentas por cobrar, costo de repuestos, mano de obra y margen estimado.
- Diferenciar facturación/presupuestos de dinero efectivamente cobrado.
- Exportación CSV/PDF.

**Aceptación:** el tablero no confunde ventas con cobros ni margen bruto con ganancia neta; explica qué conceptos incluye cada cálculo.

#### 9. Panel del propietario
- Resumen diario/mensual: órdenes abiertas, vehículos listos, turnos, presupuestos pendientes, cobros, gastos, deudas y stock crítico.
- Filtros por período, usuario y estado.
- Indicadores basados en datos reales, con enlace al detalle.
- No mostrar información fuera del taller seleccionado.

### P1 — Garantías, evidencias y QR

#### 10. Garantías por reparación
- Certificado por trabajo/reparación, con plazo preestablecido, personalizado o sin garantía.
- Condiciones, fecha de inicio y vencimiento congeladas al emitir el certificado.
- Fotos/documentación privadas por defecto y copia pública saneada sólo con autorización.
- Reclamo desde QR, bandeja de evaluación, decisión humana con motivo y auditoría.
- Evidencias antes/después y documentos adjuntos al caso.
- La evaluación debe considerar alcance y relación causal; no invalidar automáticamente trabajos no relacionados.

**Aceptación:** cambiar una plantilla no altera certificados ya emitidos; las decisiones quedan registradas y no las toma la IA.

#### 11. QR e historial público
- QR permanente por orden/vehículo con token seguro y posibilidad de revocarlo/rotarlo.
- Mostrar únicamente estado, trabajos públicos, fecha estimada seleccionada, certificados y fotos autorizadas.
- Solicitud de revisión de garantía con limitación antiabuso.
- Vista clara para celular, sin login para el cliente.
- No publicar diagnóstico interno, notas, costos, precios, pagos, teléfono ni domicilio.

**Aceptación:** pruebas automáticas verifican campos permitidos y denegados; token inválido/revocado no filtra datos.

### P2 — Comunicación e inteligencia

#### 12. WhatsApp y canales externos
- Integración oficial mediante proveedor/API autorizado, no automatización frágil de WhatsApp Web.
- Plantillas aprobadas/configurables para turno, presupuesto, aprobación, vehículo listo, QR y recordatorio.
- Vista previa y confirmación antes de enviar mensajes sensibles.
- Registro de destinatario, plantilla, fecha, resultado y error.
- Consentimiento/preferencias de contacto y opción de no recibir comunicaciones.
- Alternativa de copiar texto/enlace si no hay integración activa.

**Aceptación:** no enviar mensajes sin autorización/configuración; fallos de proveedor no bloquean la orden ni generan duplicados.

#### 13. R&M AI
- Asistente para diagnóstico: separar hechos medidos, hipótesis y pruebas recomendadas.
- Ayuda para redactar presupuestos y explicar reparaciones al cliente.
- Consulta de historial autorizado del vehículo y documentación técnica que el taller aporte/licencie.
- Solicitar datos faltantes; nunca inventar valores de fábrica, pares, tolerancias ni procedimientos.
- Mostrar fuentes/contexto cuando use documentación externa.
- Confirmación humana antes de guardar, enviar, cobrar, aprobar o cerrar una garantía.
- Protección de datos: enviar al proveedor sólo lo necesario; no enviar datos personales si no hacen falta.
- Registrar modelo/proveedor, versión, usuario y salida relevante, con controles de retención.

**Aceptación:** IA no toma decisiones financieras ni de garantía, no ejecuta acciones sin confirmación y presenta incertidumbre claramente.

### P2 — Plataforma comercial multi-taller

#### 14. Usuarios, roles y talleres
- Alta de taller, perfil comercial, datos de contacto, logo y configuración regional.
- Invitación de empleados, activación/desactivación y permisos por rol.
- Aislamiento estricto de datos entre talleres en consultas, archivos, funciones y reportes.
- Registro de accesos y cambios de permisos.
- Mantener un único producto y un único plan para todos los talleres; no crear niveles ni bloquear módulos por precio. La modalidad mensual o de por vida sólo define cómo se paga, nunca qué funciones se habilitan.
- Panel de soporte con acceso excepcional controlado, justificado, temporal y auditado.

**Aceptación:** pruebas de seguridad con dos talleres confirman que no hay lectura ni escritura cruzada, incluso manipulando IDs.

#### 15. Copias de seguridad y recuperación
- Backups programados de base de datos y estrategia de respaldo de archivos.
- Retención configurable y cifrado según proveedor.
- Procedimiento documentado de restauración y prueba periódica.
- Alertas de backup fallido y monitoreo de almacenamiento.
- Exportación de datos del taller para portabilidad.

**Aceptación:** restauración ensayada en entorno separado; backup no se considera válido sólo por existir un archivo.

#### 16. Auditoría y soporte
- Registro de cambios sensibles, accesos, exportaciones, decisiones de garantía, ajustes de caja e inventario.
- Búsqueda por usuario, entidad, acción y período.
- Exportación para el propietario.
- Soporte con permisos mínimos y acceso temporal aprobado.

### P3 — Mejoras futuras
- Portal de proveedores y órdenes de compra.
- Costeo de horas y productividad por técnico, con métricas transparentes.
- Múltiples sucursales por empresa.
- Firma/aceptación digital de presupuestos y recepción del vehículo.
- Integraciones contables/fiscales cuando se definan país, régimen y requisitos.
- Aplicación instalable/PWA y modo de conectividad limitada con sincronización segura.

## Decisiones de implementación

- No sumar una dependencia externa o proveedor pago sin documentar costo, límites y alternativa.
- Las migraciones de base deben ser versionadas; no modificar producción manualmente.
- Toda función nueva debe incluir validación de servidor, políticas RLS, pruebas unitarias/integración y estados de interfaz.
- Evitar duplicar lógica de cálculos entre frontend y backend: definir una única fuente de verdad.
- Los archivos deben guardarse en almacenamiento privado por taller; validar tipo, tamaño, ruta y permisos.
- Usar borrado lógico sólo donde tenga sentido legal/operativo; conservar trazabilidad financiera y de garantías.
- Las reglas fiscales deben ser configurables y revisadas para la jurisdicción del taller antes de emitir documentos fiscales oficiales.

## Orden recomendado de entrega

1. Completar prueba local de migraciones, login, RLS, QR y garantías.
2. Cerrar presupuestos: interfaz, versiones, IVA/descuentos, aceptación y PDF.
3. Cerrar pagos/caja y tablero financiero.
4. Construir agenda y notificaciones internas.
5. Construir inventario y movimientos.
6. Completar historial integral del vehículo y gastos.
7. Conectar WhatsApp oficial y R&M AI con aprobación humana.
8. Endurecer onboarding multi-taller, backups, soporte y planes.
9. Pruebas de seguridad, restauración y piloto con datos ficticios antes de producción.

## Estado de desarrollo

Este documento registra el alcance solicitado, no certifica que todo esté implementado. Cada módulo debe cambiar a “implementado” sólo cuando tenga código integrado, migración si corresponde, pruebas que pasen y validación funcional en navegador/móvil.


### Integración DATACAR — identificación automática por patente

**Estado: base de dominio incorporada; conexión HTTP real pendiente de credenciales y confirmación del contrato técnico del proveedor.**

- En alta/edición de vehículo, el usuario ingresa la patente y solicita identificar. R&M normaliza la patente, consulta DATACAR desde servidor y presenta una ficha preliminar editable antes de guardar.
- Mapear los campos disponibles: marca, modelo, año, tipo, origen/fabricante y, sólo si el proveedor los devuelve, versión, motor y combustible. Los campos ausentes quedan vacíos; nunca se inventan.
- La respuesta debe mostrar proveedor y fecha de consulta. El usuario confirma/corrige antes de persistir; conservar patente ingresada y datos corregidos.
- Si no hay resultado, se agotan créditos o el proveedor falla, permitir continuar con carga manual y mostrar un error comprensible.
- Guardar la última consulta por taller/patente y aplicar una ventana de caché configurable para evitar consumir créditos al abrir repetidamente la ficha. No compartir caché ni historial entre talleres.
- API key y endpoint sólo en secretos del servidor; nunca en variables frontend, bundle del navegador, logs ni respuestas públicas del QR.
- No usar scraping del sitio web. La integración debe usar el servicio API contratado y respetar sus límites/condiciones.
- Antes de activar HTTP: obtener API key de prueba, endpoint/método/parámetros definitivos, esquema de errores y política de consumo de DATACAR. La documentación pública muestra REST/HTTPS, API Key o Bearer Token y un JSON con success, data.id.brand, model, year, type y balance; no publica en la página consultada el endpoint ni el formato exacto de la solicitud.
- La identificación no equivale a un informe de titularidad, deuda, multas, VTV ni historial mecánico. Esos datos sólo se incorporarán con productos/fuentes autorizados y campos expresamente disponibles.

**Criterio de aceptación:** al escribir una patente válida y pulsar identificar, el servidor devuelve una ficha normalizada; la interfaz permite revisar y guardar, y si DATACAR no responde el alta manual sigue disponible. Pruebas cubren patentes, respuesta incompleta, error del proveedor y campos opcionales.


## Facturación y comercialización SaaS — decisión cerrada

R&M Motors Manager se venderá como un producto único, con todas las funciones incluidas para todos los talleres. No habrá planes Básico/Pro/Premium ni límites funcionales diferenciados por precio.

Modalidades:
- **Mensual:** suscripción recurrente.
- **De por vida:** pago único mayor que el valor de un mes, con licencia permanente.

Ambas modalidades incluyen el mismo producto, funciones y actualizaciones. La cancelación mensual detiene renovaciones, pero conserva acceso hasta el fin del período pagado. Los impagos tienen un período de gracia configurable. La licencia permanente se concede sólo tras confirmar el pago. Los precios se configuran centralmente en ARS y no se codifican como constantes.

La administración y los pagos pertenecen a la plataforma central, no a cada taller. Mercado Pago es el proveedor previsto para Argentina; la integración deberá ser server-side, con webhooks verificados, idempotencia y sin exponer credenciales. Ver [docs/FACTURACION_SAAS.md](FACTURACION_SAAS.md).

**Estado:** reglas de dominio, pruebas y migración inicial incorporadas. Panel central, interfaz de compra, sandbox de Mercado Pago, webhooks y pruebas integrales siguen pendientes. No hay cobros activos ni migraciones aplicadas a producción.


## P2 — Centro de ideas y recomendaciones de talleres

**Estado: requisito aprobado y especificado; implementación de interfaz, migración, RLS y notificaciones pendiente.** Ver [docs/CENTRO_IDEAS_Y_RECOMENDACIONES.md](CENTRO_IDEAS_Y_RECOMENDACIONES.md).

- Cada taller podrá enviar propuestas de nuevas funciones, mejoras, errores y experiencia de uso, con imágenes opcionales.
- Cada taller verá únicamente sus propias propuestas, respuestas y estados.
- La administración central tendrá una bandeja privada global para clasificar, filtrar, responder, priorizar y cambiar estados.
- Estados: recibida, en evaluación, planificada, en desarrollo, implementada y no planificada.
- Notas internas no visibles al taller; respuestas públicas y notificaciones cuando haya novedades.
- Auditoría completa y archivos privados aislados por taller.
- La administración decide qué se desarrolla; ninguna sugerencia genera cambios de código automáticamente.

**Aceptación:** pruebas con dos talleres y una cuenta sin privilegios demuestran que no existe lectura cruzada ni acceso a la consola central; los adjuntos permanecen privados.


## P2 — Biblioteca técnica multimarca y consulta contextual

**Estado: alcance aprobado y documentado; interfaz, modelo de datos, permisos, indexación y conexión con R&M AI pendientes.** Ver [docs/BIBLIOTECA_TECNICA_MULTIMARCA.md](BIBLIOTECA_TECNICA_MULTIMARCA.md).

- Incorporar como primera fuente el catálogo Toyota Manuals aportado por el usuario: https://toyotamanuals.gitlab.io/toyotamanuals/.
- Incorporar como segunda fuente la carpeta Google Drive ATF INSTRUCTIVOS aportada por el usuario: https://drive.google.com/drive/folders/1ST9VE89VSvEnKPxJsU3Au4lLOVhkKWGE. Su contenido todavía debe inspeccionarse con acceso autorizado.
- Biblioteca independiente de marca, con búsqueda por marca, modelo, año, región, idioma, código de chasis/modelo y código de motor.
- Diferenciar enlaces externos de documentos propios o autorizados para almacenamiento y procesamiento.
- Conectar la búsqueda con la ficha del vehículo y la identificación por patente, siempre con confirmación/corrección humana de los datos.
- R&M AI consulta documentos aplicables y muestra fuente, edición y sección/página; no inventa especificaciones ni extrapola valores entre motores o mercados.
- Mantener aislamiento multi-taller, archivos privados, permisos server-side y auditoría.
- Incorporar nuevas marcas usando el mismo modelo de datos, sin desarrollar un sistema separado para cada fabricante.

**Aceptación:** se localiza documentación por código de motor/modelo; los resultados indican su aplicabilidad; la IA cita la fuente y reconoce la falta de información; no se redistribuye documentación protegida sin autorización.
