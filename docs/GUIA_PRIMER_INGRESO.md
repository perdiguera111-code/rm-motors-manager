# Guía de primer ingreso

## Comportamiento

- Al ingresar al panel por primera vez, cada usuario ve una guía breve de bienvenida.
- La finalización se guarda en los metadatos del usuario autenticado de Supabase, asociada al ID del taller.
- La guía se muestra una sola vez por usuario y taller. Cada nuevo integrante del taller recibe su propia guía.
- Los botones «Omitir guía» y «Finalizar» guardan la misma marca de finalización.
- Si falla el guardado por falta de conexión, se informa el error y no se marca como completada; se puede reintentar.
- El botón «Guía» del encabezado permite abrirla manualmente en cualquier momento, incluso después de completarla.
- No requiere una tabla nueva ni una migración de base de datos: sólo almacena una preferencia de experiencia de usuario en `user_metadata`.

## Contenido

1. Bienvenida y orientación inicial.
2. Órdenes de trabajo.
3. Clientes y vehículos.
4. Garantías y evidencias: evaluación y decisión exclusivamente humana.
5. R&M AI: apartado separado, de asistencia y no de decisión.
6. Turnos y agenda.
7. Caja y stock.
8. Configuración del taller y plan de suscripción.

## Privacidad y alcance

La marca de finalización no contiene datos del negocio, clientes ni vehículos. Se almacena en los metadatos del usuario y se sincroniza con su sesión entre dispositivos. La guía no bloquea el uso del panel: se puede omitir y completar después desde el botón «Guía».
