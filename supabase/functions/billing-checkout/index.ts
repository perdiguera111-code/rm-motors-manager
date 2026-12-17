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

  const { data: perfil, error: perfilError } = await admin.from("perfiles_usuarios")
    .select("taller_id,taller_activo_id").eq("user_id", user.id).maybeSingle();
  if (perfilError || !perfil) return json({ error: "No se encontró el perfil de la cuenta." }, 403);
  const tallerId = perfil.taller_activo_id ?? perfil.taller_id;
  const { data: taller, error: tallerError } = await admin.from("talleres")
    .select("id,empresa_id").eq("id", tallerId).single();
  if (tallerError || !taller?.empresa_id) return json({ error: "No se pudo identificar la organización del taller." }, 403);
  const empresaId = taller.empresa_id;
  const [{ data: empresa, error: empresaError }, { data: miembro, error: miembroError }, { data: sucursales, error: sucursalesError }] = await Promise.all([
    admin.from("empresas").select("id,nombre,taller_principal_id").eq("id", empresaId).single(),
    admin.from("empresa_miembros").select("rol").eq("empresa_id", empresaId).eq("user_id", user.id).maybeSingle(),
    admin.from("talleres").select("id").eq("empresa_id", empresaId).eq("activa", true).is("archivado_en", null),
  ]);
  if (empresaError || miembroError || sucursalesError || !empresa || miembro?.rol !== "propietario") {
    return json({ error: "Sólo el propietario de la organización puede gestionar la facturación." }, 403);
  }
  const tallerFacturacionId = empresa.taller_principal_id;
  const sucursalesActivas = Math.max(1, sucursales?.length ?? 0);

  if (action === "status") {
    const [{ data: subscription }, { data: payments }, { data: assistanceRequests }, { data: config }] = await Promise.all([
      admin.from("suscripciones_empresa").select("modalidad,estado,periodo_desde,periodo_hasta,gracia_hasta,licencia_de_por_vida_otorgada_en,pago_dividido_habilitado,pago_dividido_bloqueado,oportunidades_regularizacion_usadas,saldo_pendiente_centavos,sucursales_facturadas,precio_base_centavos,adicional_centavos,importe_total_centavos").eq("empresa_id", empresaId).maybeSingle(),
      admin.from("pagos_plataforma").select("id,modalidad,importe_centavos,moneda,estado,pagado_en,creado_en,sucursales_facturadas,precio_base_centavos,adicional_centavos").eq("empresa_id", empresaId).order("creado_en", { ascending: false }).limit(30),
      admin.from("solicitudes_ayuda_pago").select("id,motivo,importe_disponible_centavos,fecha_compromiso,estado,respuesta_admin,creado_en,revisado_en").eq("empresa_id", empresaId).order("creado_en", { ascending: false }).limit(10),
      admin.from("configuracion_comercial").select("precio_mensual_centavos,sucursales_incluidas,precio_sucursal_adicional_centavos").eq("id", true).single(),
    ]);
    const base = Number(config?.precio_mensual_centavos ?? 0);
    const incluidas = Number(config?.sucursales_incluidas ?? 3);
    const adicional = Number(config?.precio_sucursal_adicional_centavos ?? 10000000);
    const adicionales = Math.max(0, sucursalesActivas - incluidas);
    return json({
      subscription: subscription ?? null,
      payments: payments ?? [],
      assistance_requests: assistanceRequests ?? [],
      organization: {
        id: empresaId,
        nombre: empresa.nombre,
        sucursales_activas: sucursalesActivas,
        sucursales_incluidas: incluidas,
        precio_base_centavos: base,
        sucursales_adicionales: adicionales,
        adicional_centavos: adicionales * adicional,
        total_mensual_centavos: base + adicionales * adicional,
      },
    });
  }

  if (action === "preview-branch-price") {
    const { data: config } = await admin.from("configuracion_comercial")
      .select("precio_mensual_centavos,sucursales_incluidas,precio_sucursal_adicional_centavos")
      .eq("id", true).single();
    const { data: subscription } = await admin.from("suscripciones_empresa")
      .select("modalidad,estado,id_suscripcion_proveedor,sucursales_facturadas,importe_total_centavos")
      .eq("empresa_id", empresaId).maybeSingle();
    const base = Number(config?.precio_mensual_centavos ?? 0);
    const incluidas = Number(config?.sucursales_incluidas ?? 3);
    const adicional = Number(config?.precio_sucursal_adicional_centavos ?? 10000000);
    const nuevasSucursales = sucursalesActivas + 1;
    const nuevasAdicionales = Math.max(0, nuevasSucursales - incluidas);
    const nuevoTotal = base + nuevasAdicionales * adicional;
    const requiereAceptacion = subscription?.modalidad === "mensual"
      && subscription.estado === "activa"
      && Boolean(subscription.id_suscripcion_proveedor)
      && nuevasSucursales > incluidas;
    return json({
      sucursales_actuales: sucursalesActivas,
      sucursales_nuevas: nuevasSucursales,
      total_actual_centavos: Number(subscription?.importe_total_centavos ?? (base + Math.max(0, sucursalesActivas - incluidas) * adicional)),
      total_nuevo_centavos: nuevoTotal,
      requiere_aceptacion: requiereAceptacion,
    });
  }

  if (action === "accept-branch-price") {
    if (!mpToken) return json({ error: "Mercado Pago todavía no está configurado." }, 503);
    const { data: subscription } = await admin.from("suscripciones_empresa")
      .select("modalidad,estado,id_suscripcion_proveedor,importe_total_centavos")
      .eq("empresa_id", empresaId).maybeSingle();
    if (!subscription || subscription.modalidad !== "mensual" || subscription.estado !== "activa" || !subscription.id_suscripcion_proveedor) {
      return json({ error: "No hay una suscripción mensual activa que necesite actualizar el importe." }, 409);
    }
    const { data: config } = await admin.from("configuracion_comercial")
      .select("precio_mensual_centavos,sucursales_incluidas,precio_sucursal_adicional_centavos")
      .eq("id", true).single();
    const base = Number(config?.precio_mensual_centavos ?? 0);
    const incluidas = Number(config?.sucursales_incluidas ?? 3);
    const adicional = Number(config?.precio_sucursal_adicional_centavos ?? 10000000);
    const nuevasSucursales = sucursalesActivas + 1;
    const adicionales = Math.max(0, nuevasSucursales - incluidas);
    const nuevoAdicional = adicionales * adicional;
    const nuevoTotal = base + nuevoAdicional;
    const importeActual = Number(subscription.importe_total_centavos ?? 0);
    if (!Number.isSafeInteger(nuevoTotal) || nuevoTotal <= 0 || nuevasSucursales <= incluidas) {
      return json({ error: "No hay una nueva tarifa de sucursales para aceptar." }, 409);
    }
    const { data: acceptance, error: acceptanceError } = await admin.from("aceptaciones_precio_sucursal").insert({
      empresa_id: empresaId,
      usuario_id: user.id,
      sucursales_activas_aceptadas: nuevasSucursales,
      precio_mensual_centavos: nuevoTotal,
    }).select("id").single();
    if (acceptanceError || !acceptance) return json({ error: "No se pudo registrar la aceptación del nuevo precio. No se modificó la cuota." }, 500);

    let mercadoPagoActualizado = false;
    if (nuevoTotal !== importeActual) {
      const mpUpdate = await fetch("https://api.mercadopago.com/preapproval/" + encodeURIComponent(subscription.id_suscripcion_proveedor), {
        method: "PUT",
        headers: { Authorization: "Bearer " + mpToken, "Content-Type": "application/json" },
        body: JSON.stringify({ auto_recurring: { transaction_amount: nuevoTotal / 100 } }),
      });
      if (!mpUpdate.ok) {
        await admin.from("aceptaciones_precio_sucursal").delete().eq("id", acceptance.id);
        return json({ error: "Mercado Pago no pudo actualizar la cuota. No se agregó la sucursal." }, 502);
      }
      mercadoPagoActualizado = true;
    }
    const { error: updateError } = await admin.from("suscripciones_empresa").update({
      sucursales_facturadas: nuevasSucursales,
      precio_base_centavos: base,
      adicional_centavos: nuevoAdicional,
      importe_total_centavos: nuevoTotal,
    }).eq("empresa_id", empresaId);
    if (updateError) {
      if (mercadoPagoActualizado) {
        await fetch("https://api.mercadopago.com/preapproval/" + encodeURIComponent(subscription.id_suscripcion_proveedor), {
          method: "PUT",
          headers: { Authorization: "Bearer " + mpToken, "Content-Type": "application/json" },
          body: JSON.stringify({ auto_recurring: { transaction_amount: importeActual / 100 } }),
        });
      }
      await admin.from("aceptaciones_precio_sucursal").delete().eq("id", acceptance.id);
      return json({ error: "No se pudo guardar el nuevo importe. Se intentó revertir la cuota; verificá el estado antes de volver a intentarlo." }, 500);
    }
    return json({ ok: true, sucursales_facturadas: nuevasSucursales, importe_total_centavos: nuevoTotal });
  }

  if (action === "sync-branch-price") {
    const { data: subscription } = await admin.from("suscripciones_empresa")
      .select("modalidad,estado,id_suscripcion_proveedor")
      .eq("empresa_id", empresaId).maybeSingle();
    if (!subscription || subscription.modalidad !== "mensual" || subscription.estado !== "activa" || !subscription.id_suscripcion_proveedor) {
      return json({ ok: true, skipped: true });
    }
    if (!mpToken) return json({ error: "Mercado Pago no está configurado para actualizar la cuota." }, 503);
    const { data: config } = await admin.from("configuracion_comercial")
      .select("precio_mensual_centavos,sucursales_incluidas,precio_sucursal_adicional_centavos")
      .eq("id", true).single();
    const base = Number(config?.precio_mensual_centavos ?? 0);
    const incluidas = Number(config?.sucursales_incluidas ?? 3);
    const adicional = Number(config?.precio_sucursal_adicional_centavos ?? 10000000);
    const total = base + Math.max(0, sucursalesActivas - incluidas) * adicional;
    const { data: current } = await admin.from("suscripciones_empresa")
      .select("importe_total_centavos").eq("empresa_id", empresaId).maybeSingle();
    const importeAnterior = Number(current?.importe_total_centavos ?? 0);
    const cambioProveedor = total !== importeAnterior;
    if (cambioProveedor) {
      const mpUpdate = await fetch("https://api.mercadopago.com/preapproval/" + encodeURIComponent(subscription.id_suscripcion_proveedor), {
        method: "PUT",
        headers: { Authorization: "Bearer " + mpToken, "Content-Type": "application/json" },
        body: JSON.stringify({ auto_recurring: { transaction_amount: total / 100 } }),
      });
      if (!mpUpdate.ok) return json({ error: "No se pudo sincronizar la cuota con Mercado Pago." }, 502);
    }
    const { error: updateError } = await admin.from("suscripciones_empresa").update({
      sucursales_facturadas: sucursalesActivas,
      precio_base_centavos: base,
      adicional_centavos: Math.max(0, sucursalesActivas - incluidas) * adicional,
      importe_total_centavos: total,
    }).eq("empresa_id", empresaId);
    if (updateError) {
      if (cambioProveedor) {
        await fetch("https://api.mercadopago.com/preapproval/" + encodeURIComponent(subscription.id_suscripcion_proveedor), {
          method: "PUT",
          headers: { Authorization: "Bearer " + mpToken, "Content-Type": "application/json" },
          body: JSON.stringify({ auto_recurring: { transaction_amount: importeAnterior / 100 } }),
        });
      }
      return json({ error: "No se pudo guardar la nueva cantidad de sucursales. Se intentó revertir el importe del proveedor." }, 500);
    }
    return json({ ok: true, sucursales_facturadas: sucursalesActivas, importe_total_centavos: total });
  }

  if (action === "rollback-branch-price") {
    if (!mpToken) return json({ error: "Mercado Pago no está configurado para revertir la cuota." }, 503);
    const { data: subscription } = await admin.from("suscripciones_empresa")
      .select("modalidad,estado,id_suscripcion_proveedor")
      .eq("empresa_id", empresaId).maybeSingle();
    if (!subscription || subscription.modalidad !== "mensual" || subscription.estado !== "activa" || !subscription.id_suscripcion_proveedor) {
      return json({ ok: true, skipped: true });
    }
    const { data: config } = await admin.from("configuracion_comercial")
      .select("precio_mensual_centavos,sucursales_incluidas,precio_sucursal_adicional_centavos")
      .eq("id", true).single();
    const base = Number(config?.precio_mensual_centavos ?? 0);
    const incluidas = Number(config?.sucursales_incluidas ?? 3);
    const adicional = Number(config?.precio_sucursal_adicional_centavos ?? 10000000);
    const totalActual = base + Math.max(0, sucursalesActivas - incluidas) * adicional;
    const { data: current } = await admin.from("suscripciones_empresa")
      .select("importe_total_centavos").eq("empresa_id", empresaId).maybeSingle();
    const importeAnterior = Number(current?.importe_total_centavos ?? 0);
    const mpRollback = await fetch("https://api.mercadopago.com/preapproval/" + encodeURIComponent(subscription.id_suscripcion_proveedor), {
      method: "PUT",
      headers: { Authorization: "Bearer " + mpToken, "Content-Type": "application/json" },
      body: JSON.stringify({ auto_recurring: { transaction_amount: totalActual / 100 } }),
    });
    if (!mpRollback.ok) return json({ error: "No se pudo revertir el importe en Mercado Pago. Contactá soporte antes de continuar." }, 502);
    const { error: rollbackError } = await admin.from("suscripciones_empresa").update({
      sucursales_facturadas: sucursalesActivas,
      precio_base_centavos: base,
      adicional_centavos: Math.max(0, sucursalesActivas - incluidas) * adicional,
      importe_total_centavos: totalActual,
    }).eq("empresa_id", empresaId);
    if (rollbackError) {
      await fetch("https://api.mercadopago.com/preapproval/" + encodeURIComponent(subscription.id_suscripcion_proveedor), {
        method: "PUT",
        headers: { Authorization: "Bearer " + mpToken, "Content-Type": "application/json" },
        body: JSON.stringify({ auto_recurring: { transaction_amount: importeAnterior / 100 } }),
      });
      return json({ error: "No se pudo sincronizar el plan interno. Se intentó restaurar el importe anterior en Mercado Pago." }, 500);
    }
    await admin.from("aceptaciones_precio_sucursal").update({ consumido_en: new Date().toISOString() })
      .eq("empresa_id", empresaId).eq("usuario_id", user.id).is("consumido_en", null);
    return json({ ok: true, importe_total_centavos: totalActual });
  }

  if (action === "request-payment-help") {
    const motivo = typeof body.motivo === "string" ? body.motivo.trim() : "";
    const available = body.importe_disponible_centavos == null ? null : Number(body.importe_disponible_centavos);
    const commitment = typeof body.fecha_compromiso === "string" ? body.fecha_compromiso : null;
    if (motivo.length < 20 || motivo.length > 1500) return json({ error: "Contanos brevemente tu situación (entre 20 y 1500 caracteres)." }, 400);
    if (available !== null && (!Number.isSafeInteger(available) || available < 0)) return json({ error: "El importe disponible no es válido." }, 400);
    if (commitment && !/^\\d{4}-\\d{2}-\\d{2}$/.test(commitment)) return json({ error: "La fecha estimada no es válida." }, 400);
    const { data: openRequest } = await admin.from("solicitudes_ayuda_pago").select("id")
      .eq("empresa_id", empresaId).eq("estado", "pendiente").limit(1).maybeSingle();
    if (openRequest) return json({ error: "Ya tenés una solicitud pendiente de revisión." }, 409);
    const { data: request, error } = await admin.from("solicitudes_ayuda_pago").insert({
      taller_id: tallerFacturacionId, empresa_id: empresaId, solicitante_id: user.id, motivo,
      importe_disponible_centavos: available, fecha_compromiso: commitment,
    }).select("id,estado,creado_en").single();
    if (error || !request) return json({ error: "No se pudo registrar la solicitud. Intentá nuevamente." }, 500);
    return json({ ok: true, request });
  }

  if (action === "cancel") {
    if (!mpToken) return json({ error: "Mercado Pago todavía no está configurado." }, 503);
    const { data: current } = await admin.from("suscripciones_empresa")
      .select("modalidad,estado,id_suscripcion_proveedor,periodo_hasta")
      .eq("empresa_id", empresaId).maybeSingle();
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
    await admin.from("suscripciones_empresa").update({ estado: "cancelada" }).eq("empresa_id", empresaId);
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

  const precioBase = Number(modalidad === "mensual" ? config.precio_mensual_centavos : config.precio_de_por_vida_centavos);
  const incluidas = Number(config.sucursales_incluidas ?? 3);
  const precioAdicional = Number(config.precio_sucursal_adicional_centavos ?? 10000000);
  const sucursalesAdicionales = modalidad === "mensual" ? Math.max(0, sucursalesActivas - incluidas) : 0;
  const adicionalCentavos = sucursalesAdicionales * precioAdicional;
  const cents = modalidad === "mensual" ? precioBase + adicionalCentavos : precioBase;
  if (!Number.isSafeInteger(cents) || cents <= 0) {
    return json({ error: "El precio de esta modalidad todavía no fue configurado o no es válido." }, 409);
  }
  const amount = cents / 100;
  if (!Number.isFinite(amount) || amount <= 0) return json({ error: "Precio inválido." }, 409);

  const { data: existing } = await admin.from("suscripciones_empresa").select("*").eq("empresa_id", empresaId).maybeSingle();
  if (existing?.modalidad === "de_por_vida" && existing.estado === "activa" && existing.licencia_de_por_vida_otorgada_en) {
    return json({ error: "Esta organización ya tiene una licencia de por vida activa." }, 409);
  }
  if (existing?.estado === "pendiente" && (existing.id_suscripcion_proveedor || existing.modalidad === "de_por_vida")) {
    return json({ error: "Ya hay una compra pendiente para esta organización. Revisá el checkout o contactá soporte." }, 409);
  }
  if (existing?.modalidad === "mensual" && existing.estado === "activa" && existing.periodo_hasta && new Date(existing.periodo_hasta) > new Date()) {
    return json({ error: "Ya existe una suscripción mensual vigente para la organización. No generamos otro cobro para evitar duplicados." }, 409);
  }
  const recentPendingSince = new Date(Date.now() - 30 * 60 * 1000).toISOString();
  const { data: pendingPayment } = await admin.from("pagos_plataforma").select("id")
    .eq("empresa_id", empresaId).eq("estado", "pendiente")
    .gte("creado_en", recentPendingSince).limit(1).maybeSingle();
  if (pendingPayment) return json({ error: "Ya hay un pago pendiente reciente para esta modalidad. Esperá la confirmación o contactá soporte." }, 409);

  const { data: payment, error: paymentError } = await admin.from("pagos_plataforma").insert({
    taller_id: tallerFacturacionId,
    empresa_id: empresaId,
    sucursales_facturadas: sucursalesActivas,
    precio_base_centavos: precioBase,
    adicional_centavos: adicionalCentavos,
    proveedor: "mercado_pago",
    modalidad,
    importe_centavos: cents,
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
    const { error: subscriptionError } = await admin.from("suscripciones_empresa").upsert({
      empresa_id: empresaId,
      taller_principal_id: tallerFacturacionId,
      modalidad: "mensual",
      estado: "pendiente",
      proveedor: "mercado_pago",
      id_suscripcion_proveedor: mp.id,
      sucursales_facturadas: sucursalesActivas,
      precio_base_centavos: precioBase,
      adicional_centavos: adicionalCentavos,
      importe_total_centavos: cents,
    }, { onConflict: "empresa_id" });
    if (subscriptionError) {
      return json({ error: "Se creó el checkout, pero no pudimos registrar la suscripción. Contactá soporte con el comprobante." }, 500);
    }
    await admin.from("pagos_plataforma").update({ referencia_externa: mp.id }).eq("id", payment.id);
    return json({ checkout_url: mp.init_point, payment_id: payment.id, importe_centavos: cents, sucursales_facturadas: sucursalesActivas });
  }

  await admin.from("pagos_plataforma").update({ referencia_externa: mp.id }).eq("id", payment.id);
  return json({ checkout_url: mp.init_point, payment_id: payment.id });
});
