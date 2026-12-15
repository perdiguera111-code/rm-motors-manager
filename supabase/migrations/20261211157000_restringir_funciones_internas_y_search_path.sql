-- Las funciones de trigger no deben exponerse como RPC a anon ni authenticated.
REVOKE ALL ON FUNCTION public.actualizar_fecha_estado_orden() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.crear_presets_garantia_taller() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.registrar_historial_estado_orden() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.registrar_historial_estado_trabajo() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.registrar_historial_reclamo() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.validar_certificado_garantia() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.validar_evidencia_reparacion() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.validar_reclamo_garantia() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.validar_tenant_trabajo_orden() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.bloquear_edicion_certificado() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.tocar_preset_garantia() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.tocar_suscripcion_taller() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.validar_sucursal_activa_perfil() FROM PUBLIC, anon, authenticated;

-- Funciones auxiliares: disponibles sólo para usuarios autenticados, no para visitantes anónimos.
REVOKE ALL ON FUNCTION public.mi_taller_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mi_taller_id() TO authenticated;
REVOKE ALL ON FUNCTION public.has_role(uuid, uuid, public.rol_taller) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, uuid, public.rol_taller) TO authenticated;
REVOKE ALL ON FUNCTION public.es_miembro_empresa(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.es_miembro_empresa(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.es_propietario_empresa(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.es_propietario_empresa(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.mis_sucursales() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mis_sucursales() TO authenticated;
REVOKE ALL ON FUNCTION public.registro_en_papelera(text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.registro_en_papelera(text, uuid) TO authenticated;

-- Mantener explícitos los RPC públicos que validan un token de acceso.
REVOKE ALL ON FUNCTION public.historial_publico(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.historial_publico(text) TO anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.solicitar_revision_garantia(text, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.solicitar_revision_garantia(text, uuid, text) TO anon, authenticated, service_role;

-- Fijar search_path de los triggers que lo tenían mutable.
ALTER FUNCTION public.tocar_preset_garantia() SET search_path = public;
ALTER FUNCTION public.bloquear_edicion_certificado() SET search_path = public;
