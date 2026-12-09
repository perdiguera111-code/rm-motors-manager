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
3. Copiar `.env.example` a `.env` y completar URL y publishable key. La clave de servicio es opcional y sólo debe configurarse si una función de servidor confiable la necesita; nunca se expone al navegador.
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
bun run test
bun run lint
bun run build
```

GitHub Actions ejecuta tests, lint y build en cada push a `main`, `independent-development`, `migration/taller-rodante` y ramas `feat/**`.

## Funciones presentes en la rama independiente

- Clientes, vehículos y órdenes de trabajo.
- Presupuestos con renglones de mano de obra, repuestos, insumos y tercerizados; descuentos, bonificaciones, IVA, observaciones, validez y salida imprimible.
- Selector de catálogo con búsqueda y posibilidad de cargar manualmente marcas/modelos que no estén en la lista.
- Seguimiento individual por reparación y validación de transiciones.
- Fecha estimada opcional; si queda vacía no se muestra en el QR.
- Historial automático de cambios de estado de órdenes y reparaciones.
- Presets de garantía por taller y snapshots inmutables por reparación.
- Evidencia fotográfica privada por defecto, con publicación sólo cuando el taller la selecciona.
- Panel privado para configurar presets, emitir certificados por reparación, subir evidencias y revisar reclamos.
- Solicitud pública de revisión de garantía por QR, con límite de frecuencia y decisión humana.
- Fotos originales privadas y copias rasterizadas sin EXIF/GPS para el cliente.
- Contratos y prompts seguros iniciales de R&M AI; todavía no está conectado un proveedor.
- Inventario QR inicial y compatibilidad con el QR permanente existente.

## Criterio definitivo de QR

- **Un solo QR público por vehículo**, reutilizable para historial, seguimiento y garantías.
- Los QR se generan o incorporan al inventario como disponibles; imprimirlos no los asigna.
- La asignación se inicia desde la ficha privada de un vehículo, escaneando un código disponible.
- Si un vehículo no tiene QR asignado, el apartado debe quedar oculto/vacío, sin placeholder ni imagen rota.
- El portal público sólo consulta información autorizada; nunca asigna ni administra códigos.
- Se preservan los QR históricos ya impresos y sus rutas.
- No se utiliza un segundo QR de activación.

La especificación completa y sus pruebas de aceptación están en `docs/QR_REUTILIZABLES_Y_SEGURIDAD.md`. **La especificación no implica que todas estas pantallas y controles estén implementados todavía.**

## Pendiente antes de una prueba completa

- Completar el flujo de escaneo y asignación de QR desde la ficha del vehículo; la pantalla de inventario actual todavía requiere adaptación.
- Completar impresión A4 de lotes y auditoría de todas las operaciones QR.
- Verificar que `src/integrations/supabase/types.ts` coincida con el esquema actual de Supabase.
- Conectar y probar el proveedor de IA server-side; los prompts y límites de seguridad ya están definidos.
- Verificar el flujo completo con una cuenta y datos ficticios, incluidas políticas RLS, carga de fotos, certificados, reclamos y QR.

**No aplicar migraciones a producción ni cargar datos reales hasta completar revisión y pruebas.**
