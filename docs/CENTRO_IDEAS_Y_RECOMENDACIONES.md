# Centro de ideas y evolución de R&M

**Estado: requisito aprobado para desarrollo; todavía no conectado a base de datos ni disponible en la interfaz.**

## Objetivo

Convertir la escucha de los talleres en una ventaja permanente del producto. Cada taller podrá proponer mejoras y comunicar necesidades directamente al equipo de R&M. La bandeja completa será privada de la administración central de la plataforma.

## Experiencia del taller

- Entrada propia en el menú: **Ideas y recomendaciones**.
- Formulario para describir qué necesita, qué función falta, qué debería mejorarse o qué problema encontró.
- Categorías: nueva función, mejora de una función existente, problema/error y experiencia/uso.
- Texto libre con validación y límite de longitud; adjuntos opcionales de imágenes con límites de tipo/tamaño.
- Historial de las propuestas enviadas por ese taller y estado de seguimiento.
- Respuesta privada del equipo R&M y notificación al taller cuando cambie el estado o haya una respuesta.
- No mostrar a un taller las propuestas, identidad, comentarios ni archivos de otros talleres.

## Consola central de R&M

- Bandeja global accesible únicamente a administradores centrales autenticados, nunca a dueños de talleres por el solo hecho de ser dueños.
- Filtros por estado, categoría, fecha y taller; búsqueda por texto.
- Detalle con autor, taller, fecha, contenido, adjuntos privados, respuestas e historial de cambios.
- Estados: recibida, en evaluación, planificada, en desarrollo, implementada y no planificada.
- Notas internas privadas, respuesta visible al taller y registro de quién cambió cada estado.
- Posibilidad de vincular propuestas duplicadas a una idea principal y contabilizar apoyos sin exponer propuestas privadas.
- Panel de tendencias: temas más solicitados, talleres afectados, frecuencia y antigüedad; las métricas no reemplazan la revisión humana.

## Privacidad y seguridad obligatorias

- Aislamiento por taller en todas las consultas, mutaciones y archivos.
- El taller sólo puede crear propuestas y leer las propias; no puede leer la bandeja global ni modificar estados administrativos.
- La consola central usa una autorización explícita de plataforma verificada en servidor (por ejemplo, claim `app_metadata.platform_admin`), no un campo editable por el usuario.
- RLS deniega por defecto y se prueba con al menos dos talleres y un usuario sin privilegios.
- Adjuntos en bucket privado, rutas no predecibles y URLs firmadas de corta duración; validar MIME real, extensión, tamaño y autorización.
- Auditoría de creación, respuesta, cambio de estado, vinculación y acceso administrativo.
- No incluir información personal del cliente final, patentes ni datos sensibles en sugerencias salvo que sean imprescindibles; advertir al usuario que no adjunte credenciales ni datos privados.
- Las propuestas nunca modifican el producto automáticamente. La administración decide qué se acepta, prioriza y desarrolla.

## Modelo de datos propuesto

- `recomendaciones`: id, taller_id, autor_id, categoría, título, descripción, estado, recomendación_padre_id opcional, created_at, updated_at.
- `recomendacion_adjuntos`: id, recomendacion_id, taller_id, ruta_privada, nombre_original saneado, MIME validado, tamaño, created_at.
- `recomendacion_respuestas`: id, recomendacion_id, autor_id, visibilidad (taller/solo_admin), mensaje, created_at.
- `recomendacion_eventos`: id, recomendacion_id, actor_id, tipo, estado_anterior/nuevo, metadatos mínimos y created_at.
- Los apoyos/votos, si se habilitan, se almacenan aparte con unicidad por recomendación y usuario/taller; no deben revelar identidades de otros talleres.

Los nombres y tipos finales deben alinearse con el esquema real del proyecto antes de crear la migración. No desplegar a producción sin pruebas RLS y de archivos.

## Criterios de aceptación

1. Un taller puede enviar una recomendación desde móvil y verla en su historial.
2. Un segundo taller no puede consultar esa recomendación, ni siquiera manipulando IDs o rutas de archivos.
3. Un usuario de taller no puede abrir la consola central ni consultar recomendaciones globales.
4. Un administrador central puede filtrar, responder, cambiar estado y consultar auditoría.
5. El taller recibe la respuesta/estado sin ver notas internas.
6. Archivos privados no son accesibles por URL pública ni por otro taller.
7. Las propuestas no ejecutan cambios automáticos ni comprometen fechas de entrega.
8. Pruebas automatizadas cubren roles, aislamiento multi-taller, archivos y transiciones de estado.

## Principio de producto

Las recomendaciones no son un buzón abandonado: son un circuito de escucha y evolución. R&M debe cerrar el ciclo informando qué se evaluó y qué decisión se tomó, sin prometer que toda idea será desarrollada.
