# R&M Motors Manager

Sistema de gestión multi-taller para mecánica automotriz. Incluye clientes, vehículos, órdenes, stock, caja, historial público por QR y módulos de seguimiento y garantía por reparación.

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
3. Copiar `.env.example` a `.env` y completar URL, publishable/anon key y service role key con los valores que muestra `supabase status`.
4. Iniciar la aplicación:
   ```bash
   bun run dev
   ```

Si usás un proyecto Supabase remoto, tiene que ser uno de desarrollo separado. Revisá el proyecto seleccionado antes de usar `supabase link` o `supabase db push`. Nunca uses las claves de producción para estas pruebas.

## Variables de entorno

- `VITE_SUPABASE_URL`: URL pública de Supabase.
- `VITE_SUPABASE_PUBLISHABLE_KEY`: clave publishable/anon para el navegador.
- `SUPABASE_URL`: URL del backend para el servidor.
- `SUPABASE_PUBLISHABLE_KEY`: clave publishable/anon para llamadas server-side con sesión.
- `SUPABASE_SERVICE_ROLE_KEY`: clave de servicio, sólo servidor. Nunca usar prefijo `VITE_` ni subirla a Git.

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
- QR permanente existente preservado; la respuesta pública agrega sólo los campos permitidos.

## Nueva especificación: QR reutilizables

- Diseño de dos pegatinas: una de activación que abre el flujo autenticado y otra de historial con un QR individual preimpreso.
- Inventario por taller, generación de tandas y PDF imprimible, vinculación autorizada a vehículo/orden, bloqueo, desvinculación y auditoría.
- Roles y controles en servidor/RLS; el QR nunca concede permisos administrativos y el portal público sólo muestra campos permitidos.
- Requisitos, modelo de datos y pruebas de aceptación: `docs/QR_REUTILIZABLES_Y_SEGURIDAD.md`.

## Pendiente antes de una prueba completa

- Aplicar las migraciones en Supabase local/de desarrollo y regenerar `src/integrations/supabase/types.ts` con el esquema real.
- Aplicar las migraciones en Supabase local/de desarrollo y regenerar `src/integrations/supabase/types.ts` con el esquema real.
- Conectar y probar el proveedor de IA server-side; los prompts y límites de seguridad ya están definidos.
- Verificar el flujo completo con una cuenta y datos ficticios, incluidas políticas RLS, carga de fotos, certificados, reclamos y QR.

**No aplicar migraciones a producción ni cargar datos reales hasta completar revisión y pruebas.**
