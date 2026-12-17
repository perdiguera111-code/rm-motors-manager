-- Esta función sólo debe ejecutarse como trigger de movimientos_caja, nunca como RPC público.
REVOKE ALL ON FUNCTION public.validar_pago_orden_sin_excedente() FROM PUBLIC, anon, authenticated;
