# Plan de pruebas en PC — R&M Motors Manager

Este documento sirve para validar el sistema en entorno local antes de usar datos reales. No ejecutar pruebas destructivas en producción. Las casillas de módulos aún no desarrollados quedan como pruebas futuras.

## 1. Arranque limpio
- [ ] Instalar Docker Desktop, Bun y Supabase CLI.
- [ ] Clonar el repositorio e instalar dependencias.
- [ ] Ejecutar supabase start.
- [ ] Ejecutar supabase db reset y confirmar que todas las migraciones terminan sin errores.
- [ ] Copiar .env.example a .env y completar las variables con los valores de supabase status.
- [ ] Ejecutar bun run dev y abrir la URL local.

## 2. Cuenta, roles y aislamiento
- [ ] Crear dos talleres ficticios y al menos dos usuarios por taller.
- [ ] Verificar que cada usuario vea únicamente los datos de su taller.
- [ ] Probar propietario, administrador, recepción, técnico y caja.
- [ ] Intentar consultar y modificar IDs pertenecientes al otro taller: debe denegarse.
- [ ] Abrir rutas privadas sin sesión: deben redirigir o denegar acceso.
- [ ] Probar cierre de sesión, expiración y recuperación de sesión.
- [ ] Confirmar que los permisos se apliquen en backend/RLS, no sólo en la interfaz.

## 3. Clientes, vehículos y órdenes
- [ ] Crear un cliente y varios vehículos.
- [ ] Buscar por patente y abrir historial cronológico.
- [ ] Crear una orden con varios trabajos/reparaciones.
- [ ] Diferenciar descripción visible para cliente y notas internas.
- [ ] Registrar recepción, kilometraje y checklist del vehículo.
- [ ] Cambiar estado de un trabajo y comprobar quién/cuándo lo cambió.
- [ ] Intentar marcar la orden lista con trabajos pendientes: debe impedirlo.
- [ ] Intentar entregar la orden con trabajos no entregados: debe impedirlo.
- [ ] Registrar fecha/hora estimada y comprobar su visualización pública.

## 4. Presupuestos, IVA y descuentos
- [ ] Crear presupuesto con mano de obra, repuestos y servicios.
- [ ] Activar/desactivar IVA y verificar base, tasa, importe y total.
- [ ] Probar descuento porcentual y fijo.
- [ ] Probar descuento con IVA y sin IVA y comprobar el orden de cálculo configurado.
- [ ] Confirmar que el descuento no se aplique dos veces ni genere importes negativos.
- [ ] Probar redondeos, validez, vencimiento y distintas versiones.
- [ ] Registrar aceptación/rechazo del cliente.
- [ ] Verificar que PDF/impresión coincida con el presupuesto guardado.

## 5. Pagos y caja
- [ ] Registrar seña, pagos parciales y cancelación total.
- [ ] Comprobar saldo pendiente y estado de pago.
- [ ] Probar apertura/cierre de caja, ingresos, egresos y diferencia.
- [ ] Anular un movimiento y comprobar que quede contramovimiento con motivo.
- [ ] Verificar que un usuario sin permiso no pueda alterar pagos ajenos.

## 6. Inventario (cuando esté implementado)
- [ ] Crear repuestos, proveedores y stock inicial.
- [ ] Registrar entradas, salidas, devoluciones, reservas y ajustes.
- [ ] Vincular consumo de repuesto a una orden.
- [ ] Verificar alerta de stock mínimo y bloqueo de stock negativo no autorizado.
- [ ] Reconstruir stock desde movimientos y comprobar trazabilidad.

## 7. Agenda y notificaciones (cuando esté implementado)
- [ ] Crear, confirmar, reprogramar y cancelar turnos.
- [ ] Convertir un turno en orden sin duplicar cliente/vehículo.
- [ ] Probar solapamiento de turnos y excepciones autorizadas.
- [ ] Verificar alertas de turno, demora, vehículo listo, presupuesto, deuda, stock y reclamo.
- [ ] Confirmar preferencias, leído/no leído y que los reintentos no dupliquen notificaciones.

## 8. Gastos y panel financiero (cuando esté implementado)
- [ ] Registrar gastos fijos, variables y gastos asociados a órdenes.
- [ ] Comparar presupuestos, facturación, cobros y saldos por separado.
- [ ] Comprobar reportes por período y exportaciones.
- [ ] Verificar que margen y ganancia indiquen qué conceptos incluyen.

## 9. QR público y privacidad
- [ ] Generar/abrir QR desde ventana privada o teléfono sin sesión.
- [ ] Confirmar que se vean únicamente estado, trabajos públicos, ETA y evidencias autorizadas.
- [ ] Confirmar que NO aparezcan notas internas, diagnóstico privado, precios, pagos ni datos de contacto.
- [ ] Probar token inválido y revocado: no deben revelar información.
- [ ] Confirmar que fotos originales permanezcan privadas y copia pública no conserve EXIF/GPS.

## 10. Garantías
- [ ] Crear y modificar plazo preestablecido.
- [ ] Emitir certificados de 30, 90, 180 y 365 días.
- [ ] Emitir garantía con fecha manual y otra sin garantía.
- [ ] Cambiar preset y confirmar que certificados emitidos no cambien.
- [ ] Adjuntar evidencia privada y copia autorizada para cliente.
- [ ] Enviar reclamo desde QR y comprobar ingreso a bandeja interna.
- [ ] Verificar límite de reclamos y decisión humana.
- [ ] Confirmar que decisión y motivo queden auditados.
- [ ] Probar adjuntos/fotos del reclamo cuando se incorporen.

## 11. WhatsApp e IA (cuando se conecten)
- [ ] Verificar consentimiento y vista previa antes de enviar mensajes.
- [ ] Probar plantillas de turno, presupuesto, vehículo listo, QR y recordatorio.
- [ ] Confirmar registro de entrega/error y ausencia de mensajes duplicados.
- [ ] Verificar que IA separe mediciones, hipótesis y pruebas siguientes.
- [ ] Comprobar que pregunte datos faltantes y no invente especificaciones.
- [ ] Confirmar que no apruebe presupuestos, pagos ni garantías automáticamente.
- [ ] Revisar que el usuario pueda corregir o descartar sugerencias.

## 12. Backups, auditoría y recuperación (cuando estén implementados)
- [ ] Ejecutar backup de base y archivos.
- [ ] Restaurar en entorno separado y verificar integridad.
- [ ] Probar alertas de backup fallido.
- [ ] Buscar auditoría por usuario, acción, entidad y período.
- [ ] Exportar datos de un taller y comprobar que no incluya datos de otro.

## 13. Móvil, impresión y operación
- [ ] Probar Android con pantalla angosta.
- [ ] Probar formularios largos, teclado, botones y carga de fotos.
- [ ] Imprimir/guardar presupuesto y certificado como PDF.
- [ ] Verificar QR y enlaces desde otro dispositivo.
- [ ] Probar conexión intermitente y reintentos sin duplicar órdenes ni pagos.

## Criterio para habilitar uso real
No cargar datos reales hasta que:
1. Las migraciones locales pasen sin errores.
2. Roles y aislamiento entre talleres estén verificados.
3. El QR no exponga información privada.
4. Presupuestos, pagos y garantías cuadren en casos de prueba.
5. Exista backup y procedimiento de restauración probado.
6. Las funciones críticas tengan pruebas automatizadas y validación manual.

**Importante:** las pruebas locales no modifican producción. No aplicar migraciones ni cargar datos reales en producción como parte de esta validación.
