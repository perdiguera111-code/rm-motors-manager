# R&M Motors Manager

Sistema de gestión multi-taller para mecánica automotriz. El objetivo es usarlo primero en R&M Motors y preparar una plataforma SaaS para otros talleres.

## Puesta en marcha local

Requisitos:
- Bun o Node.js reciente.
- Docker Desktop si vas a levantar Supabase local.
- Supabase CLI instalado.

1. Instalar dependencias:
   ```bash
   bun install
   ```
2. Levantar Supabase local y aplicar las migraciones versionadas:
   ```bash
   supabase start
   supabase db reset
   supabase status
   ```
   `supabase db reset` crea la base local desde cero y ejecuta los archivos de `supabase/migrations`. No lo ejecutes contra producción.
3. Copiar `.env.example` a `.env`. El archivo ya incluye la URL y la publishable key pública del proyecto conectado. Si levantás Supabase local, reemplazá esos valores por la URL y la publishable/anon key que muestra `supabase status`.
4. Iniciar la aplicación:
   ```bash
   bun run dev
   ```

Si usás un proyecto Supabase remoto, tiene que ser uno de desarrollo separado. Revisá el proyecto seleccionado antes de usar `supabase link` o `supabase db push`. No ejecutes `supabase db reset` ni `supabase db push` contra el proyecto remoto conectado. Para pruebas locales aisladas, usá la URL y claves que entrega `supabase status`.

## Variables de entorno

- `VITE_SUPABASE_URL`: URL pública de Supabase.
- `VITE_SUPABASE_PUBLISHABLE_KEY`: clave publishable/anon para el navegador.
- `SUPABASE_URL`: URL del backend para el servidor.
- `SUPABASE_PUBLISHABLE_KEY`: clave publishable/anon para llamadas server-side con sesión.
- `SUPABASE_SERVICE_ROLE_KEY`: clave de servicio, sólo servidor. Nunca usar prefijo `VITE_` ni subirla a Git. No es necesaria para iniciar la interfaz.

## Comandos

```bash
bun run dev
bun test
bun run lint
bun run build
```

GitHub Actions ejecuta tests, lint y build en cada push a `main`, `independent-development` y ramas `feat/**`.

## Implementado en esta etapa

- Seguimiento individual por reparación y validación de transiciones.
- Fecha estimada opcional; si queda vacía no se muestra en el QR.
- Historial automático de cambios de estado de órdenes y reparaciones.
- Presets de garantía por taller y snapshots inmutables por reparación.
- Evidencia fotográfica privada por defecto, con publicación sólo cuando el taller la selecciona.
- Panel privado para configurar presets, emitir certificados por reparación, subir evidencias y revisar reclamos.
- Solicitud pública de revisión de garantía por QR, con límite de frecuencia y decisión humana.
- Fotos originales privadas y copias rasterizadas sin EXIF/GPS para el cliente.
- Contratos y prompts seguros iniciales de R&M AI; todavía no está conectado un proveedor.
- Apartado independiente R&M AI en el menú del taller; la pantalla informa que el proveedor todavía no está conectado.
- Guía interactiva de primer ingreso, una sola vez por usuario y taller, con opción de omitir y acceso permanente desde el botón «Guía»; progreso guardado en metadatos del usuario. Ver [docs/GUIA_PRIMER_INGRESO.md](docs/GUIA_PRIMER_INGRESO.md).
- QR permanente existente preservado; la respuesta pública agrega sólo los campos permitidos.
- Núcleo de inventario: cálculo cronológico de entradas, salidas y ajustes, bloqueo de stock negativo y alertas de reposición.
- Núcleo de caja: arqueo de efectivo, separación de transferencias/tarjetas y detección de diferencias al cierre.
- Núcleo de gastos: resumen mensual por categoría, con separación entre importes pagados y pendientes.
- Núcleo de agenda: detección de superposición por mecánico y vehículo, respetando taller y estados cancelados/finalizados.
- Pruebas unitarias nuevas para inventario, caja y agenda.

**Regla de garantías:** el responsable del taller evalúa personalmente cada reclamo y decide si se acepta o rechaza, dejando un fundamento registrado. R&M AI está en un apartado independiente y no interviene en garantías. Ver [docs/RM_AI_Y_GARANTIAS.md](docs/RM_AI_Y_GARANTIAS.md).

**Alcance de los tres últimos puntos:** por ahora son reglas de dominio puras y pruebas unitarias; todavía no equivalen a pantallas conectadas, persistencia Supabase, políticas RLS ni sincronización entre dispositivos. La disponibilidad de turnos también debe verificarse en servidor/base de datos para evitar reservas simultáneas.

## Hoja de ruta completa

El alcance solicitado está documentado en [docs/ALCANCE_PRODUCTO_Y_HOJA_DE_RUTA.md](docs/ALCANCE_PRODUCTO_Y_HOJA_DE_RUTA.md). Incluye inventario, agenda, alertas, gastos, panel financiero, WhatsApp, R&M AI, usuarios/roles, multi-taller, copias de seguridad, auditoría y funciones futuras.

El plan de validación en PC está en [docs/PLAN_PRUEBAS_PC.md](docs/PLAN_PRUEBAS_PC.md).

**Importante:** la hoja de ruta registra funcionalidades previstas; no significa que todos esos módulos estén implementados. Cada módulo se considerará terminado cuando tenga código integrado, migraciones versionadas cuando correspondan, pruebas y validación funcional.

## Pendiente antes de una prueba completa

- Aplicar las migraciones en Supabase local/de desarrollo y regenerar `src/integrations/supabase/types.ts` con el esquema real.
- Conectar los núcleos de inventario, caja, gastos y agenda a sus pantallas y tablas protegidas por RLS.
- Conectar y probar el proveedor de IA server-side; los prompts y límites de seguridad ya están definidos.
- Verificar el flujo completo con una cuenta y datos ficticios, incluidas políticas RLS, carga de fotos, certificados, reclamos y QR.
- No desarrollar ni probar integraciones pagas sin confirmar antes proveedor, costos y credenciales de desarrollo.

**No aplicar migraciones a producción ni cargar datos reales hasta completar revisión y pruebas.**

- Base de dominio para identificación vehicular por patente con normalización y mapeo de la respuesta pública de DATACAR; el transporte HTTP real queda pendiente de credenciales y confirmación del endpoint/contrato técnico.

## Modelo comercial SaaS

R&M Motors Manager tendrá **un solo producto y un solo plan**, con todas las funciones para todos los talleres. Cada taller podrá elegir entre una suscripción mensual recurrente o una licencia de por vida mediante un pago único mayor. Ninguna modalidad bloquea módulos ni crea niveles de servicio.

Las reglas de dominio están en `src/lib/suscripciones.ts`, sus pruebas en `src/test/suscripciones.test.ts`, la migración en `supabase/migrations/0004_suscripcion_unica_y_licencia.sql` y el detalle en [docs/FACTURACION_SAAS.md](docs/FACTURACION_SAAS.md). Los precios quedan sin configurar; no hay cobros reales ni integración activa de Mercado Pago todavía. La migración debe probarse primero en Supabase local/desarrollo.

### Facturación de la plataforma

La administración central está en `/plataforma` (requiere `app_metadata.platform_admin=true`) y cada dueño de taller tiene `/panel/facturacion`. Las Edge Functions seguras están en `supabase/functions/billing-*`; sus secretos y despliegue se explican en [supabase/functions/README.md](supabase/functions/README.md). No se habilitaron cobros ni se desplegaron funciones a producción.

## Biblioteca técnica multimarca

Se incorporó al alcance de producto la biblioteca técnica multimarca: catálogo inicial Toyota Manuals, futura revisión de la carpeta ATF INSTRUCTIVOS, búsqueda por modelo/año/región/código de chasis y motor, documentos autorizados y consulta contextual desde R&M AI con fuente y página. La especificación está en [docs/BIBLIOTECA_TECNICA_MULTIMARCA.md](docs/BIBLIOTECA_TECNICA_MULTIMARCA.md).

**Estado:** primera pantalla funcional en `/panel/biblioteca-tecnica`, con 13 fichas Toyota curadas y enlazadas al catálogo externo. Incluye búsqueda libre, filtros por idioma/región y un buscador de candidatos por modelo, año, código de chasis y motor. Las coincidencias por motor/chasis se priorizan, pero siguen siendo candidatas que el mecánico debe validar. No se alojan ni redistribuyen manuales. La indexación completa, persistencia, integración automática con DATACAR y consulta documental de R&M AI siguen pendientes. La carpeta de Drive aún requiere inspección mediante acceso autorizado. Ver [docs/BIBLIOTECA_TECNICA_MULTIMARCA.md](docs/BIBLIOTECA_TECNICA_MULTIMARCA.md).
