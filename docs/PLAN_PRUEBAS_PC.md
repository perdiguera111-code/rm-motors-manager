# Plan de pruebas en PC — R&M Motors Manager

Este documento sirve para validar el sistema en entorno local antes de usar datos reales. No ejecutar pruebas destructivas en producción.

## 1. Arranque limpio
- [ ] Instalar Docker Desktop, Bun y Supabase CLI.
- [ ] Clonar el repositorio e instalar dependencias.
- [ ] Ejecutar `supabase start`.
- [ ] Ejecutar `supabase db reset` y confirmar que todas las migraciones terminan sin errores.
- [ ] Copiar `.env.example` a `.env` y completar las variables con los valores de `supabase status`.
- [ ] Ejecutar `bun run dev` y abrir la URL local.

## 2. Cuenta y aislamiento
- [ ] Crear un taller de prueba y dos usuarios con roles distintos.
- [ ] Verificar que cada usuario vea únicamente los datos de su taller.
- [ ] Verificar permisos de propietario, administrador y técnico.
- [ ] Intentar abrir rutas privadas sin iniciar sesión: deben redirigir o denegar acceso.
- [ ] Probar cierre de sesión y recuperación de sesión.

## 3. Clientes, vehículos y órdenes
- [ ] Crear un cliente y varios vehículos.
- [ ] Crear una orden con varios trabajos/reparaciones.
- [ ] Diferenciar descripción visible para cliente y notas internas.
- [ ] Cambiar el estado de un trabajo y comprobar que queda registrado quién y cuándo lo cambió.
- [ ] Intentar marcar la orden como lista con trabajos pendientes: debe impedirlo.
- [ ] Intentar entregar la orden con trabajos no entregados: debe impedirlo.
- [ ] Registrar fecha y hora estimada y comprobar su visualización pública.

## 4. Presupuestos e impuestos
- [ ] Crear un presupuesto con mano de obra y repuestos.
- [ ] Activar y desactivar IVA y comprobar los totales.
- [ ] Probar descuento porcentual y fijo, por separado y combinados si la interfaz lo permite.
- [ ] Confirmar que el descuento no se aplique dos veces ni genere importes negativos.
- [ ] Probar redondeos y presupuestos sin IVA.
- [ ] Verificar que el total impreso/compartido coincida con el total guardado.

## 5. Pagos
- [ ] Registrar una seña y luego un pago parcial.
- [ ] Comprobar saldo pendiente y estado de pago.
- [ ] Registrar cancelación total.
- [ ] Verificar que un usuario sin permiso no pueda alterar pagos ajenos.

## 6. QR público y privacidad
- [ ] Generar/abrir el QR de una orden de prueba desde una ventana privada o un teléfono sin sesión.
- [ ] Confirmar que se vean únicamente los datos autorizados: estado, trabajos públicos, fechas/ETA y evidencias marcadas como visibles.
- [ ] Confirmar que NO aparezcan notas internas, diagnóstico privado, precios, pagos, teléfono, dirección ni datos de acceso.
- [ ] Probar un token inválido y uno revocado: no deben revelar información.
- [ ] Confirmar que las fotos originales permanezcan privadas y que la copia pública no conserve metadatos EXIF/GPS.

## 7. Garantías
- [ ] Crear y modificar un plazo preestablecido.
- [ ] Emitir certificados de 30, 90, 180 y 365 días.
- [ ] Emitir una garantía con fecha manual y otra sin garantía.
- [ ] Cambiar un preset y confirmar que certificados ya emitidos no cambien.
- [ ] Adjuntar evidencia privada y una copia autorizada para el cliente.
- [ ] Enviar un reclamo desde el QR y comprobar que ingrese a la bandeja interna.
- [ ] Verificar el límite de reclamos repetidos y que la aceptación/rechazo requiera decisión humana.
- [ ] Confirmar que la decisión y su motivo queden auditados.

## 8. IA (cuando se conecte un proveedor)
- [ ] Verificar que separe datos medidos, hipótesis y pruebas siguientes.
- [ ] Comprobar que pregunte por datos faltantes y no invente especificaciones.
- [ ] Confirmar que no apruebe presupuestos, pagos ni garantías automáticamente.
- [ ] Revisar que el usuario pueda corregir o descartar cualquier sugerencia.

## 9. Móvil, impresión y operación
- [ ] Probar en Android con pantalla angosta.
- [ ] Probar formularios largos, teclado, botones y carga de fotos.
- [ ] Imprimir o guardar presupuesto y certificado como PDF.
- [ ] Verificar que QR y enlaces funcionen desde otro dispositivo.
- [ ] Probar errores de conexión y reintento sin duplicar órdenes ni pagos.

## Criterio para habilitar uso real
No cargar datos reales hasta que:
1. Las migraciones locales pasen sin errores.
2. Los permisos y el aislamiento entre talleres estén verificados.
3. El QR no exponga información privada.
4. Presupuestos, pagos y garantías cuadren en casos de prueba.
5. Exista una copia de seguridad y un procedimiento de restauración probado.

**Importante:** las pruebas locales no modifican producción. No aplicar migraciones ni cargar datos reales en producción como parte de esta validación.
