DROP POLICY IF EXISTS "Taller cierra sus sesiones de caja" ON public.caja_sesiones;
CREATE POLICY "Taller cierra sus sesiones de caja"
  ON public.caja_sesiones FOR UPDATE TO authenticated
  USING (taller_id = public.mi_taller_id() AND estado = 'abierta')
  WITH CHECK (
    taller_id = public.mi_taller_id()
    AND estado = 'cerrada'
    AND cerrada_en IS NOT NULL
    AND efectivo_contado IS NOT NULL
  );

CREATE OR REPLACE FUNCTION public.validar_sesion_movimiento_caja()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.sesion_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.caja_sesiones s
    WHERE s.id = NEW.sesion_id
      AND s.taller_id = NEW.taller_id
      AND s.estado = 'abierta'
    FOR KEY SHARE
  ) THEN
    RAISE EXCEPTION 'La sesión de caja no está abierta o no pertenece a este taller'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
