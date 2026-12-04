# Separación entre Garantías y R&M AI

Esta decisión funcional es obligatoria para el producto completo.

## Garantías y evidencias

El módulo de Garantías es independiente de R&M AI. Su flujo incluye certificados por reparación, fotografías y documentos de respaldo, solicitudes de revisión recibidas desde el QR, consulta del historial y registro de la resolución.

**La evaluación es exclusivamente humana.** El dueño o responsable autorizado del taller revisa los antecedentes y decide si acepta, rechaza o mantiene en evaluación el reclamo. Debe registrar el fundamento de la decisión. R&M AI no participa en esta evaluación, no recomienda una resolución y no puede aceptar, rechazar, cerrar ni modificar reclamos.

Las fotografías originales permanecen privadas. Sólo se publica una copia saneada cuando el taller lo autoriza expresamente. El QR muestra únicamente los datos públicos permitidos.

## R&M AI

R&M AI tiene su propio apartado en el menú del panel, separado de Garantías. Está pensado como asistente para el trabajo mecánico y administrativo, por ejemplo:

- Diagnóstico basado en síntomas, códigos DTC, mediciones y pruebas.
- Separación clara entre hechos, hipótesis y pruebas siguientes.
- Orientación técnica y consulta de procedimientos con fuentes verificables.
- Ayuda para redactar presupuestos sin inventar precios, cantidades ni impuestos.
- Explicación de reparaciones para clientes.

La IA no reemplaza al mecánico, no inventa especificaciones y no ejecuta acciones sensibles sin confirmación humana. No debe recibir datos personales que no sean necesarios.

## Estado de implementación

- [x] Garantías y evidencias continúan en su módulo propio.
- [x] Decisión humana con fundamento obligatorio para aceptar o rechazar reclamos.
- [x] Entrada independiente de R&M AI en el menú y en el inicio del taller.
- [x] Pantalla propia de R&M AI con alcance y reglas de seguridad.
- [ ] Conectar un proveedor de IA desde backend y probarlo en entorno de desarrollo.
- [ ] Implementar las herramientas interactivas de diagnóstico y asistencia presupuestaria.
- [ ] Validar privacidad, costos, límites y registro de uso antes de activar el proveedor.

La pantalla de R&M AI no simula respuestas: hasta que exista un proveedor configurado y probado, informa que la conexión está pendiente.
