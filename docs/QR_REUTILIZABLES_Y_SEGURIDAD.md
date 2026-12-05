# Sistema de QR doble, reutilizable y con permisos

Estado: especificación aprobada para desarrollo. Este documento define el comportamiento requerido; no significa que el flujo esté implementado ni desplegado todavía.

## Objetivo

Usar dos pegatinas complementarias para evitar generar e imprimir un QR nuevo por cada reparación:

1. **Pegatina de identificación/activación:** diseño fijo del taller, con logotipo, texto de historial y garantía, y un QR permanente que abre el flujo de activación dentro de R&M Motors Manager. Este QR no concede permisos por sí solo.
2. **Pegatina de historial:** diseño fijo con un espacio cuadrado para el QR y textos/logos del taller. Cada unidad se imprime con un QR distinto, generado previamente por R&M y cargado en el inventario del taller. Ese código queda libre hasta que un usuario autorizado lo vincula a un vehículo/orden.

## Flujo de trabajo

1. El taller genera desde Configuración > Gestión de QR una tanda de códigos únicos (por ejemplo, 50, 100, 500 o una cantidad personalizada).
2. La plataforma registra los códigos como disponibles y permite descargar una plancha PDF lista para imprimir, con identificador legible opcional y código QR individual en cada etiqueta.
3. La pegatina de activación permanente abre la pantalla de activación. El usuario debe iniciar sesión y tener permiso para administrar/vincular QR.
4. El usuario escanea el QR individual de la pegatina de historial, busca/selecciona el vehículo y, si corresponde, la orden de trabajo, y confirma la vinculación.
5. A partir de la vinculación, el QR individual abre el portal público de historial del vehículo, mostrando exclusivamente datos autorizados por el taller.
6. La plataforma permite consultar inventario y estado de cada código: disponible, asignado, bloqueado/desactivado. Las operaciones de asignación, desvinculación, bloqueo y reactivación deben quedar auditadas.
7. Cuando el taller necesite más etiquetas, puede generar e imprimir otra tanda sin reutilizar identificadores ni colisionar con códigos anteriores.

## Reglas de seguridad y permisos

- El QR de activación es sólo un acceso al flujo; no autentica ni autoriza por sí mismo.
- Toda vinculación, desvinculación, bloqueo, reactivación, generación y administración requiere sesión autenticada y autorización comprobada en el servidor y en políticas RLS.
- Roles mínimos: propietario/administrador (gestión completa), personal autorizado (acciones permitidas por su rol) y cliente/visitante (sólo lectura del portal público).
- Los permisos se verifican en backend/base de datos; ocultar botones en la interfaz no es un control de seguridad suficiente.
- Cada QR pertenece a un único taller/tenant. La separación entre talleres debe estar garantizada por RLS y validación server-side; nunca confiar en un `taller_id` enviado por el navegador.
- Un QR individual no puede estar asignado a más de un vehículo/orden activa al mismo tiempo.
- La ruta pública es de sólo lectura y utiliza una lista explícita de campos permitidos. Nunca exponer teléfonos, emails, direcciones, importes, presupuestos, pagos, notas internas, diagnósticos privados, datos de empleados ni fotos privadas.
- Las fotos sólo aparecen si fueron marcadas expresamente como visibles para el cliente; los archivos originales permanecen privados.
- Los tokens deben ser aleatorios, no secuenciales ni predecibles. No incluir patente, ID de cliente ni otros datos personales en el contenido del QR.
- Bloquear un QR perdido/comprometido debe invalidar inmediatamente el acceso público asociado. La reasignación exige desvinculación auditada y confirmación de un usuario autorizado.
- El QR permanente de activación puede ser común al diseño del taller o a la plataforma, pero todas las acciones sensibles requieren autenticación y autorización.

## Modelo de datos orientativo

Crear o adaptar una entidad de inventario de QR con, como mínimo:

- ID interno.
- `taller_id` obligatorio.
- Token público aleatorio único (guardar hash si la arquitectura lo permite).
- Estado: `available`, `assigned`, `disabled`.
- Referencia opcional al vehículo y a la orden activa, ambas del mismo taller.
- Usuario que creó el lote, fecha de creación y lote de impresión.
- Usuario/fecha de asignación, desvinculación, bloqueo y reactivación.
- Historial de eventos de auditoría.

Aplicar unicidad global del token y restricciones/validaciones para impedir asignaciones cruzadas entre talleres. Si se relaciona con vehículo u orden, comprobar que ambos pertenecen al mismo `taller_id`.

## Interfaz requerida

En Configuración > Gestión de QR:

- Generar lote con cantidad elegida.
- Descargar PDF de etiquetas para impresión (diseño configurable con marca del taller).
- Importar códigos existentes sólo si cumplen validación de unicidad y pertenencia; preferir la generación interna de tokens para evitar códigos arbitrarios o duplicados.
- Escanear QR para vincularlo a vehículo/orden.
- Ver inventario con filtros por estado, lote, fecha y vehículo.
- Desvincular, bloquear o reactivar con confirmación y permiso.
- Consultar el registro de auditoría.

## Compatibilidad y migración

- Preservar los QR permanentes y las rutas de historial existentes; no invalidar ni rotar tokens actuales durante la primera migración.
- Diseñar compatibilidad para que los QR actuales sigan funcionando mientras se incorporan los códigos nuevos.
- No exponer ni cambiar datos de producción sin migración revisada, respaldo y aprobación explícita.
- Probar en Supabase local/de desarrollo con al menos dos talleres ficticios y comprobar que ninguno puede ver, asignar o administrar QR del otro.

## Pruebas de aceptación

- Generar lotes de distintos tamaños sin duplicados.
- PDF con un código distinto y escaneable por etiqueta.
- El QR libre no muestra información de vehículos.
- Un usuario sin sesión o sin permiso no puede activar, vincular, desvincular ni administrar.
- Un usuario autorizado sólo puede operar dentro de su taller.
- Un QR asignado abre únicamente el historial público permitido del vehículo vinculado.
- No se puede asignar un mismo QR a dos vehículos ni vincular un vehículo de otro taller.
- El bloqueo invalida el enlace público; la reasignación requiere autorización.
- Cada acción sensible deja actor, taller, fecha, código y cambio registrado.
- Los QR históricos existentes continúan resolviendo correctamente.
