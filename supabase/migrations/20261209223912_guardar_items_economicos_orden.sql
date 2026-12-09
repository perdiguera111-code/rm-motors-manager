REVOKE ALL ON FUNCTION public.guardar_items_orden(uuid,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.guardar_items_orden(uuid,jsonb) TO authenticated;
