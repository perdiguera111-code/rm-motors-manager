-- Las políticas heredadas permitían a cualquier integrante modificar el inventario QR,
-- incluso después de restringirlo a dueños. Se eliminan las vías permisivas antiguas.
DROP POLICY IF EXISTS "Taller elimina QR disponibles" ON public.codigos_qr;
DROP POLICY IF EXISTS "Taller registra sus QR" ON public.codigos_qr;
DROP POLICY IF EXISTS "Taller consulta sus QR" ON public.codigos_qr;
DROP POLICY IF EXISTS "Taller actualiza sus QR" ON public.codigos_qr;

-- La política ALL ya cubre SELECT para dueños; se elimina el SELECT duplicado.
DROP POLICY IF EXISTS "Dueños ven historial salarial" ON public.empleados_sueldos_historial;
