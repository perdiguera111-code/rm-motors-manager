import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("BILLING_ALLOWED_ORIGIN") ?? "https://rm-motors-manager.vercel.app",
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

  let body: { action?: unknown; precio_mensual_centavos?: unknown; precio_de_por_vida_centavos?: unknown; dias_gracia?: unknown };
  try { body = await request.json(); } catch { return json({ error: "Solicitud inválida." }, 400); }

  if (body.action === "overview") {
    const [{ data: config, error: configError }, { data: talleres, error: talleresError }, { data: pagos, error: pagosError }] = await Promise.all([
      admin.from("configuracion_comercial").select("*").eq("id", true).single(),
      admin.from("suscripciones_taller").select("taller_id,modalidad,estado,periodo_hasta,gracia_hasta,licencia_de_por_vida_otorgada_en,talleres(nombre)").order("actualizado_en", { ascending: false }).limit(250),
      admin.from("pagos_plataforma").select("id,taller_id,modalidad,importe_centavos,moneda,estado,pagado_en,creado_en,talleres(nombre)").order("creado_en", { ascending: false }).limit(100),
    ]);
    if (configError || talleresError || pagosError) return json({ error: "No se pudo cargar el panel de facturación." }, 500);
    return json({ config, talleres: talleres ?? [], pagos: pagos ?? [] });
  }

  if (body.action === "set-prices") {
    const monthly = body.precio_mensual_centavos === null ? null : Number(body.precio_mensual_centavos);
    const lifetime = body.precio_de_por_vida_centavos === null ? null : Number(body.precio_de_por_vida_centavos);
    const grace = Number(body.dias_gracia);
    if ((monthly !== null && (!Number.isSafeInteger(monthly) || monthly <= 0)) ||
        (lifetime !== null && (!Number.isSafeInteger(lifetime) || lifetime <= 0)) ||
        (monthly !== null && lifetime !== null && lifetime <= monthly) ||
        !Number.isInteger(grace) || grace < 0 || grace > 30) {
      return json({ error: "Importes inválidos. Usá centavos enteros y una licencia de por vida mayor al mensual." }, 400);
    }
    const { error } = await admin.from("configuracion_comercial").update({
      precio_mensual_centavos: monthly,
      precio_de_por_vida_centavos: lifetime,
      dias_gracia: grace,
      actualizado_por: user.id,
      actualizado_en: new Date().toISOString(),
    }).eq("id", true);
    if (error) return json({ error: "No se pudo guardar la configuración." }, 500);
    return json({ ok: true });
  }

  return json({ error: "Acción desconocida." }, 400);
});
