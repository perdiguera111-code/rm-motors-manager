import { createClient } from "npm:@supabase/supabase-js@2";

function response(status: number) {
  return new Response(status === 200 ? "ok" : "invalid", { status });
}

async function verifySignature(signature: string, requestId: string, dataId: string, secret: string): Promise<boolean> {
  const parts = Object.fromEntries(signature.split(",").map((part) => {
    const [key, ...value] = part.trim().split("=");
    return [key, value.join("=")];
  }));
  if (!parts.ts || !parts.v1 || !requestId || !dataId) return false;
  const manifest = `id:${dataId.toLowerCase()};request-id:${requestId};ts:${parts.ts};`;
  const encoder = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = await crypto.subtle.sign("HMAC", cryptoKey, encoder.encode(manifest));
  const expected = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  if (expected.length !== parts.v1.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ parts.v1.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (request) => {
  if (request.method !== "POST") return response(405);
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const mpToken = Deno.env.get("MP_ACCESS_TOKEN");
  const webhookSecret = Deno.env.get("MP_WEBHOOK_SECRET");
  if (!supabaseUrl || !serviceKey || !mpToken || !webhookSecret) return response(503);

  const url = new URL(request.url);
  const body = await request.json().catch(() => null);
  if (!body) return response(400);
  const dataId = url.searchParams.get("data.id") ?? body?.data?.id?.toString() ?? "";
  const signature = request.headers.get("x-signature") ?? "";
  const requestId = request.headers.get("x-request-id") ?? "";
  if (!await verifySignature(signature, requestId, dataId, webhookSecret)) return response(401);

  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const type = String(body.type ?? url.searchParams.get("type") ?? "");
  if (!dataId) return response(400);

  try {
    if (type === "payment") {
      const mpResponse = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(dataId)}`, {
        headers: { Authorization: `Bearer ${mpToken}` },
      });
      if (!mpResponse.ok) return response(502);
      const payment = await mpResponse.json();
      const paymentId = String(payment.id);
      const externalReference = String(payment.external_reference ?? "");
      const status = payment.status === "approved" ? "aprobado"
        : payment.status === "refunded" ? "reembolsado"
        : payment.status === "charged_back" ? "contracargo"
        : payment.status === "rejected" ? "rechazado" : "pendiente";

      if (externalReference) {
        const { data: localPayment } = await admin.from("pagos_plataforma")
          .select("id,taller_id,empresa_id,modalidad,importe_centavos,sucursales_facturadas,precio_base_centavos,adicional_centavos").eq("id", externalReference).maybeSingle();
        if (localPayment) {
          await admin.from("pagos_plataforma").update({
            id_pago_proveedor: paymentId,
            estado: status,
            pagado_en: status === "aprobado" ? new Date().toISOString() : null,
            metadata_segura: { payment_status_detail: payment.status_detail ?? null },
          }).eq("id", localPayment.id);

          if (localPayment.modalidad === "de_por_vida") {
            if (status === "aprobado") {
              await admin.from("suscripciones_empresa").upsert({
                empresa_id: localPayment.empresa_id,
                taller_principal_id: localPayment.taller_id,
                modalidad: "de_por_vida",
                estado: "activa",
                proveedor: "mercado_pago",
                licencia_de_por_vida_otorgada_en: new Date().toISOString(),
                periodo_desde: null,
                periodo_hasta: null,
                gracia_hasta: null,
                sucursales_facturadas: localPayment.sucursales_facturadas ?? 1,
                precio_base_centavos: localPayment.importe_centavos,
                adicional_centavos: 0,
                importe_total_centavos: localPayment.importe_centavos,
              }, { onConflict: "empresa_id" });
            } else if (status === "reembolsado" || status === "contracargo") {
              await admin.from("suscripciones_empresa").update({ estado: "revocada" })
                .eq("empresa_id", localPayment.empresa_id).eq("modalidad", "de_por_vida");
            }
          }
        }
      }
      return response(200);
    }

    if (type === "subscription_authorized_payment") {
      const invoiceResponse = await fetch("https://api.mercadopago.com/authorized_payments/" + encodeURIComponent(dataId), {
        headers: { Authorization: "Bearer " + mpToken },
      });
      if (!invoiceResponse.ok) return response(502);
      const invoice = await invoiceResponse.json();
      const preapprovalId = String(invoice.preapproval_id ?? "");
      const { data: subscription } = await admin.from("suscripciones_empresa")
        .select("empresa_id,taller_principal_id,sucursales_facturadas,precio_base_centavos,adicional_centavos,importe_total_centavos")
        .eq("id_suscripcion_proveedor", preapprovalId).maybeSingle();
      if (!subscription) return response(200);
      const paymentId = invoice.payment?.id ? String(invoice.payment.id) : String(invoice.id);
      const paymentStatus = invoice.payment?.status === "approved" ? "aprobado"
        : invoice.payment?.status === "rejected" || invoice.status === "recycling" ? "rechazado" : "pendiente";
      const cents = Math.round(Number(invoice.transaction_amount ?? 0) * 100);
      if (cents > 0) {
        await admin.from("pagos_plataforma").upsert({
          taller_id: subscription.taller_principal_id,
          empresa_id: subscription.empresa_id,
          sucursales_facturadas: subscription.sucursales_facturadas,
          precio_base_centavos: subscription.precio_base_centavos,
          adicional_centavos: subscription.adicional_centavos,
          proveedor: "mercado_pago", id_pago_proveedor: paymentId,
          modalidad: "mensual", importe_centavos: cents, moneda: invoice.currency_id ?? "ARS",
          estado: paymentStatus, pagado_en: paymentStatus === "aprobado" ? (invoice.last_modified ?? new Date().toISOString()) : null,
          referencia_externa: preapprovalId, metadata_segura: { invoice_id: String(invoice.id), invoice_status: invoice.status ?? null },
        }, { onConflict: "proveedor,id_pago_proveedor" });
      }
      if (paymentStatus === "aprobado") {
        const mpSubResponse = await fetch("https://api.mercadopago.com/preapproval/" + encodeURIComponent(preapprovalId), {
          headers: { Authorization: "Bearer " + mpToken },
        });
        const mpSub = mpSubResponse.ok ? await mpSubResponse.json() : null;
        const periodStart = new Date(invoice.date_created ?? new Date().toISOString());
        const fallbackEnd = new Date(periodStart);
        fallbackEnd.setUTCMonth(fallbackEnd.getUTCMonth() + 1);
        const nextPayment = mpSub?.next_payment_date ?? fallbackEnd.toISOString();
        await admin.from("suscripciones_empresa").update({
          estado: "activa", periodo_desde: invoice.date_created ?? new Date().toISOString(),
          periodo_hasta: nextPayment, gracia_hasta: null,
        }).eq("empresa_id", subscription.empresa_id);
      } else if (paymentStatus === "rechazado") {
        const { data: config } = await admin.from("configuracion_comercial").select("dias_gracia").eq("id", true).single();
        const grace = new Date(invoice.debit_date ?? invoice.date_created ?? new Date().toISOString());
        grace.setUTCDate(grace.getUTCDate() + Number(config?.dias_gracia ?? 0));
        await admin.from("suscripciones_empresa").update({ estado: "pago_pendiente", gracia_hasta: grace.toISOString() })
          .eq("empresa_id", subscription.empresa_id);
      }
      // Una factura programada/en proceso no es un impago y no debe alterar el acceso.
      return response(200);
    }

    if (type === "subscription_preapproval") {
      const mpResponse = await fetch(`https://api.mercadopago.com/preapproval/${encodeURIComponent(dataId)}`, {
        headers: { Authorization: `Bearer ${mpToken}` },
      });
      if (!mpResponse.ok) return response(502);
      const subscription = await mpResponse.json();
      const externalReference = String(subscription.external_reference ?? "");
      const { data: initialPayment } = await admin.from("pagos_plataforma")
        .select("taller_id,empresa_id").eq("id", externalReference).eq("modalidad", "mensual").maybeSingle();
      if (!initialPayment) return response(200);
      const status = (subscription.status === "cancelled" || subscription.status === "canceled") ? "cancelada"
        : subscription.status === "paused" ? "pago_pendiente" : "pendiente";
      // La autorización de la suscripción no equivale a una cuota cobrada.
      // El acceso mensual se habilita únicamente con el webhook de factura aprobada.
      await admin.from("suscripciones_empresa").update({
        estado: status,
        id_suscripcion_proveedor: String(subscription.id),
      }).eq("empresa_id", initialPayment.empresa_id);
      return response(200);
    }

    // Other notification topics are acknowledged but do not change access.
    return response(200);
  } catch {
    return response(500);
  }
});
