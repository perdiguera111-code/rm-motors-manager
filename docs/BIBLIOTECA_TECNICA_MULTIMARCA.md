# Biblioteca técnica multimarca — R&M Motors Manager

**Estado:** alcance aprobado para incorporación al producto. La integración técnica de fuentes, importación de documentos, interfaz, persistencia, permisos y conexión con R&M AI todavía debe desarrollarse y probarse. Esta especificación no afirma que los enlaces externos estén licenciados para redistribución.

## Objetivo

Crear una biblioteca técnica multimarca consultable desde el taller y desde R&M AI. Debe permitir localizar documentación aplicable a un vehículo sin depender únicamente del nombre comercial: marca, modelo, código de modelo/chasis, año, región, idioma y código de motor.

La biblioteca tendrá dos clases de contenido claramente diferenciadas:

1. **Fuentes externas enlazadas:** catálogo y enlaces al documento original. R&M conserva metadatos, referencia, procedencia y enlace; no copia ni redistribuye el contenido salvo que exista autorización.
2. **Documentos propios o autorizados:** manuales, instructivos, boletines y archivos que el taller o la plataforma tenga derecho a almacenar y procesar. Se guardan en almacenamiento privado con permisos y trazabilidad.

## Fuentes iniciales aportadas

### Toyota Manuals
- URL: https://toyotamanuals.gitlab.io/toyotamanuals/
- Tipo: índice/catálogo externo de documentación Toyota.
- Datos visibles en el catálogo: modelo, código de modelo, motores, rango de años, región, idioma, identificador del manual, formato y enlace de descarga.
- Cobertura observada: modelos como 4Runner, 86, Avensis, Avanza, C-HR, Camry, Corolla, Coaster, Dyna, FJ Cruiser, Fortuner/Hilux y Hiace, entre otros.
- Hay entradas en español y referencias a Latinoamérica, Sudamérica y Argentina en algunas fichas; la compatibilidad regional debe verificarse manual por manual.
- Regla: conservar el enlace y los metadatos permitidos; antes de importar, almacenar, extraer en masa o redistribuir manuales, verificar licencia, titularidad y condiciones del sitio. No saltar autenticaciones, límites ni controles de acceso.

### Google Drive — ATF INSTRUCTIVOS
- URL de carpeta aportada: https://drive.google.com/drive/folders/1ST9VE89VSvEnKPxJsU3Au4lLOVhkKWGE
- El contenido de la carpeta aún no pudo inspeccionarse desde la integración disponible.
- Incorporación pendiente de recibir los archivos o acceso autorizado. No asumir que todo el contenido son manuales ATF ni que cada archivo puede redistribuirse.
- Al incorporar archivos, registrar quién los aportó, fecha, nombre original, tipo, tamaño, checksum, permiso/estado de uso y fuente.

## Catálogo y búsqueda

Cada registro documental debe poder incluir:
- Marca, modelo y denominaciones alternativas.
- Código de modelo/chasis/plataforma.
- Año inicial y final, o fecha de producción cuando esté disponible.
- Región/mercado y variantes de motorización.
- Código de motor y combustible, cuando consten en la fuente.
- Sistema o categoría: motor, transmisión, ATF, frenos, ABS, electricidad, carrocería, mantenimiento, diagnóstico, etc.
- Tipo: manual de reparación, propietario, mantenimiento, diagramas, boletín técnico, instructivo, ficha técnica.
- Idioma, identificador/edición/revisión y fecha de publicación.
- Fuente, URL original, titular/editor, licencia o estado de autorización.
- Formato, páginas y checksum para archivos almacenados.
- Estado: pendiente de verificar, verificado, obsoleto, retirado o no autorizado.

Búsqueda combinable por patente/vehículo identificado, marca, modelo, año, código de chasis, motor, región, sistema, texto y código de documento. Los resultados deben mostrar claramente coincidencias exactas y aproximadas.

## Flujo con patente y ficha del vehículo

1. El usuario ingresa una patente y solicita identificar el vehículo mediante el proveedor autorizado disponible (por ejemplo DATACAR, cuando la integración esté habilitada).
2. R&M muestra los datos devueltos y permite al mecánico corregirlos/confirmarlos; nunca completa motor, versión o código de chasis por inferencia silenciosa.
3. Con la ficha confirmada, la biblioteca busca documentos compatibles por marca, modelo, año, región, motor y código de modelo.
4. Si faltan datos críticos, pregunta al usuario o presenta resultados como posibles, no como coincidencias confirmadas.
5. La patente y los datos personales del titular no se envían a fuentes documentales ni al proveedor de IA si no son necesarios.

## Integración con R&M AI

- R&M AI tendrá una herramienta de consulta de biblioteca separada del buscador web general.
- Toda respuesta técnica basada en documentos debe mostrar fuente, documento, edición/revisión, sección/página y aplicabilidad del vehículo cuando esa información exista.
- Diferenciar explícitamente: dato textual de la fuente, dato medido por el mecánico, cálculo derivado, hipótesis y recomendación de prueba.
- No inventar pares de apriete, holguras, capacidades, presiones, valores eléctricos, intervalos, fluidos ni procedimientos.
- Si no hay fuente aplicable, si la región/motor no coincide o si hay conflicto entre documentos, decirlo claramente y pedir verificación.
- Nunca presentar un dato de otra motorización o mercado como si correspondiera al vehículo consultado.
- El mecánico conserva el criterio profesional. La IA no ejecuta reparaciones ni toma decisiones de garantía, cobro, aprobación o cierre.
- Registrar las fuentes recuperadas y versión/modelo de IA para poder revisar la respuesta.

## Seguridad, privacidad y multi-taller

- Documentos privados almacenados por taller en rutas aisladas; RLS y autorización server-side.
- Documentos de biblioteca global sólo pueden ser administrados por la plataforma central y publicados según su estado de autorización.
- Un taller no puede acceder a archivos privados de otro taller.
- URLs firmadas breves para archivos privados; validar tipo MIME, tamaño, extensión y checksum.
- No exponer credenciales, tokens de Drive ni claves de proveedor en el frontend.
- Auditar cargas, cambios de metadatos, publicaciones, retiros y accesos administrativos.
- Los archivos aportados por un taller no pasan automáticamente a la biblioteca global ni quedan disponibles para otros talleres.

## Multimarca y crecimiento

El esquema debe ser independiente de la marca desde el inicio. Toyota es la primera fuente de prueba, no una estructura exclusiva. Se podrán incorporar Volkswagen, Ford, Chevrolet, Renault, Fiat, Peugeot, Citroën, Nissan, Honda, Hyundai, Kia y otras marcas, sin crear módulos de código separados por fabricante.

## Fases de implementación

1. **Modelo de datos y permisos:** catálogo de fuentes/documentos, compatibilidades vehículo-documento, licencias, archivos privados y auditoría.
2. **Biblioteca manual:** interfaz de búsqueda/filtros, ficha documental, enlaces externos y carga autorizada de archivos.
3. **Primera carga Toyota:** indexar metadatos del catálogo sin copiar el contenido; revisar licencias antes de cualquier descarga/importación.
4. **ATF INSTRUCTIVOS:** inspeccionar los archivos aportados, clasificarlos, comprobar permisos y cargar sólo los autorizados.
5. **Búsqueda contextual:** conectar ficha del vehículo y patente con resultados compatibles.
6. **R&M AI:** recuperación documental con citas internas a página/sección, control de aplicabilidad y pruebas contra respuestas inventadas.
7. **Multimarca:** incorporar nuevas fuentes y documentos siguiendo el mismo contrato.

## Criterios de aceptación

- Una búsqueda por código de motor y modelo devuelve documentos relevantes además de la búsqueda por nombre comercial.
- Los resultados distinguen mercado, año, motor e idioma; no confunden variantes.
- Cada documento permite abrir la fuente original o el archivo privado autorizado.
- La IA cita el documento y ubicación del dato; reconoce cuando no encuentra una fuente válida.
- Pruebas con dos talleres confirman aislamiento de archivos privados.
- No se importa ni redistribuye material protegido sin autorización documentada.
- Si una fuente deja de estar disponible, el registro se marca como enlace no disponible sin inventar una copia.


## Primera implementación — catálogo Toyota

**Estado: implementado en `main`; 13 fichas curadas y enlazadas al catálogo externo.** La ruta es `/panel/biblioteca-tecnica` y aparece en el menú del taller.

- Referencias de Hilux, Fortuner/Hilux SR5, Corolla y Hiace.
- Incluye fichas que el catálogo identifica para Sudamérica y una referencia que menciona expresamente Argentina.
- Búsqueda libre por modelo, código de chasis/modelo, motor y referencia.
- Filtros por idioma y región.
- Buscador de candidatos por modelo, año, código de chasis y motor; prioriza coincidencias por código de motor/chasis y explica los motivos.
- Las coincidencias se presentan como candidatas, nunca como compatibilidad confirmada automática.
- Enlaces a archivos de origen verificados y al catálogo Toyota.

**Límites:** el catálogo externo completo contiene aproximadamente 325 referencias; esta entrega no lo importa por completo. No se copian ni alojan manuales. La búsqueda no está todavía conectada automáticamente a la ficha del vehículo ni a DATACAR; R&M AI no recupera aún contenido de manuales. Persistencia, documentos privados y carga autorizada de Drive quedan pendientes.
