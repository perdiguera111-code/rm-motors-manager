# Hoja de ruta: aplicaciones nativas R&M Motors Manager

La prioridad es terminar y estabilizar la versión web antes de distribuir instaladores nativos. La aplicación debe conservar una única cuenta, organización, base de datos y permisos en Supabase; el APK y el EXE serán clientes del mismo sistema, no productos separados.

## Etapa 1 — Web estable e instalable
- Completar pruebas funcionales de órdenes, caja, stock, hojas de trabajo, QR, sucursales, permisos y facturación.
- Corregir errores de build, tipos, lint y pruebas.
- Preparar manifest, iconos, splash screen y comportamiento instalable como PWA.
- Verificar cámara, carga de fotos, impresión y enlaces desde Android y escritorio.

## Etapa 2 — Android APK
- Evaluar Capacitor como contenedor nativo Android.
- Integrar permisos de cámara, galería, archivos, notificaciones y enlaces profundos.
- Mantener autenticación y datos en Supabase.
- Probar en teléfonos reales de mecánicos y encargados.
- Generar APK de prueba y, cuando esté aprobado, AAB firmado para Play Store o distribución privada.

## Etapa 3 — Windows EXE
- Evaluar Tauri para un instalador liviano de Windows; usar Electron sólo si una dependencia del runtime lo exige.
- Integrar selector de archivos, cámara cuando exista, impresión y apertura de enlaces.
- Generar instalador firmado y probar actualizaciones.

## Modo sin conexión
La primera versión nativa puede requerir conexión para consultar y guardar información. Si se necesita trabajar sin internet en talleres con mala señal, se debe diseñar una cola local cifrada y sincronización con resolución de conflictos antes de prometer modo offline completo.

## Condición de inicio
No empezar la conversión nativa hasta que la versión web haya pasado las pruebas de aceptación y las migraciones estén aplicadas y verificadas en un entorno de desarrollo. No publicar en tiendas ni distribuir instaladores finales sin aprobación explícita.
