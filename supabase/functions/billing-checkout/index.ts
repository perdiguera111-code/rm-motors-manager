import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("BILLING_ALLOWED_ORIGIN") ?? "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Método no permitido" }, 405);

  const authorization = request.headers.get("Authorization") ?? "";
  const token = authorization.replace(/^Bearer\s+/i, "");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const mpToken = Deno.env.get("MP_ACCESS_TOKEN");
  const appUrl = Deno.env.get("APP_BASE_URL");

  if (!supabaseUrl || !serviceKey) {
    return json({ error: "La facturación todavía no está configurada en el servidor." }, 503);
  }
  if (!token) return json({ error: "Iniciá sesión para continuar." }, 401);

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await admin.auth.getUser(token);
  const user = authData.user;
  if (authError || !user) return json({ error: "Sesión inválida." }, 401);

  let body: { action?: unknown; modalidad?: unknown; motivo?: unknown; importe_disponible_centavos?: unknown; fecha_compromiso?: unknown };
  try { body = await request.json(); } catch { return json({ error: "Solicitud inválida." }, 400); }
  const action = body.action ?? "checkout";
  const modalidad = body.modalidad;

  const [{ data: perfil, error: perfilError }, { data: rol, error: rolError }] = await Promise.all([
    admin.from("perfiles_usuarios").select("taller_id").eq("user_id", user.id).maybeSingle(),
    admin.from("user_roles").select("role").eq("user_id", user.id).eq("role", "dueno").maybeSingle(),
  ]);
  if (perfilError || rolError || !perfil || !rol) {
    return json({ error: "Sólo el dueño del taller puede gestionar la facturación." }, 403);
  }
  const tallerId = perfil.taller_id;

  if (action === "status") {
    const [{ data: subscription }, { data: payments }, { data: assistanceRequests }] = await Promise.all([
      admin.from("suscripciones_taller").select("modalidad,estado,periodo_desde,periodo_hasta,gracia_hasta,licencia_de_por_vida_otorgada_en,pago_dividido_habilitado,pago_dividido_bloqueado,oportunidades_regularizacion_usadas,saldo_pendiente_centavos").eq("taller_id", tallerId).maybeSingle(),
      admin.from("pagos_plataforma").select("id,modalidad,importe_centavos,moneda,estado,pagado_en,creado_en").eq("taller_id", tallerId).order("creado_en", { ascending: false }).limit(30),
      admin.from("solicitudes_ayuda_pago").select("id,motivo,importe_disponible_centavos,fecha_compromiso,estado,respuesta_admin,creado_en,revisado_en").eq("taller_id", tallerId).order("creado_en", { ascending: false }).limit(10),
    ]);
    return json({ subscription: subscription ?? null, payments: payments ?? [], assistance_requests: assistanceRequests ?? [] });
  }

  if (action === "request-payment-help") {
    const motivo = typeof body.motivo === "string" ? body.motivo.trim() : "";
    const available = body.importe_disponible_centavos == null ? null : Number(body.importe_disponible_centavos);
    const commitment = typeof body.fecha_compromiso === "string" ? body.fecha_compromiso : null;
    if (motivo.length < 20 || motivo.length > 1500) return json({ error: "Contanos brevemente tu situación (entre 20 y 1500 caracteres)." }, 400);
    if (available !== null && (!Number.isSafeInteger(available) || available < 0)) return json({ error: "El importe disponible no es válido." }, 400);
    if (commitment && !/^\\d{4}-\\d{2}-\\d{2}$/.test(commitment)) return json({ error: "La fecha estimada no es válida." }, 400);
    const { data: openRequest } = await admin.from("solicitudes_ayuda_pago").select("id")
      .eq("taller_id", tallerId).eq("estado", "pendiente").limit(1).maybeSingle();
    if (openRequest) return json({ error: "Ya tenés una solicitud pendiente de revisión." }, 409);
    const { data: request, error } = await admin.from("solicitudes_ayuda_pago").insert({
      taller_id: tallerId, solicitante_id: user.id, motivo,
      importe_disponible_centavos: available, fecha_compromiso: commitment,
    }).select("id,estado,creado_en").single();
    if (error || !request) return json({ error: "No se pudo registrar la solicitud. Intentá nuevamente." }, 500);
    return json({ ok: true, request });
  }

  if (action === "cancel") {
    if (!mpToken) return json({ error: "Mercado Pago todavía no está configurado." }, 503);
    const { data: current } = await admin.from("suscripciones_taller")
      .select("modalidad,estado,id_suscripcion_proveedor,periodo_hasta")
      .eq("taller_id", tallerId).maybeSingle();
    if (!current || current.modalidad !== "mensual" || !current.id_suscripcion_proveedor) {
      return json({ error: "No hay una suscripción mensual de Mercado Pago para cancelar." }, 409);
    }
    if (current.estado === "cancelada") return json({ ok: true, periodo_hasta: current.periodo_hasta });
    const cancelResponse = await fetch("https://api.mercadopago.com/preapproval/" + encodeURIComponent(current.id_suscripcion_proveedor), {
      method: "PUT",
      headers: { Authorization: "Bearer " + mpToken, "Content-Type": "application/json" },
      body: JSON.stringify({ status: "canceled" }),
    });
    if (!cancelResponse.ok) return json({ error: "Mercado Pago no pudo cancelar la renovación. Intentá nuevamente." }, 502);
    await admin.from("suscripciones_taller").update({ estado: "cancelada" }).eq("taller_id", tallerId);
    return json({ ok: true, periodo_hasta: current.periodo_hasta });
  }
  if (action !== "checkout") return json({ error: "Acción desconocida." }, 400);
  if (modalidad !== "mensual" && modalidad !== "de_por_vida") {
    return json({ error: "Modalidad de pago inválida." }, 400);
  }

  if (!mpToken || !appUrl) return json({ error: "El cobro todavía no está configurado en el servidor." }, 503);
  if (!user.email || !user.email_confirmed_at) return json({ error: "La cuenta necesita un email confirmado para iniciar la suscripción." }, 400);

  const { data: config, error: configError } = await admin
    .from("configuracion_comercial").select("*").eq("id", true).single();
  if (configError || !config) return json({ error: "No se pudo consultar la configuración comercial." }, 503);

  const cents = modalidad === "mensual" ? config.precio_mensual_centavos : config.precio_de_por_vida_centavos;
  if (!Number.isSafeInteger(Number(cents)) || Number(cents) <= 0) {
    return json({ error: "El precio de esta modalidad todavía no fue configurado." }, 409);
  }
  const amount = Number(cents) / 100;
  if (!Number.isFinite(amount) || amount <= 0) return json({ error: "Precio inválido." }, 409);

  const { data: existing } = await admin.from("suscripciones_taller").select("*").eq("taller_id", tallerId).maybeSingle();
  if (existing?.modalidad === "de_por_vida" && existing.estado === "activa" && existing.licencia_de_por_vida_otorgada_en) {
    return json({ error: "Este taller ya tiene una licencia de por vida activa." }, 409);
  }
  if (existing?.estado === "pendiente" && (existing.id_suscripcion_proveedor || existing.modalidad === "de_por_vida")) {
    return json({ error: "Ya hay una compra pendiente para este taller. Revisá el checkout o contactá soporte." }, 409);
  }
  if (existing?.modalidad === "mensual" && existing.estado === "activa" && existing.periodo_hasta && new Date(existing.periodo_hasta) > new Date()) {
    return json({ error: "Ya existe una suscripción mensual vigente. No generamos otro cobro para evitar duplicados." }, 409);
  }
  const recentPendingSince = new Date(Date.now() - 30 * 60 * 1000).toISOString();
  const { data: pendingPayment } = await admin.from("pagos_plataforma").select("id")
    .eq("taller_id", tallerId).eq("estado", "pendiente")
    .gte("creado_en", recentPendingSince).limit(1).maybeSingle();
  if (pendingPayment) return json({ error: "Ya hay un pago pendiente reciente para esta modalidad. Esperá la confirmación o contactá soporte." }, 409);

  const { data: payment, error: paymentError } = await admin.from("pagos_plataforma").insert({
    taller_id: tallerId,
    proveedor: "mercado_pago",
    modalidad,
    importe_centavos: Number(cents),
    moneda: "ARS",
    estado: "pendiente",
  }).select("id").single();
  if (paymentError || !payment) return json({ error: "No se pudo iniciar el registro del pago." }, 500);

  const backUrl = new URL("/panel/facturacion", appUrl).toString();
  const externalReference = payment.id;
  let mpResponse: Response;
  let requestBody: Record<string, unknown>;
  let endpoint: string;

  if (modalidad === "mensual") {
    endpoint = "https://api.mercadopago.com/preapproval";
    requestBody = {
      reason: "R&M Motors Manager — suscripción mensual única",
      external_reference: externalReference,
      payer_email: user.email,
      auto_recurring: {
        frequency: 1,
        frequency_type: "months",
        transaction_amount: amount,
        currency_id: "ARS",
      },
      back_url: backUrl,
      notification_url: new URL("/functions/v1/billing-webhook", supabaseUrl).toString(),
    };
  } else {
    endpoint = "https://api.mercadopago.com/checkout/preferences";
    requestBody = {
      items: [{
        id: "rm-motors-manager-lifetime",
        title: "R&M Motors Manager — licencia de por vida",
        description: "Licencia permanente del producto único R&M Motors Manager.",
        quantity: 1,
        currency_id: "ARS",
        unit_price: amount,
      }],
      external_reference: externalReference,
      back_urls: {
        success: backUrl + "?resultado=aprobado",
        pending: backUrl + "?resultado=pendiente",
        failure: backUrl + "?resultado=rechazado",
      },
      auto_return: "approved",
      notification_url: new URL("/functions/v1/billing-webhook", supabaseUrl).toString(),
    };
  }

  try {
    mpResponse = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${mpToken}`,
        "Content-Type": "application/json",
        "X-Idempotency-Key": payment.id,
      },
      body: JSON.stringify(requestBody),
    });
  } catch {
    await admin.from("pagos_plataforma").update({ estado: "rechazado" }).eq("id", payment.id);
    return json({ error: "No pudimos conectar con Mercado Pago. Intentá nuevamente." }, 502);
  }

  const mp = await mpResponse.json().catch(() => ({}));
  if (!mpResponse.ok) {
    await admin.from("pagos_plataforma").update({
      estado: "rechazado",
      metadata_segura: { error_code: mp?.error ?? "mercado_pago_error" },
    }).eq("id", payment.id);
    return json({ error: "Mercado Pago no pudo crear el checkout. Revisá las credenciales y la cuenta de prueba." }, 502);
  }

  if (modalidad === "mensual") {
    const { error: subscriptionError } = await admin.from("suscripciones_taller").upsert({
      taller_id: tallerId,
      modalidad: "mensual",
      estado: "pendiente",
      proveedor: "mercado_pago",
      id_suscripcion_proveedor: mp.id,
    }, { onConflict: "taller_id" });
    if (subscriptionError) {
      return json({ error: "Se creó el checkout, pero no pudimos registrar la suscripción. Contactá soporte con el comprobante." }, 500);
    }
    await admin.from("pagos_plataforma").update({ referencia_externa: mp.id }).eq("id", payment.id);
    return json({ checkout_url: mp.init_point, payment_id: payment.id });
  }

  await admin.from("pagos_plataforma").update({ referencia_externa: mp.id }).eq("id", payment.id);
  return json({ checkout_url: mp.init_point, payment_id: payment.id });
});
