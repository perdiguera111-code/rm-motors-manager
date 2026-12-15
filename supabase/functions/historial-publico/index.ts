import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);

  try {
    const body = await req.json().catch(() => ({}));
    const token = typeof body?.token === "string" ? body.token.trim() : "";
    if (token.length < 16 || token.length > 256 || /\s/.test(token)) {
      return json({ error: "Código QR inválido" }, 400);
    }

    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceKey) return json({ error: "Servicio de historial no configurado" }, 503);

    const admin = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: raw, error } = await admin.rpc("historial_publico", { _token: token });
    if (error) {
      console.error("historial_publico:", error.message);
      return json({ error: "No se pudo cargar el historial" }, 500);
    }
    if (!raw) return json(null, 200);

    const result = raw as {
      taller: { nombre: string; telefono: string | null; direccion: string | null; logo_path: string | null };
      vehiculo: { patente: string; marca: string | null; modelo: string | null; anio: number | null; km: number | null; foto_path: string | null; motor: string | null; tipo: string | null; uso: string | null };
      seguimiento: unknown;
      trabajos: unknown[];
      garantias: {
        id: string;
        descripcion: string;
        orden_numero: number;
        trabajo_descripcion: string;
        estado_proceso: string;
        orden_actualizada_en: string;
        aplica: boolean;
        fecha_inicio: string;
        fecha_vencimiento: string | null;
        condiciones: string;
        estado: "vigente" | "vencida" | "sin_garantia";
        evidencias: { fase: string; leyenda: string; storage_path: string }[];
      }[];
    };

    let logoUrl: string | null = null;
    const logoPath = result.taller?.logo_path?.trim() ?? "";
    if (/^https?:\/\//i.test(logoPath)) {
      logoUrl = logoPath;
    } else if (logoPath) {
      const { data: signed } = await admin.storage.from("logos").createSignedUrl(logoPath, 60 * 60);
      logoUrl = signed?.signedUrl ?? null;
    }

    let fotoUrl: string | null = null;
    const fotoPath = result.vehiculo?.foto_path?.trim() ?? "";
    if (fotoPath) {
      const { data: signed } = await admin.storage.from("vehicle-photos").createSignedUrl(fotoPath, 60 * 60);
      fotoUrl = signed?.signedUrl ?? null;
    }

    const garantias = await Promise.all((result.garantias ?? []).map(async (garantia) => {
      const evidencias = await Promise.all((garantia.evidencias ?? []).map(async (evidencia) => {
        const { data: signed } = await admin.storage
          .from("repair-evidence-public")
          .createSignedUrl(evidencia.storage_path, 60 * 30);
        return signed?.signedUrl
          ? { fase: evidencia.fase, leyenda: evidencia.leyenda, url: signed.signedUrl }
          : null;
      }));
      return {
        id: garantia.id,
        descripcion: garantia.descripcion,
        orden_numero: garantia.orden_numero,
        trabajo_descripcion: garantia.trabajo_descripcion,
        estado_proceso: garantia.estado_proceso,
        orden_actualizada_en: garantia.orden_actualizada_en,
        aplica: garantia.aplica,
        fecha_inicio: garantia.fecha_inicio,
        fecha_vencimiento: garantia.fecha_vencimiento,
        condiciones: garantia.condiciones,
        estado: garantia.estado,
        evidencias: evidencias.filter((item): item is { fase: string; leyenda: string; url: string } => item !== null),
      };
    }));

    return json({
      taller: {
        nombre: result.taller.nombre,
        telefono: result.taller.telefono,
        direccion: result.taller.direccion,
        logoUrl,
      },
      vehiculo: { patente: result.vehiculo.patente, marca: result.vehiculo.marca, modelo: result.vehiculo.modelo, anio: result.vehiculo.anio, km: result.vehiculo.km, motor: result.vehiculo.motor, tipo: result.vehiculo.tipo, uso: result.vehiculo.uso, fotoUrl },
      seguimiento: result.seguimiento ?? null,
      trabajos: result.trabajos ?? [],
      garantias,
    });
  } catch (error) {
    console.error("historial-publico:", error);
    return json({ error: "No se pudo cargar el historial" }, 500);
  }
});