# QR público único y reutilizable por vehículo

Estado: especificación funcional aprobada para R&M Motors Manager.

## Objetivo

Cada vehículo puede tener **un solo QR público**. Ese código identifica el acceso al historial y seguimiento público autorizado del vehículo. No existe una segunda pegatina ni un QR de activación.

El QR es permanente para el vehículo mientras esté vinculado. No se genera uno nuevo por cada reparación.

## Flujo de inventario e impresión

1. El taller genera tandas de códigos QR únicos desde Configuración > Gestión de QR.
2. Los códigos quedan en estado `disponible` y sin vehículo asociado.
3. El taller puede descargar una plancha PDF A4 lista para imprimir, con un QR distinto por etiqueta e identificador legible opcional.
4. Imprimir o descargar no asigna los códigos ni cambia su estado.
5. También se podrán incorporar códigos preimpresos existentes, validando formato y unicidad antes de aceptarlos.
6. Un código asignado no puede volver a imprimirse como si fuera nuevo ni asignarse simultáneamente a otro vehículo.

## Asignación desde la ficha del vehículo

1. El usuario entra a la ficha de un vehículo dentro del panel privado y autenticado.
2. Selecciona **Escanear QR para asignar**.
3. La aplicación solicita permiso de cámara y lee el QR de inventario. Si no hay cámara disponible, se permite introducir el contenido manualmente como alternativa accesible.
4. El backend valida que el QR exista, pertenezca al mismo taller, esté disponible y no esté desactivado ni asignado a otro vehículo.
5. El usuario confirma y el servidor vincula el código al vehículo seleccionado.
6. La operación se registra en auditoría.

La asignación sólo puede iniciarse desde el panel privado con un vehículo ya seleccionado. El portal público nunca asigna, activa, libera ni modifica códigos.

## Presentación condicional

- Si el vehículo todavía no tiene QR, el apartado QR debe permanecer completamente oculto o vacío.
- No mostrar imagen rota, tarjeta vacía, texto de “sin QR” ni un botón público de activación en la ficha, presupuesto o historial.
- Cuando exista un QR asignado, mostrarlo en la ficha privada y reflejar el mismo identificador/enlace en presupuesto e historial según el diseño de la aplicación.
- El portal público permite abrir o consultar el historial mediante el QR asignado, sin ofrecer acciones administrativas.

## Información pública permitida

El portal público puede mostrar únicamente:
- Identificación básica del vehículo autorizada por el taller.
- Estado de seguimiento: pendiente, en proceso, terminado/listo para retirar y entregado.
- Trabajos realizados y fechas pertinentes.
- Fecha estimada de entrega sólo cuando el taller la haya cargado.
- Garantías, vencimientos, condiciones públicas y evidencias que el taller haya marcado expresamente como visibles.

Nunca exponer teléfonos privados, email, domicilio del cliente, DNI/CUIT, importes, presupuestos, pagos, notas internas, diagnósticos privados, datos de empleados ni fotografías privadas.

## Estados y operaciones

Estados mínimos:
- `disponible`: generado/importado, sin vehículo.
- `asignado`: vinculado a un vehículo del mismo taller.
- `desactivado`: bloqueado y sin acceso público.

Operaciones administrativas:
- Generar lote e imprimir.
- Importar/registrar código preimpreso.
- Asignar escaneando desde la ficha del vehículo.
- Desvincular con permiso y confirmación.
- Desactivar/reactivar con permiso.
- Consultar inventario y auditoría.

Toda operación sensible debe validarse en backend y quedar auditada con taller, usuario, fecha, código y cambio realizado.

## Seguridad multi-taller

- Cada código pertenece a un único taller.
- Tokens aleatorios, no secuenciales ni predecibles; no incluir patente, ID de cliente ni datos personales.
- Un QR no concede permisos por sí solo.
- La asignación, desvinculación, bloqueo y reactivación requieren sesión autenticada y autorización del lado servidor.
- La validación comprueba que el QR y el vehículo pertenezcan al mismo taller.
- Un código no puede quedar asignado a más de un vehículo.
- El portal público es de sólo lectura y usa una lista explícita de campos permitidos.
- RLS y funciones de servidor deben impedir lecturas y modificaciones cruzadas entre talleres.

## Compatibilidad y migración

- Preservar los QR permanentes ya impresos y sus rutas actuales.
- No invalidar, rotar ni reasignar tokens históricos durante la primera migración.
- El QR reutilizable asignado debe resolver al mismo historial público del vehículo.
- Los códigos libres o desactivados no deben revelar datos de vehículos.
- No aplicar migraciones a producción ni alterar datos reales sin respaldo, revisión y aprobación explícita.

## Pruebas de aceptación

1. Generar tandas sin colisiones y descargar PDF A4 con códigos distintos y escaneables.
2. Descargar/imprimir no asigna códigos.
3. El vehículo sin QR no muestra apartado, placeholder ni imagen rota.
4. Asignar desde ficha autenticada escaneando un QR disponible.
5. Rechazar QR inexistente, de otro taller, desactivado o ya asignado.
6. Rechazar vehículo perteneciente a otro taller.
7. El portal público no permite asignar ni administrar.
8. QR asignado abre sólo el historial público permitido.
9. QR desactivado no revela historial.
10. Preservar los QR históricos ya existentes.
11. Auditar generación, asignación, desvinculación, bloqueo y reactivación.
12. Probar con al menos dos talleres ficticios y verificar aislamiento total.

## Alcance de implementación

Este documento define el comportamiento requerido. La existencia de la tabla de inventario o de una pantalla parcial no significa que el escaneo desde ficha, el PDF de impresión, la auditoría completa ni las pruebas multi-taller estén terminados.
