# Configuración de acceso de R&M Motors Manager

La aplicación ya incluye los flujos de inicio de sesión con Google, recuperación por email y recuperación por teléfono verificado. Los proveedores externos deben habilitarse una sola vez en los paneles de Google y Supabase.

## Google / Gmail

1. En Google Cloud Console, crear o seleccionar un proyecto.
2. Configurar la pantalla de consentimiento OAuth y crear un cliente OAuth de tipo **Aplicación web**.
3. Agregar esta URI como **URI de redireccionamiento autorizada**:

   `https://upzhdlksljyiusbuhxxx.supabase.co/auth/v1/callback`

4. En Supabase Dashboard, abrir **Authentication → Sign In / Providers → Google**, habilitar Google y cargar el Client ID y Client Secret generados en Google Cloud.
5. En **Authentication → URL Configuration**, agregar a Redirect URLs:
   - `https://rm-motors-manager-kp2m-perdiguera111-code.vercel.app/panel`
   - `https://rm-motors-manager-kp2m-perdiguera111-code.vercel.app/panel/configuracion`
   - `https://rm-motors-manager-kp2m-perdiguera111-code.vercel.app/auth/restablecer`

El botón de Google y la vinculación desde Configuración ya están implementados; sin el proveedor habilitado, Supabase rechazará el flujo.

## Recuperación por teléfono

1. En Supabase, abrir **Authentication → Sign In / Providers → Phone**.
2. Habilitar Phone Auth y configurar un proveedor SMS compatible (por ejemplo, Twilio).
3. Cargar las credenciales directamente en Supabase; no incluirlas en el código ni compartirlas en conversaciones.
4. Verificar el número desde **Panel → Configuración → Seguridad y recuperación de cuenta**. Usar formato internacional E.164, por ejemplo `+549381...`.

El acceso por SMS sólo se ofrece a números previamente verificados y vinculados a una cuenta existente. No se crean cuentas nuevas mediante recuperación telefónica.

## Recuperación por email y contraseñas

- La recuperación por email ya está implementada y redirige a `/auth/restablecer`.
- Para producción, configurar un SMTP propio en **Authentication → Emails → SMTP Settings**. El servicio de email integrado de Supabase está restringido y es sólo para desarrollo/pruebas.
- En **Authentication → Password Security**, habilitar **Leaked Password Protection** si el plan del proyecto lo permite. La documentación de Supabase indica que esta opción está disponible en Pro y superiores.
- El DNI no se usa como credencial ni como mecanismo único para descubrir cuentas. El flujo utiliza email, Google o teléfono verificado.

## Seguridad

- La clave `service_role` nunca debe colocarse en variables públicas ni en el frontend.
- Las claves OAuth y SMS se guardan únicamente en los paneles de los proveedores.
- Las URL de redirección deben limitarse a los dominios reales de la aplicación y a los destinos indicados arriba.
