-- Acceso completo para propietarios/encargados; acceso limitado para mecánicos.
-- Los mecánicos conservan lectura y operación diaria, pero no administran caja,
-- inventario, QR ni eliminan registros maestros.

DROP POLICY IF EXISTS "Taller abre sesiones de caja" ON public.caja_sesiones;
DROP POLICY IF EXISTS "Taller cierra sus sesiones de caja" ON public.caja_sesiones;
DROP POLICY IF EXISTS "Taller ve sus sesiones de caja" ON public.caja_sesiones;
CREATE POLICY "Dueños administran sesiones de caja"
ON public.caja_sesiones FOR ALL TO authenticated
USING (taller_id = public.mi_taller_id() AND public.has_role(auth.uid(), public.mi_taller_id(), 'dueno'::public.rol_taller))
WITH CHECK (taller_id = public.mi_taller_id() AND public.has_role(auth.uid(), public.mi_taller_id(), 'dueno'::public.rol_taller));

DROP POLICY IF EXISTS "Taller borra sus datos" ON public.movimientos_caja;
DROP POLICY IF EXISTS "Taller crea sus datos" ON public.movimientos_caja;
DROP POLICY IF EXISTS "Taller edita sus datos" ON public.movimientos_caja;
DROP POLICY IF EXISTS "Taller ve sus datos" ON public.movimientos_caja;
CREATE POLICY "Dueños administran movimientos de caja"
ON public.movimientos_caja FOR ALL TO authenticated
USING (taller_id = public.mi_taller_id() AND public.has_role(auth.uid(), public.mi_taller_id(), 'dueno'::public.rol_taller))
WITH CHECK (taller_id = public.mi_taller_id() AND public.has_role(auth.uid(), public.mi_taller_id(), 'dueno'::public.rol_taller));

DROP POLICY IF EXISTS "Taller actualiza inventario QR" ON public.codigos_qr;
DROP POLICY IF EXISTS "Taller consulta inventario QR" ON public.codigos_qr;
DROP POLICY IF EXISTS "Taller elimina inventario QR" ON public.codigos_qr;
DROP POLICY IF EXISTS "Taller importa inventario QR" ON public.codigos_qr;
DROP POLICY IF EXISTS "ocultar_registros_en_papelera" ON public.codigos_qr;
CREATE POLICY "Dueños consultan inventario QR"
ON public.codigos_qr FOR SELECT TO authenticated
USING (
  taller_id = public.mi_taller_id()
  AND public.has_role(auth.uid(), public.mi_taller_id(), 'dueno'::public.rol_taller)
  AND NOT public.registro_en_papelera('codigos_qr'::text, id)
);
CREATE POLICY "Dueños importan inventario QR"
ON public.codigos_qr FOR INSERT TO authenticated
WITH CHECK (taller_id = public.mi_taller_id() AND public.has_role(auth.uid(), public.mi_taller_id(), 'dueno'::public.rol_taller));
CREATE POLICY "Dueños actualizan inventario QR"
ON public.codigos_qr FOR UPDATE TO authenticated
USING (taller_id = public.mi_taller_id() AND public.has_role(auth.uid(), public.mi_taller_id(), 'dueno'::public.rol_taller))
WITH CHECK (taller_id = public.mi_taller_id() AND public.has_role(auth.uid(), public.mi_taller_id(), 'dueno'::public.rol_taller));
CREATE POLICY "Dueños eliminan inventario QR"
ON public.codigos_qr FOR DELETE TO authenticated
USING (taller_id = public.mi_taller_id() AND public.has_role(auth.uid(), public.mi_taller_id(), 'dueno'::public.rol_taller));

DROP POLICY IF EXISTS "Taller borra sus datos" ON public.stock_productos;
DROP POLICY IF EXISTS "Taller crea sus datos" ON public.stock_productos;
DROP POLICY IF EXISTS "Taller edita sus datos" ON public.stock_productos;
CREATE POLICY "Dueños eliminan productos de stock"
ON public.stock_productos FOR DELETE TO authenticated
USING (taller_id = public.mi_taller_id() AND public.has_role(auth.uid(), public.mi_taller_id(), 'dueno'::public.rol_taller));
CREATE POLICY "Dueños crean productos de stock"
ON public.stock_productos FOR INSERT TO authenticated
WITH CHECK (taller_id = public.mi_taller_id() AND public.has_role(auth.uid(), public.mi_taller_id(), 'dueno'::public.rol_taller));
CREATE POLICY "Dueños editan productos de stock"
ON public.stock_productos FOR UPDATE TO authenticated
USING (taller_id = public.mi_taller_id() AND public.has_role(auth.uid(), public.mi_taller_id(), 'dueno'::public.rol_taller))
WITH CHECK (taller_id = public.mi_taller_id() AND public.has_role(auth.uid(), public.mi_taller_id(), 'dueno'::public.rol_taller));

DROP POLICY IF EXISTS "Taller registra movimientos de stock" ON public.stock_movimientos;
CREATE POLICY "Dueños registran movimientos de stock"
ON public.stock_movimientos FOR INSERT TO authenticated
WITH CHECK (
  taller_id = public.mi_taller_id()
  AND public.has_role(auth.uid(), public.mi_taller_id(), 'dueno'::public.rol_taller)
  AND EXISTS (
    SELECT 1 FROM public.stock_productos p
    WHERE p.id = stock_movimientos.producto_id AND p.taller_id = stock_movimientos.taller_id
  )
);

DROP POLICY IF EXISTS "Taller borra sus datos" ON public.clientes;
CREATE POLICY "Dueños eliminan clientes"
ON public.clientes FOR DELETE TO authenticated
USING (taller_id = public.mi_taller_id() AND public.has_role(auth.uid(), public.mi_taller_id(), 'dueno'::public.rol_taller));

DROP POLICY IF EXISTS "Taller borra sus datos" ON public.vehiculos;
CREATE POLICY "Dueños eliminan vehículos"
ON public.vehiculos FOR DELETE TO authenticated
USING (taller_id = public.mi_taller_id() AND public.has_role(auth.uid(), public.mi_taller_id(), 'dueno'::public.rol_taller));

DROP POLICY IF EXISTS "Taller borra sus datos" ON public.turnos;
CREATE POLICY "Dueños eliminan turnos"
ON public.turnos FOR DELETE TO authenticated
USING (taller_id = public.mi_taller_id() AND public.has_role(auth.uid(), public.mi_taller_id(), 'dueno'::public.rol_taller));
