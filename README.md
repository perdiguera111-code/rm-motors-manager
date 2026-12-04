# R&M Motors Manager

Sistema de gestión para talleres mecánicos, con órdenes de trabajo, clientes, vehículos, presupuestos, caja, historial público por QR y garantías.

## Desarrollo local

Requisitos: Bun (recomendado) o Node.js reciente.

```bash
cp .env.example .env
bun install
bun run dev
```

La aplicación necesita un proyecto Supabase de desarrollo. Cargá en .env los valores de ese proyecto. No uses claves de producción para pruebas.

## Variables de entorno

- VITE_SUPABASE_URL: URL pública del proyecto Supabase.
- VITE_SUPABASE_PUBLISHABLE_KEY: clave pública/publishable del proyecto.
- SUPABASE_URL: URL del proyecto para el servidor.
- SUPABASE_PUBLISHABLE_KEY: clave pública/publishable para el servidor.
- SUPABASE_SERVICE_ROLE_KEY: opcional, exclusivamente servidor; nunca usar en el navegador ni subirla a Git.

## Comandos

```bash
bun run dev
bun test
bun run lint
bun run build
```

## Estado de la migración

El código fuente y las migraciones existentes se copiaron desde el repositorio anterior. Se excluyeron los archivos .env y la configuración específica de Lovable. Esta rama es de desarrollo; todavía hay que validar el arranque independiente, configurar Supabase de pruebas y completar las funciones nuevas de garantías, evidencia, reclamos y asistencia IA.

**No ejecutar migraciones sobre producción ni cargar datos reales hasta completar la revisión de seguridad y pruebas.**
CI: GitHub Actions ejecuta tests, lint y build en cada push. La validación de fechas de garantías fue corregida y está pendiente de una nueva ejecución completa.

El chequeo de lint aplica reglas estáticas; el formateo Prettier del código histórico queda como tarea de limpieza separada.
