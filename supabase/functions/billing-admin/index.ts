import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("BILLING_ALLOWED_ORIGIN") ?? "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Método no permitido" }, 405);

  const token = (request.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return json({ error: "Servidor sin configurar." }, 503);
  if (!token) return json({ error: "No autenticado." }, 401);

  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authData, error: authError } = await admin.auth.getUser(token);
  const user = authData.user;
  if (authError || !user) return json({ error: "Sesión inválida." }, 401);
  if (user.app_metadata?.platform_admin !== true) return json({ error: "No tenés permisos de administración de plataforma." }, 403);

  let body: { action?: unknown; precio_mensual_centavos?: unknown; precio_de_por_vida_centavos?: unknown; sucursales_incluidas?: unknown; precio_sucursal_adicional_centavos?: unknown; dias_gracia?: unknown; request_id?: unknown; decision?: unknown; respuesta_admin?: unknown; empresa_id?: unknown; habilitado?: unknown };
  try { body = await request.json(); } catch { return json({ error: "Solicitud inválida." }, 400); }

  if (body.action === "overview") {
    const [{ data: config, error: configError }, { data: talleres, error: talleresError }, { data: pagos, error: pagosError }, { data: solicitudes, error: solicitudesError }] = await Promise.all([
      admin.from("configuracion_comercial").select("*").eq("id", true).single(),
      admin.from("suscripciones_empresa").select("empresa_id,taller_principal_id,modalidad,estado,periodo_hasta,gracia_hasta,licencia_de_por_vida_otorgada_en,pago_dividido_habilitado,pago_dividido_bloqueado,oportunidades_regularizacion_usadas,saldo_pendiente_centavos,sucursales_facturadas,precio_base_centavos,adicional_centavos,importe_total_centavos,empresas(nombre)").order("actualizado_en", { ascending: false }).limit(250),
      admin.from("pagos_plataforma").select("id,taller_id,empresa_id,modalidad,importe_centavos,moneda,estado,pagado_en,creado_en,sucursales_facturadas,precio_base_centavos,adicional_centavos,empresas(nombre)").order("creado_en", { ascending: false }).limit(100),
      admin.from("solicitudes_ayuda_pago").select("id,taller_id,empresa_id,motivo,importe_disponible_centavos,fecha_compromiso,estado,respuesta_admin,creado_en,empresas(nombre)").order("creado_en", { ascending: false }).limit(100),
    ]);
    if (configError || talleresError || pagosError || solicitudesError) return json({ error: "No se pudo cargar el panel de facturación." }, 500);
    return json({ config, talleres: talleres ?? [], pagos: pagos ?? [], solicitudes: solicitudes ?? [] });
  }

  if (body.action === "resolve-assistance") {
    const requestId = typeof body.request_id === "string" ? body.request_id : "";
    const decision = body.decision;
    const note = typeof body.respuesta_admin === "string" ? body.respuesta_admin.trim() : "";
    if (!requestId || (decision !== "aprobada" && decision !== "rechazada") || note.length > 1500) return json({ error: "Resolución inválida." }, 400);
    const { data: request, error: requestError } = await admin.from("solicitudes_ayuda_pago").select("id,taller_id,empresa_id,estado").eq("id", requestId).maybeSingle();
    if (requestError || !request || request.estado !== "pendiente") return json({ error: "La solicitud ya fue resuelta o no existe." }, 409);
    const { error: updateError } = await admin.from("solicitudes_ayuda_pago").update({
      estado: decision, respuesta_admin: note || null, revisado_por: user.id, revisado_en: new Date().toISOString(), actualizado_en: new Date().toISOString(),
    }).eq("id", requestId).eq("estado", "pendiente");
    if (updateError) return json({ error: "No se pudo resolver la solicitud." }, 500);
    if (decision === "aprobada") {
      const { error: benefitError } = await admin.from("suscripciones_empresa").update({ pago_dividido_habilitado: true, pago_dividido_bloqueado: false }).eq("empresa_id", request.empresa_id).eq("modalidad", "mensual");
      if (benefitError) return json({ error: "La solicitud quedó aprobada, pero no se pudo habilitar el beneficio. Revisá el taller manualmente." }, 500);
    }
    return json({ ok: true });
  }

  if (body.action === "set-split-benefit") {
    const empresaId = typeof body.empresa_id === "string" ? body.empresa_id : "";
    const enabled = body.habilitado === true;
    if (!empresaId) return json({ error: "Organización inválida." }, 400);
    const { error } = await admin.from("suscripciones_empresa").update({
      pago_dividido_habilitado: enabled, pago_dividido_bloqueado: !enabled,
      ...(enabled ? { oportunidades_regularizacion_usadas: 0, beneficio_restituido_en: new Date().toISOString(), beneficio_restituido_por: user.id } : {}),
    }).eq("empresa_id", empresaId).eq("modalidad", "mensual");
    if (error) return json({ error: "No se pudo actualizar el beneficio." }, 500);
    return json({ ok: true });
  }

  if (body.action === "set-prices") {
    const monthly = body.precio_mensual_centavos === null ? null : Number(body.precio_mensual_centavos);
    const lifetime = body.precio_de_por_vida_centavos === null ? null : Number(body.precio_de_por_vida_centavos);
    const included = Number(body.sucursales_incluidas);
    const additional = Number(body.precio_sucursal_adicional_centavos);
    const grace = Number(body.dias_gracia);
    if ((monthly !== null && (!Number.isSafeInteger(monthly) || monthly <= 0)) ||
        (lifetime !== null && (!Number.isSafeInteger(lifetime) || lifetime <= 0)) ||
        (monthly !== null && lifetime !== null && lifetime <= monthly) ||
        !Number.isInteger(included) || included < 1 || included > 100 ||
        !Number.isSafeInteger(additional) || additional <= 0 ||
        !Number.isInteger(grace) || grace < 0 || grace > 30) {
      return json({ error: "Importes inválidos. Revisá los precios, sucursales incluidas y días de gracia." }, 400);
    }
    const { error } = await admin.from("configuracion_comercial").update({
      precio_mensual_centavos: monthly,
      precio_de_por_vida_centavos: lifetime,
      sucursales_incluidas: included,
      precio_sucursal_adicional_centavos: additional,
      dias_gracia: grace,
      actualizado_por: user.id,
      actualizado_en: new Date().toISOString(),
    }).eq("id", true);
    if (error) return json({ error: "No se pudo guardar la configuración." }, 500);
    return json({ ok: true });
  }

  return json({ error: "Acción desconocida." }, 400);
});
