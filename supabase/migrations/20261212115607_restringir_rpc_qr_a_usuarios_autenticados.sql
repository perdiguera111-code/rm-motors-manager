REVOKE ALL ON FUNCTION public.asignar_codigo_qr(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.asignar_codigo_qr(uuid, uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.desvincular_codigo_qr(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.desvincular_codigo_qr(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.desactivar_codigo_qr(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.desactivar_codigo_qr(uuid) TO authenticated;
